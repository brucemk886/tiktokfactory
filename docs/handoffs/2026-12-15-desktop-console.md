# Desktop console theme

- Goal — Bring the online Factory desktop experience in line with xmyctk.
- Decisions — Keep the existing sidebar, routes, access controls and business logic. Use the shared white/violet palette, grouped menus, gradient overview and keyboard navigation. Ctrl+K lists only rendered sidebar links, including links inside collapsed groups.
- Files changed — public theme-ops, admin-ui, access, hub, image-settings, psychology workspace and operational styles, official group report and TikTok connection styles. Updated factory-cloud asset manifest, CURRENT_STATE and scripts/console-desktop.test.js.
- Tests performed — 37 passed across console-desktop, admin-ui-first-paint, sidebar-modules, ui-assets, psychology-content-layout, psychology-autopilot-dashboard-ui, psychology-operations-workspace-ui and remake-images-ui. Inspected desktop Chrome renders at 1440 and 1280 using local assets and mock navigation without live requests.
- Unfinished work — No authenticated production data walkthrough. Browser fixture covers shell states and does not simulate all data rows.
- Recommended next step — Verify the live asset versions after deployment and check high-volume tables in normal use.
