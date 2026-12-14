"""Install the Symphony-first instructions on the existing Windows production host."""
import argparse
import os
from pathlib import Path
import shutil
import tempfile
import time

def install(root):
    sources = {}
    helper = root / "remake_images.py"
    sources[helper] = Path(__file__).with_name(helper.name).read_bytes()
    for name in ["local_watcher.py","codex_worker.py"]:
        path = root / name
        original = path.read_bytes()
        code = original.decode("utf-8")
        if "from remake_images import INSTRUCTIONS" in code:
            continue
        lines = code.splitlines(keepends=True)
        if name == "local_watcher.py":
            matches = [i for i,line in enumerate(lines) if "缺道具图时优先走 Google Flow" in line]
            if len(matches)!=1:
                raise ValueError("Unexpected watcher format")
            lines[matches[0]] = '        INSTRUCTIONS,\n'
            anchor = "def build_prompt("
            index = next(i for i,line in enumerate(lines) if line.startswith(anchor))
            lines.insert(index+1,"    from remake_images import INSTRUCTIONS\n")
        else:
            index = next(i for i,line in enumerate(lines) if line.strip()=="prompt = (")
            lines.insert(index,"    from remake_images import INSTRUCTIONS\n")
            end = next(i for i,line in enumerate(lines) if "out_file =" in line and i>index)
            lines.insert(end,"    prompt += INSTRUCTIONS\n")
        sources[path] = "".join(lines).encode("utf-8")
    for path,content in sources.items():
        compile(content,str(path),"exec")
    for path,content in sources.items():
        if path.exists():
            if path.read_bytes()==content:
                continue
            shutil.copy2(path,path.with_name(path.name+".before-images-"+str(time.time_ns())+".bak"))
        with tempfile.NamedTemporaryFile(dir=root,delete=False) as f:
            f.write(content)
        os.replace(f.name,path)
        print("Installed",path.name)

if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("scripts_dir",type=Path)
    install(parser.parse_args().scripts_dir)
