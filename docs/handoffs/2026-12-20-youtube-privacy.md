# 2026-12-20 YouTube deletion and approval
Goal: implement the Google review requirements in the publishing service.
Changes: migration 0101, src/youtube.js, auth.js, index.js, desktop accounts and YouTube controls, asset manifest and YouTube tests.
Disconnect removes channel grants and jobs, preserving independent media. Account removal clears all grants. After verifying an emailed request, open Accounts, edit the requested account, select 清除 YouTube 数据 and confirm the username. Process promptly within seven calendar days of the request. For a single channel use Disconnect. Google-side invalid grants are checked daily with retries and a 27-day stale cutoff. Do not restore deleted data from recovery snapshots.
Only authenticated admins can approve each item. Scheduling uses the approved settings. No public workflow endpoint.
Tests: 50 targeted Node tests and mocked Chrome two-item cancellation and submission. No live publication.
Follow-up: verify the deployed privacy pages and reply to the existing Google review thread. Monitor remote revocation failures and the privacy mailbox.
