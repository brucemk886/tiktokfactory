# Extra computers for studio films

## Goal
Several Windows computers draw psychology films at the same time, set up by copying one folder.

## Decisions
See `docs/STUDIO-NODES.md`. Nodes use the worker API with `studioNode: true`; no migration, no change to the main worker.

## Files changed
`scripts/studio-node/`, claim, progress and complete in `factory-cloud/src/jobs.js`, `studio:bundle` in the deploy command.

## Tests performed
`scripts/studio-node/node.test.js`, `factory-cloud/src/studio-node.test.js`. On Linux, two nodes drew two real films (red-silhouette, dating-you, 62 s) at the same time against the real handlers with an in-memory database; one of them started with an old engine and updated itself first.
Drawing processes peaked at 79–270 MB each across the seven templates.

## Unfinished work
The folder was built on the main Windows computer (2.6 GB) and drew a short film offline with `try.mjs`. It has not run on a second computer or against the live factory.

## Recommended next step
Deploy, copy `D:\ChuPian` from the main computer, start it on one other computer and order two films.
