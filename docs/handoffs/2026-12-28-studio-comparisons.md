# Studio comparison videos
Goal: provide a single left/right MP4 in film records including earlier films. Keep publication and standalone downloads on the original render.
Decision: FFmpeg on the main PC pads the original's last frame and uses only film audio. R2 stores a separate file with owner-scoped range playback. A claim excludes removed films and unavailable video inputs. Removing a film deletes the comparison too.
Files: migration 0125, studio-comparisons on PC and cloud, worker and job routes, studio-films, studio-library, public psychology-library JS/CSS, manifest and tests.
Verification: 48 tests including desktop playback and deletion, owner isolation and claim tests. FFmpeg test used a one-second source and three-second film with different tones.
Operations: node scripts/studio-comparisons.js drains pending work. The main PC worker starts the loop on its next launch. Do not restart an active renderer. Verify ready count after backfill.
