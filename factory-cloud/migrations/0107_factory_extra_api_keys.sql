CREATE TABLE IF NOT EXISTS factory_extra_api_keys (
 id TEXT PRIMARY KEY NOT NULL,
 name TEXT NOT NULL,
 owner_id TEXT NOT NULL REFERENCES factory_users(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE,
 token_prefix TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
