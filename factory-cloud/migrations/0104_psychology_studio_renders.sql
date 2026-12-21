-- Psychology Studio MP4 render queue & Material Library ingest history (links Topic × Template × Monetization Goal -> ready MP4 asset).
CREATE TABLE IF NOT EXISTS psychology_studio_renders (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  topic_id TEXT NOT NULL,
  template_id TEXT NOT NULL,
  job_id TEXT NOT NULL,
  monetization_goal TEXT NOT NULL DEFAULT 'growth',
  interaction_origin TEXT NOT NULL DEFAULT 'native',
  platform TEXT NOT NULL DEFAULT 'tiktok',
  ratio TEXT NOT NULL DEFAULT '9:16',
  width INTEGER NOT NULL DEFAULT 1080,
  height INTEGER NOT NULL DEFAULT 1920,
  duration_sec REAL NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  spec_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued',
  percent INTEGER NOT NULL DEFAULT 0,
  message TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  video_asset_id TEXT NOT NULL DEFAULT '',
  video_source_id TEXT NOT NULL DEFAULT '',
  import_source TEXT NOT NULL DEFAULT 'psych-studio-growth',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS psychology_studio_renders_owner_idx
  ON psychology_studio_renders (owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS psychology_studio_renders_job_idx
  ON psychology_studio_renders (job_id);
