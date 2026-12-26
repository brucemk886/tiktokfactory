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
