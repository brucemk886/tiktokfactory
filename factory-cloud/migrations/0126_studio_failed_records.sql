CREATE TABLE studio_removed_failures (
  owner_id TEXT NOT NULL,
  record_id TEXT NOT NULL,
  removed_at INTEGER NOT NULL,
  PRIMARY KEY(owner_id, record_id)
);
