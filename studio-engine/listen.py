"""Writes down what a video or audio file says, with the time of every word.

    python listen.py --media original.mp4 --out words.json

Needs faster-whisper. The result is {"language": "en", "duration": 72.6, "words": [{"text", "start", "end"}]}.
"""
import argparse
import json
from pathlib import Path

from faster_whisper import WhisperModel


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--media', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--model', default='small')
    args = parser.parse_args()
    model = WhisperModel(args.model, device='cpu', compute_type='int8')
    segments, info = model.transcribe(args.media, word_timestamps=True, vad_filter=True, condition_on_previous_text=False)
    words = [{'text': w.word.strip(), 'start': round(w.start, 3), 'end': round(w.end, 3)} for s in segments for w in s.words if w.word.strip()]
    Path(args.out).write_text(json.dumps({'language': info.language, 'duration': round(info.duration, 2), 'words': words}, ensure_ascii=False), 'utf-8')


if __name__ == '__main__':
    main()
