# Studio short video publishing

## Goal and decisions
One manual confirmation for an approved 9:16 film. The existing official TikTok batch, optional Reels and optional scheduled YouTube upload are inserted together in D1. The queues execute independently and do not cancel each other. No real publication was requested.

## Setup
For Instagram Login, configure a Meta app for a professional account with instagram_business_basic and instagram_business_content_publish. Register https://factory.tiktokaitool.com/api/shorts/callback exactly. Set INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET through Worker secrets, using the Instagram app credentials. Keep the existing IMAGE_KEY_MASTER unchanged. INSTAGRAM_GRAPH_VERSION defaults to v23.0. Use the account connection in /psychology-studio-films?networks=1. The first real authorization and post still need verification. Check the account role and app access level before inviting other accounts.

## Files
Migration 0123, shorts.js, index.js, auth.js, studio-films.js, psychology-studio.js, psychology-video-hit-publishing.js, psychology-auto-publish.js in cloud, public and scripts, public/psychology-library.js, UI manifest, studio-publish-handoff.test.js and psychology-selected-ui.test.mjs.

## Verification and remaining work
106 focused tests and a separate desktop mock form run. No live credentials used. Verify Meta can fetch an expiring R2 URL and confirm actual Reels and Shorts classification with a separately authorized first publication. In case of an unknown result check Instagram before any manual action. Disconnect removes local grants and history, not posts already submitted to Meta.
