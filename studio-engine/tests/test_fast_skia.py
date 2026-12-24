import hashlib
import io
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import fast_skia  # noqa: E402


def wheel():
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w') as pack:
        pack.writestr('skia.cp311-win_amd64.pyd', b'program')
        pack.writestr('skia.data/data/Lib/site-packages/icudtl.dat', b'letters')
        pack.writestr('skia.dist-info/METADATA', b'')
    return out.getvalue()


class FastSkia(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name) / 'home'
        self.data = wheel()
        patch = mock.patch.dict(fast_skia.SHA256, cp311=hashlib.sha256(self.data).hexdigest())
        patch.start()
        self.addCleanup(patch.stop)

    def test_is_fetched_once(self):
        download = mock.Mock(return_value=self.data)
        folder = fast_skia.fetch(self.home, 'cp311', download)
        self.assertEqual(sorted(f.name for f in folder.iterdir()), ['icudtl.dat', 'skia.cp311-win_amd64.pyd'])
        self.assertEqual(fast_skia.fetch(self.home, 'cp311', download), folder)
        self.assertEqual(download.call_count, 1)
        self.assertEqual([f.name for f in self.home.iterdir()], [folder.name])

    def test_a_damaged_download_is_refused_and_not_repeated_at_once(self):
        download = mock.Mock(return_value=self.data + b'x')
        with self.assertRaisesRegex(ValueError, 'damaged'):
            fast_skia.fetch(self.home, 'cp311', download)
        self.assertIsNone(fast_skia.fetch(self.home, 'cp311', download))
        self.assertEqual(download.call_count, 1)
        self.assertEqual([f.name for f in self.home.iterdir()], ['failed.txt'])


if __name__ == '__main__':
    unittest.main()
