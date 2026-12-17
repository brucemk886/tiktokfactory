"""Factory Muse connector. Run only in the authenticated Muse workspace."""
import json
import sys
import urllib.request
import urllib.parse
import uuid
from pathlib import Path

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused")

def api(action, task=None, data=None, index=None, reason=None, reset=None):
    query = {"id": task} if task else {}
    if reason:
        query["reason"] = reason
    if reset is not None:
        query["reset"] = int(reset)
    if index is not None:
        query["index"] = index
    url = "https://factory.tiktokaitool.com/ai-muse/" + action
    if query:
        url += "?" + urllib.parse.urlencode(query)
    method = "GET" if action in ("verify", "task", "reference") else "POST"
    if action == "upload":
        method = "PUT"
    req = urllib.request.Request(url, method=method, data=data if data is not None else (b"{}" if method == "POST" else None))
    req.add_header("User-Agent", "Factory-Muse-Connector/1.0 (+https://factory.tiktokaitool.com/ai-muse/setup)")
    req.add_header("Content-Type", "video/mp4" if data is not None else "application/json")
    add_surrogate_to_request(req, "custom.factoryvideo", allowed_hosts=["factory.tiktokaitool.com"])
    with urllib.request.build_opener(NoRedirect()).open(req, timeout=300 if data else 30) as res:
        if action == "reference":
            ext = {"image/jpeg":"jpg","image/webp":"webp","image/png":"png"}[res.headers.get_content_type()]
            folder = Path.home() / "workspace" / "factoryvideo" / task
            folder.mkdir(parents=True, exist_ok=True)
            path = folder / ("ref" + str(index) + "." + ext)
            path.write_bytes(res.read())
            return str(path)
        return json.load(res)

def main():
    cmd = sys.argv[1]
    if cmd == "verify":
        return api(cmd)
    if cmd == "claim":
        task = api(cmd)["task"]
        if task:
            task_id = str(uuid.UUID(task["task_id"]))
            print("claimed", task_id, file=sys.stderr, flush=True)
            if task["count"] not in range(5):
                raise ValueError("reference count")
            task["files"] = [api("reference", task_id, index=i) for i in range(task["count"])]
        return task
    task_id = str(uuid.UUID(sys.argv[2]))
    if cmd == "upload":
        path = Path(sys.argv[3]).resolve(strict=True)
        if not path.is_relative_to((Path.home() / "workspace").resolve()) or path.suffix.lower() != ".mp4" or not 32 <= path.stat().st_size <= 95000000:
            raise ValueError("invalid MP4 path or size")
        state = api("task", task_id)
        if state["status"] == "completed":
            return state
        if state["status"] != "processing":
            raise ValueError("task closed")
        if not state["uploaded"]:
            api("upload", task_id, data=path.read_bytes())
        return api("complete", task_id)
    if cmd in ("quota", "not_generated"):
        reset = sys.argv[3] if cmd == "quota" and len(sys.argv) == 4 else None
        return api("fail", task_id, reason=cmd, reset=reset)
    if cmd in ("task", "complete", "fail"):
        return api(cmd, task_id)
    raise ValueError("unknown command")

if __name__ == "__main__":
    print(json.dumps(main(), ensure_ascii=False))
