# Separate science and historical storytelling

- Goal: Rename the combined research category to 历史与故事纪实 and add 科普 independently.
- Decision: Keep the existing cohort and all dated observations in the renamed track. Start science empty. Preserve Learning. Canonicalize legacy imports and expose trackNames for discovery even before any science account is added.
- Files: migration 0128, viral-categories, viral-tracks, viral-videos, viral-daily, API catalog, dashboard, manifest and tests.
- Tests: 60 passed across API, migrations, permissions, UI assets and desktop interactions.
- Remaining: The external Gemini scheduled prompt is user-managed. Its updated instructions are available on the task tab.
- Next: Import verified science explainers using 科普 as the category.
