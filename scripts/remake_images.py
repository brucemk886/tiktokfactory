"""Flow is run by the existing browser operator. Only send missing frames to Factory."""
import argparse
import base64
import io
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import urllib.error
import urllib.request



ROOT = Path(r"H:\VideoFactory")
RATIOS = {"16:9":16/9, "9:16":9/16, "1:1":1}
FAILURES = ("verification", "not_free", "timeout", "unavailable", "failed")
INSTRUCTIONS = r"""
缺图流程（取代旧版直接生图说明）：复用已有素材后，将待生图清单保存到本任务独立工作目录的 images.json。
格式 {"task":"云端rt-任务ID或本地local-唯一编号","images":[{"file":"bg.png","ratio":"16:9","prompt":"英文画面描述"}]}，仅支持英文数字点下划线连字符文件名，画幅 16:9 / 9:16 / 1:1。可选 transparent:true、reference:"同目录参考图.png"。
执行 python H:\VideoFactory\scripts\remake_images.py "<清单路径>"，只处理返回的 missing。先用现有浏览器 Google Flow，仅在界面确认本次 0 积分且免费时生成，不使用付费选项。按清单原名保存 PNG 到清单目录，成功的图片不重复生成。
若 Flow 弹出验证，停止操作，不反复尝试；收费或无法确认免费也停止。已通过验证的 Flow 成图不得重新请求。仅出现这些情况或生成失败、超时、服务不可用时，运行相同命令追加 --flow-error verification / not_free / failed / timeout / unavailable（只填对应的一项），自动检查缺图并按工厂后台开关补图。内容被拒绝时禁止换通道重试。
检查结果：missing 为空才继续渲染。若暂停，保留清单和已完成素材，报告原因，不自行调用付费 API，不上传未完成的视频。恢复时沿用同一清单和任务编号。
"""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request_image(payload):
    from sync_benchmarks import load_cfg
    url, key = load_cfg()
    if url != "https://factory.tiktokaitool.com":
        raise ValueError("Unexpected Factory URL")
    req = urllib.request.Request(url + "/api/v1/factory/remake-image",
        data=json.dumps(payload).encode(), headers={"Authorization": "Bearer " + key,
        "Content-Type": "application/json", "Accept": "image/*"})
    with urllib.request.build_opener(NoRedirect).open(req, timeout=140) as response:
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
        return {"missing":missing, "stage":"flow" if missing else "ready"}
    if reason not in FAILURES:
        raise ValueError("Invalid reason")
    for row,path in jobs:
        payload = dict(task=task, file=path.name, prompt=row["prompt"], ratio=row["ratio"],
                       transparent=row.get("transparent",False), reason=reason)
        if row.get("reference"):
            ref = image_path(root,row["reference"])
            if ref.stat().st_size > 3*1024*1024:
                raise ValueError("Reference exceeds 3 MB")
            payload["reference"] = base64.b64encode(ref.read_bytes()).decode()
        if path.exists():
            raise ValueError("Another worker wrote the image; recheck manifest")
        try:
            data = fetch(payload)
        except urllib.error.HTTPError as error:
            return {"stage":"paused","status":error.code,"missing":missing,
                    "error":{403:"检查补图开关和复刻权限",409:"请检查任务或已有请求",422:"Symphony 仅支持普通文生图，请检查提示词长度、参考图和透明背景",429:"今日次数已用完"}.get(error.code,"补图失败，请检查后台")}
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
        missing.remove(path.name)
    return {"stage":"ready","missing":[]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("manifest",type=Path)
    parser.add_argument("--flow-error", choices=FAILURES)
    args = parser.parse_args()
    try:
        result = run(args.manifest,args.flow_error)
    except Exception as exc:
        result = {"stage":"paused","error":type(exc).__name__,"detail":str(exc) if isinstance(exc, ValueError) else "Check manifest and image service"}
    print(json.dumps(result,ensure_ascii=True))
    sys.exit(2 if result["stage"]=="paused" else 0)
