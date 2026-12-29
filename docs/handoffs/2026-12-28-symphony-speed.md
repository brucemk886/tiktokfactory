# Symphony image speed

Goal: shorten the wait for Symphony images. 38 production records: median 24 s from submission to stored image, about 30 s per image with setup, and the local helper sent them one by one.
Decisions: the helper sends 3 images at once; one manifest still uses one Symphony account. Canvas results are polled every 2 s instead of 4 s. Requests across several accounts at the same time were rejected because of account-linking risk. After a failure, images in flight are saved and no new ones are sent; rerun the same manifest to resume.
Paths: the helper runs from the factory folder (scripts/remake_images.py), no longer from H:/VideoFactory. The project API key comes from factoryApiKey in config.json or FACTORY_API_KEY, because the old sync_benchmarks.py existed only on the retired computer. Batch markers go to <workDir>/remake-batch-pending.
Files: scripts/remake_images.py, scripts/test_remake_images.py, factory-cloud/src/symphony-image.js, config.example.json, docs/CURRENT_STATE.md.
Tests: mocked Python and Node only. No live generation.
Remaining: deploy factory-cloud, git pull on the production computer, add the key, install Pillow for the Python in use. The launchers that claimed remake tasks (local_watcher.py, codex_worker.py, sync_benchmarks.py) and the gemini-web-batch-image skill were never in this repository. Until they are rebuilt nothing claims remake tasks by itself, and scripts/install_remake_images.py has nothing to patch.
