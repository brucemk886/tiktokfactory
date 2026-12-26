# Template availability
- Goal and decision. Allow each owner to disable new orders for both formats without deleting templates or cancelling pending work.
- Changes. public/psychology-library.js, factory-cloud/src/studio-library.js and studio-library.test.js, migration 0119_studio_disabled_templates.sql.
- Verification. 30 library and looks tests passed, including a pending remix advancing to storyboard after disabling. UI syntax checked.
- Remaining. Git index write denied. Commit, push main, verify clean and matching origin/main, run npm run deploy in factory-cloud and check both tabs on desktop.
