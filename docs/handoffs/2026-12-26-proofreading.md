# Misheard words are corrected before filming (2026-12-26)

## Why

Two films had captions with wrong words (`U2`, `Sully`, `bottom light`, a doubled `you. them`). Three recognition models were compared on both recordings: Parakeet v2 (used by the daily monitor), Whisper small.en and Whisper large-v3 turbo. The Whisper models got two of the five wrong places right and made new mistakes ("marry" for "mirror"). `Sully` and `bottom light` came out of all three, so a larger model does not solve it; the sentence has to be understood.

## How

- `factory-cloud/src/studio-proof.js`: a recognised text is handed to the AI on the PC as work of the kind `proof`. It replies with replacements (`at`, `old`, `new`), and the cloud puts them into the timed words. Nothing else can change, and more than a tenth of the words is refused.
- Texts that a film or remix waits for come first, then storyboards, then remixes, then the rest of the library. If proofreading fails, the film goes on with the words as they were.
- Left alone: texts edited by hand, texts that already have a storyboard, AI voices.
- The corrections are shown above the text in 视频文案.
- The PC program needs no update: its reply for a kind it does not know has the right shape already.

`node scripts/studio-writer-try.mjs proof` lets the signed-in programs correct the real mistakes above without touching the factory.

Migration `0117_studio_proofreading.sql`.

## Second listening

Proofreading by text alone cannot know a word that is missing: it wrote `share their emotions` where the voice says `express their emotions`, and left `meant. Thank you.` for `meant to you.` So the PC hears the recording once more with its Whisper model (`studio-engine/listen.py`, the one that recognises uploads) and gives the AI both texts.

- The `proof` task carries a signed link to the recording. The PC adds what it heard to the prompt and returns it with the corrections; a corrected word takes the time at which the second listening heard it.
- `scripts/studio-second-listening.js` lists what was heard while the first text has a pause. These are whole sentences that the first recogniser skipped, and the AI overlooked them without the list.
- If the recording, Python or the model is missing, or listening takes over ten minutes, the text is proofread alone as before. An older PC program ignores the link.
- `node scripts/studio-writer-try.mjs proof <proxy or ""> <folder>` does the same for recordings in a folder (`name.m4a`, `name.json` with title, language and words) and saves `result.json`. It reads `config.json` of the current directory. Nothing goes to the factory.
