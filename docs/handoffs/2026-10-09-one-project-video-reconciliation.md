# TikTok One project video reconciliation (read-only)

## Goal
Read the official project list and reconcile a 20-task batch against factory and Hub status.

## Findings and decisions
- All 20 tasks have provider PUBLISH_COMPLETE receipts normalized to published.
- The complete official project list contains 19 videos: 13 current and 6 historical. The current 13 are approved and scheduled.
- Seven current videos were not matched. Five have item IDs and account video index entries, including some nonzero views. Two have no item ID.
- All 20 stored tasks carry the same nonempty invitation link and campaign/account/anchor settings. Client omission is not established.
- The sibling Hub queue normalizes generic completion without confirming One inclusion, review or final public release. The factory inherits this status.
- Do not automatically retry unmatched tasks: five already have account video records.
- Only SELECT queries and browser reads were used. No publishing, joining, review, rescheduling, cancellation or worker interruption.

## Files changed
This handoff only; no product code. Private reconciliation evidence and HTML/JSON are under the primary checkout's ignored tmp/one20-* paths. Do not put raw exports, handles, captions, credentials or other private customer data in Git.

## Validation
Reconciled 20 tasks with the full 19-row official video table and both pages of the 21-row collaboration table. Read provider receipts, stored project settings, account video index and join history. No tests or deployment apply to this read-only investigation.

## Unfinished work and next step
Obtain authoritative diagnostics explaining unmatched project submissions before deciding on retries. If implementation is requested, distinguish transport, One submission, review, scheduled and public-release states, and revisit cleanup eligibility. Generic transport completion cannot establish final publication.

The existing brand-side Hub bridge exposes project/membership reads, not the browser's full review-video list. This investigation retrieved that list through the authenticated official browser; it does not establish that the production API already returns draft/review rows.

## Follow-up: submission timing
- Factory item schedules were all 14:06:00 (UTC+8), with 20 distinct accounts and one video per account. The picker interval applies between successive videos assigned to the same account.
- Hub account spreading produced 20 distinct due times from 14:07:43 to 14:12:28. The implementation defaults to a 300-second deterministic account-offset window.
- Recorded successful submission acknowledgements span 14:08:35 to 14:12:43 (4 minutes 8 seconds). Several same-minute submissions are about two seconds apart; this is a spread window, not a fixed minimum delay between all accounts.
- All 20 persisted retry_count values are zero and task errors are empty. No retained evidence establishes concurrency as the reason seven videos were absent from the One project.
