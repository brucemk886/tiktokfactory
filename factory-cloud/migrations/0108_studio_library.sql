-- The ten quiz templates are replaced by the studio engine, whose templates live in the repository (studio-engine/registry.js).
UPDATE psychology_studio_templates SET deleted_at = CAST(strftime('%s','now') AS INTEGER) * 1000, enabled = 0 WHERE is_builtin = 1 AND deleted_at = 0;

-- Source videos and soundtracks. They are kept until removed, unlike publishing assets, which are cleaned up after use.
CREATE TABLE psychology_studio_media (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 file_name TEXT NOT NULL,
 content_type TEXT NOT NULL,
 size INTEGER NOT NULL,
 digest TEXT NOT NULL,
 r2_key TEXT NOT NULL,
 created_at INTEGER NOT NULL
);

-- The copy library. One text can be filmed in any number of templates, so the storyboards are separate rows.
CREATE TABLE psychology_studio_scripts (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 title TEXT NOT NULL,
 language TEXT NOT NULL DEFAULT 'en',
 narration TEXT NOT NULL DEFAULT '',
 caption TEXT NOT NULL DEFAULT '',
 audio_mode TEXT NOT NULL DEFAULT 'tts' CHECK (audio_mode IN ('original','tts')),
 voice TEXT NOT NULL DEFAULT 'am_michael',
 speed REAL NOT NULL DEFAULT 1,
 media_id TEXT NOT NULL DEFAULT '',
 words_json TEXT NOT NULL DEFAULT '[]',
 listen_job_id TEXT NOT NULL DEFAULT '',
 listen_state TEXT NOT NULL DEFAULT '',
 template_hint TEXT NOT NULL DEFAULT '',
 source_ref TEXT,
 source_url TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('draft','ready')),
 revision INTEGER NOT NULL DEFAULT 1,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 deleted_at INTEGER NOT NULL DEFAULT 0,
 UNIQUE (owner_id, source_ref)
);
CREATE INDEX studio_scripts_owner ON psychology_studio_scripts(owner_id, updated_at DESC);
CREATE INDEX studio_scripts_listen ON psychology_studio_scripts(listen_job_id);

CREATE TABLE psychology_studio_boards (
 script_id TEXT NOT NULL,
 template TEXT NOT NULL,
 board_json TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1,
 updated_at INTEGER NOT NULL,
 PRIMARY KEY (script_id, template)
);

ALTER TABLE psychology_studio_renders ADD COLUMN script_id TEXT NOT NULL DEFAULT '';
CREATE INDEX studio_renders_script ON psychology_studio_renders(script_id, created_at DESC);

-- Hits found by the daily monitor. A style that no template covers waits for a decision, which holds for later hits too.
CREATE TABLE psychology_studio_finds (
 owner_id TEXT NOT NULL,
 external_id TEXT NOT NULL,
 video_url TEXT NOT NULL,
 title TEXT NOT NULL DEFAULT '',
 account_name TEXT NOT NULL DEFAULT '',
 stats_json TEXT NOT NULL DEFAULT '{}',
 reason TEXT NOT NULL DEFAULT '',
 template TEXT NOT NULL DEFAULT '',
 style_key TEXT NOT NULL DEFAULT '',
 media_id TEXT NOT NULL DEFAULT '',
 script_id TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 PRIMARY KEY (owner_id, external_id)
);
CREATE INDEX studio_finds_day ON psychology_studio_finds(owner_id, created_at DESC);

CREATE TABLE psychology_studio_styles (
 owner_id TEXT NOT NULL,
 style_key TEXT NOT NULL,
 name TEXT NOT NULL,
 reason TEXT NOT NULL DEFAULT '',
 decision TEXT NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending','import','ignore')),
 decided_at INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL,
 PRIMARY KEY (owner_id, style_key)
);
