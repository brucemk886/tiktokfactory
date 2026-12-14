import io
import json
import tempfile
import unittest
from pathlib import Path
from urllib.error import HTTPError
from PIL import Image
from remake_images import run

class Images(unittest.TestCase):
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
            self.assertEqual(run(path,fetch=generate)["missing"],["second.png","third.png"])
            self.assertEqual(calls,[])
            self.assertEqual(run(path,"verification",off)["stage"],"paused")
            self.assertEqual(run(path,"verification",generate)["stage"],"ready")
            self.assertEqual(run(path,"timeout",generate)["missing"],[])
            self.assertEqual(calls,["second.png","third.png"])
            self.assertEqual(first.read_bytes(),original)
            self.assertTrue((path.parent/"second.png").read_bytes().startswith(b"\x89PNG"))
            rows[0]["file"]="../outside.png"
            path.write_text(json.dumps(dict(task="local-example",images=rows)),encoding="utf8")
            with self.assertRaises(ValueError):
                run(path,"failed", generate)

if __name__ == "__main__":
    unittest.main()
