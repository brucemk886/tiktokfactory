-- Decoupled Psychology Studio: unified topic bank + customizable previewable video templates (TikTok & YouTube).
CREATE TABLE IF NOT EXISTS psychology_studio_topics (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL,
  hook_en TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'love',
  gameplay TEXT NOT NULL DEFAULT 'elimination',
  platforms_json TEXT NOT NULL DEFAULT '["tiktok","youtube_shorts","youtube_long"]',
  conflict_note TEXT NOT NULL DEFAULT '',
  options_json TEXT NOT NULL DEFAULT '[]',
  cta_en TEXT NOT NULL DEFAULT 'Comment what you kept last 👇',
  source TEXT NOT NULL DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'ready',
  used_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS psychology_studio_topics_owner_idx
  ON psychology_studio_topics (owner_id, deleted_at, updated_at DESC);

CREATE INDEX IF NOT EXISTS psychology_studio_topics_filter_idx
  ON psychology_studio_topics (owner_id, deleted_at, category, gameplay);

CREATE TABLE IF NOT EXISTS psychology_studio_templates (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT 'tiktok',
  ratio TEXT NOT NULL DEFAULT '9:16',
  layout TEXT NOT NULL DEFAULT 'grid_elimination',
  theme TEXT NOT NULL DEFAULT 'warm_linen',
  config_json TEXT NOT NULL DEFAULT '{}',
  is_builtin INTEGER NOT NULL DEFAULT 0,
  builtin_key TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS psychology_studio_templates_owner_idx
  ON psychology_studio_templates (owner_id, deleted_at, is_builtin DESC, updated_at DESC);

UPDATE factory_users
SET sidebar_modules_json = json_insert(sidebar_modules_json, '$[#]', 'psychology-studio')
WHERE role = 'admin'
  AND NOT EXISTS (
    SELECT 1 FROM json_each(sidebar_modules_json) WHERE value = 'psychology-studio'
  );
