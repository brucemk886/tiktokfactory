"""python -m unittest discover -s studio-engine/tests"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from core.timing import align, plain, resolve, split  # noqa: E402


def spoken(text, step=0.4):
    return [{'text': w, 'start': round(i * step, 2), 'end': round(i * step + 0.3, 2)} for i, w in enumerate(text.split())]


class Timing(unittest.TestCase):
    def test_same_words_keep_their_times(self):
        words = spoken('why he left you')
        self.assertEqual(align([{'say': 'Why he'}, {'say': 'left you.'}], words), words)

    def test_different_tokens_share_the_stretch(self):
        out = align([{'say': 'He has two sides, and everyone sees one.'}], spoken('he has 2 sides and every one sees one'))
        self.assertEqual([plain(w['text']) for w in out], 'he has two sides and everyone sees one'.split())
        self.assertEqual(out[2]['start'], 0.8)
        self.assertEqual((out[5]['start'], out[5]['end']), (2.0, 2.7))
        self.assertTrue(all(a['start'] <= b['start'] for a, b in zip(out, out[1:])))

    def test_other_narration_is_refused(self):
        with self.assertRaisesRegex(ValueError, 'not what the soundtrack says'):
            align([{'say': 'Something else entirely is written here'}], spoken('why he will never let you go'))

    def test_accents_are_letters(self):
        self.assertEqual(plain('¿Qué?'), 'que')
        self.assertEqual(plain('él'), 'el')

    def test_moments(self):
        words = spoken('the guy and the other guy')
        at = lambda value: resolve(value, words, 0, 3, 'shot 1')
        self.assertEqual(at('@guy#2+0.5'), 2.5)
        self.assertEqual(at('@end-0.5'), 2.5)
        self.assertEqual(at({'text': '@guy'}), {'text': '@guy'})
        with self.assertRaises(ValueError):
            at('@girl')

    def test_samples_fit_their_words(self):
        for folder in (ROOT / 'templates').iterdir():
            if not (folder / 'sample.json').is_file():
                continue
            shots = json.loads((folder / 'sample.json').read_text('utf-8'))['shots']
            words = json.loads((folder / 'sample.words.json').read_text('utf-8'))
            self.assertEqual(len(split(shots, align(shots, words), words[-1]['end'] + 0.5)), len(shots))


if __name__ == '__main__':
    unittest.main()
