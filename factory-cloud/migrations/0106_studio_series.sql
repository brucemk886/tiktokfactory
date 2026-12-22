-- A series is the unit people review: one topic set, one format, one landing page. Samples are approved once, then stock refills itself.
CREATE TABLE psychology_studio_series (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 name TEXT NOT NULL,
 import_source TEXT NOT NULL UNIQUE,
 config_json TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'sampling' CHECK (status IN ('sampling','running','paused')),
 approved_at INTEGER NOT NULL DEFAULT 0,
 last_note TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX studio_series_owner ON psychology_studio_series(owner_id,updated_at DESC);
ALTER TABLE psychology_studio_versions ADD COLUMN series_id TEXT NOT NULL DEFAULT '';
ALTER TABLE psychology_studio_versions ADD COLUMN is_sample INTEGER NOT NULL DEFAULT 0;
CREATE INDEX studio_versions_series ON psychology_studio_versions(series_id,created_at DESC);
-- Long YouTube episodes: a reviewed script with narration. They are never produced as automatic variants.
CREATE TABLE psychology_studio_episodes (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 title TEXT NOT NULL,
 script_json TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1,
 render_id TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 deleted_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX studio_episodes_owner ON psychology_studio_episodes(owner_id,deleted_at,created_at DESC);
