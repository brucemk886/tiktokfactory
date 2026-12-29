-- The accounts that films are made for. Each keeps one look: a style and one of its sets of characters.
CREATE TABLE studio_accounts (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 name TEXT NOT NULL,
 -- The TikTok account behind it, as the publishing service calls it, or ''.
 connection_id TEXT NOT NULL DEFAULT '',
 style TEXT NOT NULL DEFAULT '',
 -- '' is the set that the style came with.
 cast_id TEXT NOT NULL DEFAULT '',
 theme TEXT NOT NULL DEFAULT '',
 -- 1: earns by TikTok's rewards for videos of more than one minute, so shorter ones are refused.
 mid INTEGER NOT NULL DEFAULT 1,
 position INTEGER NOT NULL,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 deleted_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX studio_accounts_owner ON studio_accounts(owner_id, deleted_at, position);
CREATE UNIQUE INDEX studio_accounts_connection ON studio_accounts(owner_id, connection_id) WHERE connection_id <> '' AND deleted_at = 0;

-- Sets of characters that the owner made. What can be set is written in studio-engine/styles/<style>/cast.json.
CREATE TABLE studio_casts (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 style TEXT NOT NULL,
 name TEXT NOT NULL,
 theme TEXT NOT NULL DEFAULT '',
 look_json TEXT NOT NULL,
 used INTEGER NOT NULL DEFAULT 1,
 -- A picture of the set, drawn by the PC without any AI: a data URL, and whether it is waiting, done or failed.
 preview TEXT NOT NULL DEFAULT '',
 preview_state TEXT NOT NULL DEFAULT 'waiting',
 preview_note TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 1,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX studio_casts_owner ON studio_casts(owner_id, style, created_at);
CREATE INDEX studio_casts_preview ON studio_casts(updated_at) WHERE preview_state = 'waiting';

-- Which text an account shows on which day. `ordered_at` is 0 until its film is ordered; then style and cast are the ones it was ordered with.
CREATE TABLE studio_plan (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 account_id TEXT NOT NULL,
 day TEXT NOT NULL,
 slot INTEGER NOT NULL,
 script_id TEXT NOT NULL,
 style TEXT NOT NULL DEFAULT '',
 cast_id TEXT NOT NULL DEFAULT '',
 ordered_at INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL,
 UNIQUE(account_id, day, slot)
);
CREATE INDEX studio_plan_day ON studio_plan(owner_id, day);
CREATE INDEX studio_plan_script ON studio_plan(owner_id, script_id);

-- Fixed layouts (templates) that the owner opened for the accounts. The drawn styles are open anyway.
CREATE TABLE studio_layouts (owner_id TEXT NOT NULL, template TEXT NOT NULL, opened_at INTEGER NOT NULL, PRIMARY KEY(owner_id, template));

-- New styles that the owner wants to have, until they are built.
CREATE TABLE studio_style_requests (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 name TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('drawn','layout')),
 source_url TEXT NOT NULL DEFAULT '',
 note TEXT NOT NULL DEFAULT '',
 state TEXT NOT NULL DEFAULT 'new' CHECK(state IN ('new','making','sample','done')),
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX studio_style_requests_owner ON studio_style_requests(owner_id, created_at);

-- Whom a film is for, and the characters it was ordered with: { id, name, look }, or ''.
ALTER TABLE psychology_studio_board_tasks ADD COLUMN account_id TEXT NOT NULL DEFAULT '';
ALTER TABLE psychology_studio_board_tasks ADD COLUMN cast_json TEXT NOT NULL DEFAULT '';
ALTER TABLE psychology_studio_renders ADD COLUMN account_id TEXT NOT NULL DEFAULT '';
CREATE INDEX studio_renders_account ON psychology_studio_renders(account_id, script_id, created_at) WHERE account_id <> '';
