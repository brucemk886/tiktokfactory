# Studio film selection
Goal: simplify finished records and support multi-select downloads and deletion.
Decision: completed rows show the result. Keep approve and undo for the publication flow. Migration 0127 moves formerly returned records to pending. Selection spans pages within one tab. Deletion lists targets, reuses checked endpoints and reports individual failures. Folder downloads stream sequentially. Browsers without folder selection use individual downloads.
Files: migration 0127, studio-films.js, studio-library.js and tests, public psychology-library JS/CSS, UI manifest and psychology-results-ui.test.js.
Tests: desktop mock folder downloads, cancel destructive confirmation, remove failed records, permissions, review and publishing handoff. No production records selected for deletion.
Remaining: browser download policies can require permission for multiple files on browsers without folder selection.
