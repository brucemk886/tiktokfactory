# TikTok Symphony image fallback

Goal: bring the xmyctk Creative Studio image flow to Factory.
Decision: single admin-managed encrypted web profile, verified before storage. Explicitly select Symphony instead of Gemini after Flow fails. Shared daily cap, separate cached images, same-day pending remote ID resume. No automatic change to existing policies.
Changed: factory-cloud/src/{symphony-image,image-settings,remake-image,remake-image.test,ui-asset-manifest}.js, public/image-settings.{html,js}, scripts/{remake_images.py,test_remake_images.py,remake-images-ui.test.js}.
Tests: Node service, headless desktop and Python resume including WebP. Mock provider only.
Remaining: no live session or generation tested. Text only, ratio via prompt and local validation, no transparent output or reference upload. Session expiration requires admin update. Verify a single image with authorized login before expanding the limit. Install scripts/install_remake_images.py on other local hosts for WebP.
