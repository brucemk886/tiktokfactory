-- Benchmark accounts and remake task queue for benchmark-driven replication workflow.
CREATE TABLE IF NOT EXISTS psychology_benchmark_accounts (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'tiktok',
  handle TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  profile_url TEXT NOT NULL DEFAULT '',
  import_source TEXT NOT NULL,
  style_preset TEXT NOT NULL DEFAULT 'warm-chibi-1',
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  min_views INTEGER NOT NULL DEFAULT 50000,
  min_duration_sec INTEGER NOT NULL DEFAULT 0,
  max_daily_items INTEGER NOT NULL DEFAULT 5,
  auto_enable_ready INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  last_synced_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(owner_id, platform, handle, import_source)
);

CREATE INDEX IF NOT EXISTS psychology_benchmark_accounts_owner_idx
  ON psychology_benchmark_accounts (owner_id, enabled, updated_at DESC);

CREATE INDEX IF NOT EXISTS psychology_benchmark_accounts_source_idx
  ON psychology_benchmark_accounts (import_source, enabled);

CREATE TABLE IF NOT EXISTS psychology_remake_tasks (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  benchmark_account_id TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT 'tiktok',
  external_id TEXT NOT NULL,
  video_url TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  play_count INTEGER NOT NULL DEFAULT 0,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  import_source TEXT NOT NULL,
  style_preset TEXT NOT NULL DEFAULT 'warm-chibi-1',
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  auto_enable_ready INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  claimed_by TEXT NOT NULL DEFAULT '',
  claimed_at INTEGER NOT NULL DEFAULT 0,
  video_hit_source_id TEXT NOT NULL DEFAULT '',
  video_hit_version INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(owner_id, import_source, external_id)
);

CREATE INDEX IF NOT EXISTS psychology_remake_tasks_queue_idx
  ON psychology_remake_tasks (owner_id, status, import_source, created_at ASC);

CREATE INDEX IF NOT EXISTS psychology_remake_tasks_account_idx
  ON psychology_remake_tasks (benchmark_account_id, status);
