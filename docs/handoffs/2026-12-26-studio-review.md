# Studio production and review

## Goal and decisions
Reduce repeated setup, warn before remaking films, and review completed videos in the existing records page. Store presets per owner. Review is reversible. Existing films start pending. Review controls links in the studio library only and never changes existing publication jobs.

## Files
Migration 0120, studio-library.js and its tests, studio-films.js, public psychology-library.js and psychology-results.js, UI manifest, psychology-results-ui.test.js, CURRENT_STATE.md.

## Verification
46 tests passed including Chrome desktop with local fixtures, studio library, looks, results, publish handoff, film render and UI assets. No live publishing or rendering.

## Remaining and next step
Verify five-frame sampling on real media. The preview check does not assess audio or subtitles. Duplicate warnings use script identity, text, remix history and matching first 80 characters, not semantic similarity. Recommendations use daily plays and engagement. Account-level scheduling, review enforcement outside studio, automated quality checks and performance-driven allocation remain separate work. Check real account mapping before integrating scheduling.
