CREATE TABLE yt_states (state TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE yt_channels (owner TEXT NOT NULL, channel TEXT NOT NULL, title TEXT NOT NULL, cipher TEXT NOT NULL, iv TEXT NOT NULL, PRIMARY KEY(owner,channel));
CREATE TABLE yt_uploads (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, channel TEXT NOT NULL, asset TEXT NOT NULL,
 title TEXT NOT NULL, description TEXT NOT NULL, privacy TEXT NOT NULL, publish_at INTEGER NOT NULL,
 kids INTEGER NOT NULL, synthetic INTEGER NOT NULL, created INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'queued', note TEXT NOT NULL DEFAULT '', video TEXT, updated INTEGER NOT NULL,
 session_iv TEXT, session_cipher TEXT, attempts INTEGER NOT NULL DEFAULT 0,
 UNIQUE(owner,channel,asset)
);
CREATE INDEX yt_queue ON yt_uploads(state,updated);
UPDATE factory_users SET sidebar_modules_json=json_insert(sidebar_modules_json,'$[#]','youtube') WHERE role='admin' AND EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='psychology-video-hits') AND NOT EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='youtube');
