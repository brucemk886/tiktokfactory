# Stage 3: Legacy Module Archival & Navigation Streamlining

## Goal

Streamline daily Factory navigation around the core Content Factory & Official Channel workflow while archiving legacy/backup module groups cleanly without breaking existing routes, permissions, or historical jobs.

## Decisions

- Kept `SIDEBAR_MODULES` array order, IDs, routes, and permissions unchanged in `factory-cloud/src/sidebar.js` for 100% compatibility, and tagged the four legacy/backup groups (`mid-video`, `novel-promotion`, `photo-factory`, `geelark-backup`) with `group.archived = true` (`ARCHIVED_SIDEBAR_GROUP_IDS`).
- Upgraded `public/access.js` (`renderCanonicalSidebars`) to render core navigation first (`业务总览` → `内容工厂` → `官方通道`), fold any enabled archived groups inside a collapsible `历史与备用（N）` drawer (`<details class="sidebar-archived">`, auto-open when visiting an archived page, omitted when all archived groups are disabled), and anchor system links (`工作记录` / `统一 API` / `账户管理`) at the bottom.
- Upgraded Account Management (`public/accounts.html`, `public/accounts.js`, `public/accounts.css`) to sort core groups first, tag archived groups with `历史/备用`, collapse unchecked archived groups by default, and provide 1-click presets (`一键仅留内容工厂主线`, `一键关闭历史/备用模块`, `折叠全部`, `展开全部`).
- Modernized the `/` Hub page (`public/hub.html`, `public/hub.js`, `public/hub.css`) to center on Content Factory (`/psychology-video-hits`), Official Channel (`/tiktok-connections`), and Autopilot (`/psychology-autopilot`), folding enabled archived lines into `#hubArchivedSection` and hiding turned-off modules automatically.

## Files changed

- `factory-cloud/src/sidebar.js`
- `factory-cloud/src/ui-asset-manifest.js`
- `public/access.js`, `public/admin-ui.css`
- `public/accounts.html`, `public/accounts.js`, `public/accounts.css`
- `public/hub.html`, `public/hub.js`, `public/hub.css`
- `scripts/sidebar-modules.test.js`
- `docs/CURRENT_STATE.md`

## Tests performed

- `node factory-cloud/scripts/ui-asset-manifest.mjs --check`: passed.
- `node --test --experimental-test-isolation=none` across 7 suites (`sidebar-modules.test.js`, `admin-ui-first-paint.test.js`, `psychology-member-permissions.test.js`, `psychology-module.test.js`, `psychology-video-hit-multi-niche.test.js`, `psychology-copy-library.test.js`, `factory-api.test.js`): 103 passed, 0 failed.

## Unfinished work

None for Stage 3.

## Recommended next step

Open `https://factory.tiktokaitool.com/accounts`, click `一键仅留内容工厂主线` + Save if desired, or bind `factory_chibi_bridge.py` to start automated multi-niche uploads.
