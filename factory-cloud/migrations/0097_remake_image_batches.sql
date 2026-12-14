CREATE TABLE IF NOT EXISTS remake_image_batches (
  hash TEXT PRIMARY KEY, task TEXT NOT NULL, file TEXT NOT NULL,
  key_hash TEXT NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL,
  updated INTEGER NOT NULL, submitted INTEGER, group_id TEXT, remote TEXT, position INTEGER
);
CREATE INDEX IF NOT EXISTS remake_batch_queue ON remake_image_batches(state, key_hash, created);
CREATE INDEX IF NOT EXISTS remake_batch_group ON remake_image_batches(group_id);
