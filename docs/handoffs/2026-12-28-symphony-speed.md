# Symphony image speed

Goal: shorten the wait for Symphony images. 38 production records: median 24 s from submission to stored image, about 30 s per image with setup, and the local helper sent them one by one.
Decisions: the helper sends 3 images at once; one manifest still uses one Symphony account. Canvas results are polled every 2 s instead of 4 s. Requests across several accounts at the same time were rejected because of account-linking risk. After a failure, images in flight are saved and no new ones are sent; rerun the same manifest to resume.
Files: scripts/remake_images.py, scripts/test_remake_images.py, factory-cloud/src/symphony-image.js.
Tests: mocked Python and Node only. No live generation.
Remaining: deploy factory-cloud, then run scripts/install_remake_images.py against the scripts folder on the production host. Compare the next real batch with the numbers above.
