"""Render one stored script to MP4.

    python render.py --script script.json --words words.json --audio voice.wav --ratio 9:16 --out out.mp4
    python render.py ... --stills 0.5 12.3 --out folder       # a few frames for checking
"""
import argparse
import importlib
import json
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from concurrent.futures.process import BrokenProcessPool
from pathlib import Path

# Every worker draws on one core. Numpy would otherwise reserve memory for a thread per core in each of them.
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')

from core import fast_skia  # noqa: E402

fast_skia.use()

import skia  # noqa: E402

from core.timing import align  # noqa: E402

FPS = 30
film = None


def _full_speed():
    """Windows moves programs without a window to the slow cores of a processor that has two kinds. This asks it not to."""
    if os.name != 'nt':
        return
    import ctypes
    from ctypes import wintypes

    class Throttling(ctypes.Structure):
        _fields_ = [('version', wintypes.ULONG), ('control', wintypes.ULONG), ('state', wintypes.ULONG)]

    kernel = ctypes.WinDLL('kernel32')
    kernel.GetCurrentProcess.restype = wintypes.HANDLE
    kernel.SetProcessInformation.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    setting = Throttling(1, 1, 0)  # Version 1; take control of the execution speed; no throttling.
    kernel.SetProcessInformation(kernel.GetCurrentProcess(), 4, ctypes.byref(setting), ctypes.sizeof(setting))  # 4 = ProcessPowerThrottling


def _open(script, words, duration, ratio):
    global film
    _full_speed()
    name = script['template'].replace('-', '_')
    if not name.isidentifier() or not (Path(__file__).parent / 'templates' / name / 'film.py').is_file():
        sys.exit(f'unknown template {script["template"]}')
    film = importlib.import_module(f'templates.{name}.film').Film(script, words, duration, ratio)


def _frame(index):
    return bytes(film.at(index / FPS).encodeToData(skia.kJPEG, 96))


def probe_duration(ffprobe, path):
    out = subprocess.run([ffprobe, '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)], capture_output=True, text=True, check=True)
    return float(out.stdout)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--script', required=True)
    parser.add_argument('--words', required=True, help='[{text,start,end}] for the soundtrack')
    parser.add_argument('--audio', required=True)
    parser.add_argument('--ratio', choices=['9:16', '16:9'], default='9:16')
    parser.add_argument('--out', required=True)
    parser.add_argument('--images', help='folder with the pictures the script names')
    parser.add_argument('--stills', nargs='*', type=float)
    parser.add_argument('--jobs', type=int, default=max(1, min(6, (os.cpu_count() or 2) - 1)), help='drawing processes; each needs several hundred MB')
    parser.add_argument('--ffmpeg', default='ffmpeg')
    parser.add_argument('--ffprobe', default='ffprobe')
    args = parser.parse_args()
    script = json.loads(Path(args.script).read_text('utf-8'))
    script['imageFolder'] = args.images and str(Path(args.images).resolve())
    words = json.loads(Path(args.words).read_text('utf-8'))
    duration = probe_duration(args.ffprobe, args.audio)
    try:
        setup = (script, align(script['shots'], words), duration, args.ratio)
        _open(*setup)  # Report script errors before any worker starts.
    except (ValueError, KeyError) as error:
        sys.exit(f'script error: {error}')
    if args.stills is not None:
        folder = Path(args.out)
        folder.mkdir(parents=True, exist_ok=True)
        for t in args.stills:
            (folder / f'{t:06.2f}.jpg').write_bytes(_frame(round(t * FPS)))
        return
    total = int(duration * FPS)
    encoder = subprocess.Popen([
        args.ffmpeg, '-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', str(FPS), '-i', '-', '-i', args.audio,
        '-map', '0:v', '-map', '1:a', '-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium',
        '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', args.out], stdin=subprocess.PIPE)
    try:
        # Unlike multiprocessing.Pool, this notices a worker that was killed, for example when memory runs out.
        with ProcessPoolExecutor(args.jobs, initializer=_open, initargs=setup) as pool:
            for done, jpeg in enumerate(pool.map(_frame, range(total), chunksize=8), 1):
                encoder.stdin.write(jpeg)
                if done % 60 == 0 or done == total:
                    print(f'progress {done}/{total}', flush=True)
    except BrokenProcessPool:
        encoder.kill()
        sys.exit('a drawing process stopped, probably because memory ran out; close other programs or lower studioJobs')
    encoder.stdin.close()
    if encoder.wait():
        sys.exit('ffmpeg could not encode the video')


if __name__ == '__main__':
    main()
