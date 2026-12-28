"""Send only missing frames to Factory for Symphony-first generation."""
import argparse
import base64
import io
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import threading
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed


SCRIPT = Path(__file__).resolve()
ROOT = SCRIPT.parent.parent
FACTORY_URL = "https://factory.tiktokaitool.com"
# One manifest uses one Symphony account. Measured on 2026-12-26: 3 at once did not slow each image.
PARALLEL = 3
RATIOS = {"16:9":16/9, "9:16":9/16, "1:1":1}
FAILURES = ("verification", "not_free", "timeout", "unavailable", "failed")


def local_config():
    try:
        return json.loads((ROOT/"config.json").read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        return {}


def pending_dir():
    return ROOT / (local_config().get("workDir") or "work") / "remake-batch-pending"


INSTRUCTIONS = r"""
缺图流程（三级免费优先瀑布流）：
1. 复用已有素材后，默认优先使用本地已登录的 Gemini 网页端（skill `gemini-web-batch-image`：`https://gemini.google.com/app` -> Images / Nano Banana 3，角色道具用 2x2 绿幕拼图、16:9/9:16 场景用 2-3 标签页并发，0 费用、零 BOT_CHECK）。
2. 将仍缺失的图片清单保存到本任务独立工作目录的 images.json：
   格式 {"task":"云端rt-任务ID或本地local-唯一编号","images":[{"file":"bg.png","ratio":"16:9","prompt":"英文画面描述"}]}，仅支持英文数字点下划线连字符文件名，画幅 16:9 / 9:16 / 1:1。可选 transparent:true、reference:"同目录参考图.png"。
3. 执行 python "@SCRIPT@" "<清单路径>"。由工厂云端先使用免费的 TikTok Symphony Nano Banana 补图，仍失败后才按后台授权调用付费 Gemini API（支持 Batch 半价异步）。不要打开 Flow，不手工补发请求。内容被拒绝时停止。
4. 若 stage=batch，保留原清单路径，立即继续其余视频，不等待、不结单、不报失败。每轮先查看 @PENDING@ 目录下对应任务的 JSON，按其中的 manifest 路径恢复。下轮优先用原任务的 images.json 再执行同一命令领取结果，不重新写提示词。
5. 检查结果：missing 为空才继续渲染。若暂停，保留清单和已完成素材，报告原因，不自行调用付费 API，不上传未完成的视频。恢复时沿用同一清单和任务编号。
""".replace("@SCRIPT@",str(SCRIPT)).replace("@PENDING@",str(pending_dir()))


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request_image(payload):
    key = str(os.environ.get("FACTORY_API_KEY") or local_config().get("factoryApiKey") or "").strip()
    if not key:
        raise ValueError("Missing Factory API key: set factoryApiKey in config.json or FACTORY_API_KEY")
    req = urllib.request.Request(FACTORY_URL + "/api/v1/factory/remake-image",
        data=json.dumps(payload).encode(), headers={"Authorization": "Bearer " + key,
        "Content-Type": "application/json", "Accept": "image/*", "User-Agent": "h-video-factory-sync/1.1"})
    with urllib.request.build_opener(NoRedirect).open(req, timeout=280) as response:
        if response.status == 202:
            return None
        if response.headers.get_content_type() not in {"image/png","image/jpeg","image/webp"}:
            raise ValueError("Factory did not return an image")
        return response.read(16 * 1024 * 1024)


def validate(image, row):
    image.load()
    if abs(image.width / image.height / RATIOS[row["ratio"]] - 1) > 0.035:
        raise ValueError("Wrong aspect ratio for " + row["file"])
    if row.get("transparent") and ("A" not in image.getbands() or image.getchannel("A").getextrema()[0] == 255):
        raise ValueError("Missing alpha for " + row["file"])


def image_path(root, name):
    if not isinstance(name, str) or not re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9_.-]{0,95}\.png", name):
        raise ValueError("Invalid image filename")
    path = root / name
    if path.is_symlink() or path.resolve().parent != root:
        raise ValueError("Image must be in the manifest directory")
    return path


def save_image(root, task, row, path, reason, fetch):
    from PIL import Image
    payload = dict(task=task, file=path.name, prompt=row["prompt"], ratio=row["ratio"],
                   transparent=row.get("transparent",False), reason=reason)
    if row.get("reference"):
        ref = image_path(root,row["reference"])
        if ref.stat().st_size > 3*1024*1024:
            raise ValueError("Reference exceeds 3 MB")
        payload["reference"] = base64.b64encode(ref.read_bytes()).decode()
    if path.exists():
        raise ValueError("Another worker wrote the image; recheck manifest")
    data = fetch(payload)
    if data is None:
        return False
    if reason == "auto":
        try:
            with Image.open(io.BytesIO(data)) as preview:
                validate(preview,row)
        except (ValueError,OSError):
            data = fetch(dict(payload,reason="invalid_image"))
            if data is None:
                return False
    with Image.open(io.BytesIO(data)) as img:
        validate(img,row)
        with tempfile.NamedTemporaryFile(dir=root,delete=False) as tmp:
            temp = Path(tmp.name)
        try:
            img.save(temp,format="PNG")
            if os.name == "nt":
                os.rename(temp,path)  # Windows refuses replacement.
            else:
                os.link(temp,path)
        finally:
            temp.unlink(missing_ok=True)
    return True


def run(manifest, reason=None, fetch=request_image):
    from PIL import Image
    root = manifest.resolve().parent
    spec = json.loads(manifest.read_text(encoding="utf-8-sig"))
    task = spec["task"]
    if not re.fullmatch(r"(?:rt-|local-)[A-Za-z0-9_.-]{1,90}", task):
        raise ValueError("Invalid task")
    seen, jobs = set(), []
    for row in spec["images"]:
        path = image_path(root, row["file"])
        if path.name.lower() in seen or row["ratio"] not in RATIOS or not row["prompt"].strip():
            raise ValueError("Invalid or duplicate image")
        seen.add(path.name.lower())
        if path.exists():
            with Image.open(path) as img:
                if img.format != "PNG":
                    raise ValueError("Existing asset must be PNG: " + path.name)
                validate(img, row)
        else:
            jobs.append((row,path))
    missing = [path.name for _,path in jobs]
    if reason is None:
        reason = "auto"
    if reason not in (*FAILURES, "auto"):
        raise ValueError("Invalid reason")
    stop = threading.Event()

    def produce(job):
        """Return True once saved, False when still queued in Gemini Batch or never sent."""
        row, path = job
        if stop.is_set():
            return False
        try:
            return save_image(root, task, row, path, reason, fetch)
        except BaseException:
            # Let requests already in flight finish and save, but send no more.
            stop.set()
            raise

    failure = None
    with ThreadPoolExecutor(max_workers=PARALLEL) as pool:
        futures = {pool.submit(produce,job): job[1].name for job in jobs}
        for future in as_completed(futures):
            try:
                if future.result():
                    missing.remove(futures[future])
            except Exception as error:
                failure = failure or error
    if isinstance(failure, urllib.error.HTTPError):
        return {"stage":"paused","status":failure.code,"missing":missing,
                "error":{403:"检查 Symphony 登录、启用状态和复刻权限",409:"请检查任务或已有请求",422:"请检查素材要求和 Gemini 回退设置",429:"今日次数已用完"}.get(failure.code,"补图失败，请检查后台")}
    if failure:
        raise failure
    return {"stage":"batch" if missing else "ready","missing":missing}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("manifest",type=Path)
    parser.add_argument("--flow-error", choices=FAILURES)
    args = parser.parse_args()
    try:
        result = run(args.manifest,args.flow_error)
    except Exception as exc:
        result = {"stage":"paused","error":type(exc).__name__,"detail":str(exc) if isinstance(exc, ValueError) else "Check manifest and image service"}
    if result["stage"] in ("batch","ready"):
        spec = json.loads(args.manifest.read_text(encoding="utf-8-sig"))
        import hashlib
        source = str(args.manifest.resolve())
        marker = pending_dir() / (hashlib.sha256(source.encode()).hexdigest()+".json")
        if result["stage"]=="batch":
            marker.parent.mkdir(parents=True,exist_ok=True)
            marker.write_text(json.dumps(dict(task=spec["task"],manifest=source)),encoding="utf8")
        else:
            marker.unlink(missing_ok=True)
    print(json.dumps(result,ensure_ascii=True))
    sys.exit(2 if result["stage"]=="paused" else 0)
