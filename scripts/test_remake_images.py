import io
import json
import tempfile
import threading
import time
import unittest
from pathlib import Path
from urllib.error import HTTPError
from PIL import Image
from unittest.mock import patch
import remake_images
from remake_images import run

class Images(unittest.TestCase):
    def test_paths_and_key_follow_the_factory_folder(self):
        text = remake_images.INSTRUCTIONS
        self.assertNotIn("VideoFactory",text)
        self.assertNotIn("@",text)
        self.assertIn(str(Path(remake_images.__file__).resolve()),text)
        with tempfile.TemporaryDirectory() as folder, patch.object(remake_images,"ROOT",Path(folder)), \
                patch.dict("os.environ",{"FACTORY_API_KEY":""}):
            self.assertEqual(remake_images.pending_dir(),Path(folder)/"work"/"remake-batch-pending")
            with self.assertRaisesRegex(ValueError,"factoryApiKey"):
                remake_images.request_image({})
            data = Path(folder)/"data"
            (Path(folder)/"config.json").write_text(json.dumps(dict(workDir=str(data),factoryApiKey="k")),encoding="utf8")
            self.assertEqual(remake_images.pending_dir(),data/"remake-batch-pending")
            with patch("urllib.request.OpenerDirector.open") as send:
                send.return_value.__enter__.return_value.status = 202
                self.assertIsNone(remake_images.request_image({}))
            self.assertEqual(send.call_args[0][0].get_header("Authorization"),"Bearer k")
            self.assertEqual(send.call_args[0][0].full_url,"https://factory.tiktokaitool.com/api/v1/factory/remake-image")

    def test_auto_ratio_fallback(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"images.json"
            path.write_text(json.dumps(dict(task="local-ratio", images=[
                dict(file="a.png",prompt="sky",ratio="16:9")])),encoding="utf8")
            reasons = []
            def generate(payload):
                reasons.append(payload["reason"])
                buf = io.BytesIO()
                Image.new("RGB",(160,160 if len(reasons)==1 else 90)).save(buf,"PNG")
                return buf.getvalue()
            self.assertEqual(run(path,fetch=generate)["stage"],"ready")
            self.assertEqual(reasons,["auto","invalid_image"])

    def test_batch_keeps_processing_and_resumes(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"images.json"
            path.write_text(json.dumps(dict(task="local-queue",images=[
                dict(file=f,prompt="sky",ratio="16:9") for f in ["a.png","b.png"]])),encoding="utf8")
            buf=io.BytesIO()
            Image.new("RGB",(160,90)).save(buf,"PNG")
            result=run(path,fetch=lambda data: None if data["file"]=="a.png" else buf.getvalue())
            self.assertEqual(result,{"stage":"batch","missing":["a.png"]})
            self.assertTrue((path.parent/"b.png").exists())
            self.assertEqual(run(path,fetch=lambda data:buf.getvalue())["stage"],"ready")

    def test_three_at_once_and_failure_stops_new_requests(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"images.json"
            names = [f"{i}.png" for i in range(8)]
            path.write_text(json.dumps(dict(task="local-many",images=[
                dict(file=f,prompt="sky",ratio="16:9") for f in names])),encoding="utf8")
            buf = io.BytesIO()
            Image.new("RGB",(160,90)).save(buf,"PNG")
            sent, lock, first_three = [], threading.Lock(), threading.Barrier(3)
            def one_fails(payload):
                with lock:
                    sent.append(payload["file"])
                first_three.wait(5)
                if payload["file"]=="1.png":
                    raise HTTPError("test",502,"failed",{},None)
                time.sleep(0.3)
                return buf.getvalue()
            result = run(path,fetch=one_fails)
            self.assertEqual((result["stage"],result["status"]),("paused",502))
            self.assertEqual(sorted(sent),["0.png","1.png","2.png"])
            self.assertEqual(result["missing"],["1.png"]+names[3:])
            self.assertTrue((path.parent/"0.png").exists() and (path.parent/"2.png").exists())
            active, peak, resumed = [0], [0], []
            def count(payload):
                with lock:
                    resumed.append(payload["file"])
                    active[0]+=1
                    peak[0]=max(peak[0],active[0])
                time.sleep(0.05)
                with lock:
                    active[0]-=1
                return buf.getvalue()
            self.assertEqual(run(path,fetch=count),{"stage":"ready","missing":[]})
            self.assertEqual(sorted(resumed),["1.png"]+names[3:])
            self.assertEqual(peak[0],3)

    def test_resume(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"images.json"
            rows = [dict(file=name,prompt="landscape",ratio="16:9") for name in ["first.png","second.png","third.png"]]
            path.write_text(json.dumps(dict(task="local-example", images=rows)),encoding="utf8")
            first = path.parent/"first.png"
            Image.new("RGB",(160,90)).save(first)
            original = first.read_bytes()
            calls = []
            def generate(payload):
                calls.append(payload["file"])
                buf = io.BytesIO()
                Image.new("RGB",(160,90),"red").save(buf,"WEBP" if len(calls)==1 else "JPEG")
                return buf.getvalue()
            def off(payload):
                raise HTTPError("test",403,"disabled",{},None)
            self.assertEqual(run(path,fetch=off)["missing"],["second.png","third.png"])
            self.assertEqual(calls,[])
            self.assertEqual(run(path,"verification",off)["stage"],"paused")
            self.assertEqual(run(path,fetch=generate)["stage"],"ready")
            self.assertEqual(run(path,"timeout",generate)["missing"],[])
            self.assertEqual(sorted(calls),["second.png","third.png"])
            self.assertEqual(first.read_bytes(),original)
            self.assertTrue((path.parent/"second.png").read_bytes().startswith(b"\x89PNG"))
            rows[0]["file"]="../outside.png"
            path.write_text(json.dumps(dict(task="local-example",images=rows)),encoding="utf8")
            with self.assertRaises(ValueError):
                run(path,"failed", generate)

if __name__ == "__main__":
    unittest.main()
