# TikTok Symphony image fallback

Goal: bring the xmyctk Creative Studio image flow to Factory.
Decision: single admin-managed encrypted web profile, verified before storage. Explicitly select Symphony instead of Gemini after Flow fails. Shared daily cap, separate cached images, same-day pending remote ID resume. No automatic change to existing policies.
Changed: factory-cloud/src/{symphony-image,image-settings,remake-image,remake-image.test,ui-asset-manifest}.js, public/image-settings.{html,js}, scripts/{remake_images.py,test_remake_images.py,remake-images-ui.test.js}.
Tests: Node service, headless desktop and Python resume including WebP. Mock provider only.
Remaining: no live session or generation tested. Text only, ratio via prompt and local validation, no transparent output or reference upload. Session expiration requires admin update. Verify a single image with authorized login before expanding the limit. Install scripts/install_remake_images.py on other local hosts for WebP.

## Symphony first (supersedes the initial policy)
Goal: skip Flow and send missing frames to Symphony, then use the selected Gemini key only if authorized.
Decision: new auto requests pause without an enabled Symphony profile. Saving the profile preselects a previously enabled Gemini key but requires explicit policy activation. Separate daily counters with the same limit. Unsupported inputs, exhausted studio quota, operational failures or invalid images can fall back. Do not resubmit moderation rejections. A remote job can still complete after a timeout.
Files: same services, UI and tests above, scripts/install_remake_images.py and scripts/test_remake_images.py.
Tests: mocked service and desktop plus Python auto/resume and aspect mismatch. No live generation.
Remaining: admin must configure Symphony in production, verify the fallback key and save. Use one real image to verify before raising caps. Restart long-lived launchers when idle if instructions were cached.

## Multiple Symphony profiles
Goal: allow adding multiple independent logins on /image-settings.
Decision: preserve legacy encrypted slot on read and convert on next settings save. New accounts join the enabled pool. Assign by task hash, resume by the original encrypted profile version. A changed pool can affect new frames. Last profile disabled or deleted stops auto-generation. Preserve shared Symphony limits and existing Gemini fallback.
Files: factory-cloud/src/{image-settings,remake-image,remake-image.test,ui-asset-manifest}.js, public/image-settings.{html,js}, scripts/remake-images-ui.test.js, docs/CURRENT_STATE.md.
Tests: 6 Node service and desktop cases plus 2 Python cases passed with mock data.
Remaining: no live login or generation performed. Next, verify authorized accounts in the admin list.

## Save feedback
Goal: diagnose an unconfirmed add. No production profile was present when checked.
Decision: keep masked input in the open dialog on failure, show explicit validation and request progress, confirm slot and revision with a fresh GET. Clear on close. No verification bypass.
Files: public/image-settings.{html,js,css}, factory-cloud/src/ui-asset-manifest.js, scripts/remake-images-ui.test.js.
Tests: six Node tests including desktop invalid ID, mocked 401, retry and successful readback.
Remaining: actual original error unknown. Check the new dialog message if the issue recurs.

## Worker connection failure
Reproduced an invalid redirect mode in workerd before any upstream request. Use manual redirects and reject non-success statuses for Symphony and Gemini. Report safe status details on verification errors.
Changed factory-cloud/src/{image-settings,remake-image,remake-image.test,symphony-image}.js and scripts/remake-images-ui.test.js. Seven Node/desktop/workerd and two Python cases passed. Workerd uses mocked upstream responses. Real session verification remains pending administrator retry.

## Per-account credits
Goal: show each Symphony account's current credits. Read only through the admin settings route. Query on load and profile save, individual refresh and two concurrent workers for refresh all. Zero is distinct from missing. No routing changes.
Files: public/image-settings.{html,js,css}, factory-cloud/src/{image-settings,symphony-image,remake-image.test,ui-asset-manifest}.js and scripts/remake-images-ui.test.js.
Tests: seven Node/desktop/Workers cases and two Python cases passed with mocks. Live balance not verified. Next: confirm values in the admin list with valid accounts.
