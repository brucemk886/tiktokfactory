# Delete unsuccessful film records
Goal: allow owners to remove failed and cancelled renders, board tasks and remixes from the film list and counts.
Decision: keep underlying jobs for retry history and late successes. A separate endpoint never removes assets or active jobs.
Files: migration 0126, studio-films.js, studio-library.test.js, psychology-library.js, UI manifest and psychology-library-ui.test.js.
Tests: desktop confirmation and deletion of a failed remix, retry of another film, owner and active status guards, counts and late completion.
Remaining: no live records were deleted. Use the failed tab to select individual records.
