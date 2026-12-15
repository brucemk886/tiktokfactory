# Symphony single-image canvas
Goal: adapt xmyctk single-node canvas generation to Factory.
Changes: factory-cloud/package*.json, src/symphony-canvas.js, symphony-image.js, remake-image.js, remake-image.test.js, public/image-settings.html and docs/CURRENT_STATE.md.
Decisions: use a new project per requested image, synchronize a single Gemini node and verify the persisted settings before execution. Cross-day claim tracks the profile and node. Never repeat an uncertain submission. Older cue jobs can be queried only. Keep existing Gemini fallback for unsupported inputs and eligible failures before submission.
Tests: nine Node including simulated collaboration, ratio, count, identity, replay, desktop and Workers cases and three Python tests passed.
Remaining: no live generation. Verify one authorized image and actual credit delta, especially landscape and square. Investigate ambiguous submissions in Symphony before any retry.
