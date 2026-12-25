"""Chooses the skia that draws 7 to 11 times faster on Windows.

The Windows package on PyPI is built with a compiler that Skia itself calls dramatically slower. .github/workflows/skia-windows.yml
builds the same version with clang. It is fetched once to the user's own folder; the installed Python packages stay as they are.
Whenever anything goes wrong, the installed skia draws the film: slower, with the same pictures.
"""
import hashlib
import io
import os
import shutil
import sys
import tempfile
import time
import urllib.request
import zipfile
from pathlib import Path

VERSION = '144.0.post2+clang'
URL = 'https://github.com/brucemk886/tiktokfactory/releases/download/skia-windows-144.0.post2-clang/skia_python-144.0.post2%2Bclang-{0}-{0}-win_amd64.whl'
SHA256 = {
    'cp311': '9a36e268a61b354afbe73bd5fa17133da9ea957022bf1b9910e952db9c84363c',
    'cp312': '8cc8159261bd37300f1dfc251fc234e09d7ec44cc273ed06e85352c214ede80b',
    'cp313': '9b31998da9ef0d0c499d9e5c733c88217901c7cde8121bc8f5e99e8d50ee8a70',
}
DOWNLOAD_SECONDS = 180
RETRY_SECONDS = 3600


def _download(url):
    end = time.monotonic() + DOWNLOAD_SECONDS
    parts = []
    with urllib.request.urlopen(url, timeout=20) as response:
        while part := response.read(1 << 18):
            parts.append(part)
            if time.monotonic() > end:
                raise TimeoutError('the download took too long')
    return b''.join(parts)


def fetch(home, python, download=_download):
    """The folder with the fast skia for this Python, downloaded on first use."""
    folder = home / f'skia-{VERSION}-{python}'
    if folder.is_dir():
        return folder
    failed = home / 'failed.txt'
    if failed.is_file() and time.time() - failed.stat().st_mtime < RETRY_SECONDS:
        return None
    home.mkdir(parents=True, exist_ok=True)
    fresh = Path(tempfile.mkdtemp(prefix='new-', dir=home))
    try:
        data = download(URL.format(python))
        if hashlib.sha256(data).hexdigest() != SHA256[python]:
            raise ValueError('the download is damaged')
        with zipfile.ZipFile(io.BytesIO(data)) as wheel:
            for name in wheel.namelist():
                if name.endswith(('.pyd', '/icudtl.dat', '/LICENSE')):
                    (fresh / Path(name).name).write_bytes(wheel.read(name))
        try:
            fresh.rename(folder)
        except OSError:
            if not folder.is_dir():  # Otherwise another film fetched it at the same time.
                raise
        failed.unlink(missing_ok=True)
        return folder
    except Exception as error:
        failed.write_text(str(error), 'utf-8')
        raise
    finally:
        shutil.rmtree(fresh, ignore_errors=True)


def use():
    """Call before anything imports skia."""
    python = f'cp{sys.version_info.major}{sys.version_info.minor}'
    if os.name != 'nt' or sys.maxsize < 2 ** 32 or python not in SHA256 or not os.environ.get('LOCALAPPDATA'):
        return
    folder = None
    try:
        folder = fetch(Path(os.environ['LOCALAPPDATA']) / 'psychology-studio', python)
        if folder:
            sys.path.insert(0, str(folder))
            import skia  # noqa: F401
    except Exception as error:
        if folder:
            sys.path.remove(str(folder))
        print(f'fast skia is not available: {error}', file=sys.stderr)
