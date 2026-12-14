# Gemini Batch for remake images

Goal: use asynchronous Gemini Nano Banana 3 fallback after Symphony and show comparable 1K output prices.
Decision: existing fallback authorization required. Batch default in Symphony mode, standard optional. Admission uses Beijing daily limit. Poll and dispatch on five-minute cron. Up to 50 per pass when full or oldest age 30 min, max four images per inline request to bound Worker memory. Poll up to eight groups per pass. D1 tracks hashes, state and remote IDs, private R2 holds temporary requests and final files. No automatic standard retries. Key changes or disabled generation can pause work. Unconfirmed submissions require review before retry.
Files: migration 0097, factory-cloud/src/{index,image-settings,remake-image,remake-image.test,remake-batch,ui-asset-manifest}.js, public/image-settings.{html,js}, scripts/{remake_images.py,test_remake_images.py,remake-images-ui.test.js}.
Tests: eight Node desktop/service/Workers and three Python tests with mocked external calls, including concurrent submission and partial failures.
Remaining: no paid live job. Validate a small batch before large runs. Local operators must revisit original manifests from H:/VideoFactory/_batch_pending when active. This does not schedule seven days of publishing or change the number of jobs created. Prices are static estimates for output only.
