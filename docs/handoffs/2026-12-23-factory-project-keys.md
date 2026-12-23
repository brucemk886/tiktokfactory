# Independent project API keys

Goal: let operators add integrations without interrupting existing callers.

Decision: migration 0107 adds factory_extra_api_keys alongside the original singleton. No existing records change. The admin-only keys endpoint returns metadata and supports named creation and individual revocation. Legacy key management remains scoped to the singleton. Bearer authentication checks the active admin and their permissions on each call.

Changed: factory-cloud migration, factory-api handler and tests, UI asset manifest, public/factory-api HTML, JS and CSS, CURRENT_STATE and FACTORY_API.

Verified: 19 focused tests passed. Desktop Chromium mock covered add, dismiss, cancel and revoke. Cloud suite 1586 passed, 35 failures matching baseline 5655ce1 in the isolated cloud-only install.

Pending: real credential creation intentionally left to the administrator. Next: create one key per integration, copy once and revoke only after switching clients.
