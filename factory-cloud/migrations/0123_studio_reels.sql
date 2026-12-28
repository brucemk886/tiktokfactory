CREATE TABLE ig_states (state TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE ig_accounts (
 owner TEXT NOT NULL, account TEXT NOT NULL, username TEXT NOT NULL,
 cipher TEXT NOT NULL, iv TEXT NOT NULL, expires INTEGER NOT NULL,
 PRIMARY KEY(owner,account)
);
CREATE TABLE ig_reels (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, account TEXT NOT NULL, asset TEXT NOT NULL,
 film TEXT NOT NULL, caption TEXT NOT NULL, publish_at INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'queued', updated INTEGER NOT NULL,
 container TEXT, media TEXT, note TEXT DEFAULT '', ticket TEXT, expires INTEGER DEFAULT 0,
 UNIQUE(owner,account,asset)
);
CREATE INDEX ig_due ON ig_reels(state,publish_at);
CREATE UNIQUE INDEX ig_download ON ig_reels(ticket);
