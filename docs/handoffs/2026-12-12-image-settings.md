# Standalone AI image settings

Goal: move Flow fallback and Gemini key management out of Benchmarks.
Decision: admin-only /image-settings and /api/image-settings. Up to three AES-GCM encrypted keys, explicit selection plus existing system option. Adding a key does not enable paid generation. Removing or rotating the selected key disables it. Preserve the server-side IMAGE_KEY_MASTER Worker secret across deployments. Do not replace without re-encrypting saved keys. No change to analysis or publishing.
Files: image-settings HTML/CSS/JS, navigation and admin module registration, benchmark UI and route, image-settings and remake-image services, UI manifest, desktop and service tests.
Tests: 41 focused tests passed. Full suite 1580 passed and the same 15 failures as the prior baseline. Used mocked keys and an isolated database for desktop enrollment, same-origin controls, encryption, selection and deletion.
Remaining: no live API key enrollment or paid generation performed. Next: admin adds the intended key, tests model visibility and explicitly selects it. A successful model lookup does not validate credits or image billing.

## Saved menu follow-up
Production had an explicit versioned admin selection that bypassed the legacy menu defaults. Migration 0096 adds the image-settings link once to saved admin menus with factory-api and leaves operator menus unchanged. Regression coverage in remake-image.test.js verifies both versions, repeated migration and final menu order. 41 menu, migration, Factory API and image tests passed. Verify the deployed admin selection and reload the console.
