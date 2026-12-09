# Sidebar selection persistence

## Goal

Keep explicitly saved Factory sidebar selections exact and make each desktop Account Management group quick to edit.

## Decisions

- Account creation and explicit module updates store `"@sidebar:v1"` as the first item in the existing `sidebar_modules_json` array. Marked rows return only catalog IDs allowed for the user's role. Account Management is pinned for admins on write.
- Unmarked rows retain the existing implied grants until an explicit module save. Metadata-only updates preserve the stored array. Role changes filter the stored grants for the target role and keep the row's existing format.
- D1 continues to see a flat array of module IDs alongside the marker. Existing `json_each` equality checks work with either format.
- Group controls select or clear their own checkboxes, even when collapsed. Save updates the form and account list from the API response and refreshes the signed-in user's live sidebar.

## Files changed

- `factory-cloud/src/auth.js`
- `factory-cloud/src/psychology-member-permissions.test.js`
- `factory-cloud/src/ui-asset-manifest.js`
- `public/accounts.js` and `public/accounts.css`
- `scripts/psychology-member-ui.test.js`

## Tests performed

- Focused auth, sidebar and console tests passed 61 of 61. Temporary DOM event tests passed 2 of 2.
- Factory source tests passed 1,065 and failed 5. The original tree passed 1,062 and failed the same 5 tests. The three Puppeteer cases were omitted because `puppeteer-core` was unavailable.
- The baseline failures were the novel exceptions cron assertion, a website date-range assertion and three blocked subprocesses in the workerd, website-links and UI asset tests. The manifest was rebuilt with `npm run assets:manifest` and passed its direct `--check` using the tracked asset paths supplied by Git.
- Desktop Chrome launch and the browser tooling were blocked in this session. The desktop browser regression is included for a browser-capable run.

## Unfinished work

None for Stage 1. Puppeteer browser test was not executed locally because `puppeteer-core` is not installed in this environment.

## Recommended next step

Proceed to Stage 2 (generalizing `videoHits` as a multi-niche content hub) or verify live Account Management group toggles directly on `https://factory.tiktokaitool.com/accounts`.
