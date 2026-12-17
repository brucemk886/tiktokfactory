CREATE TABLE ai_video_accounts(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES factory_users(id), model TEXT NOT NULL CHECK(model IN ('muse','seedance')),
 name TEXT NOT NULL, identity TEXT UNIQUE NOT NULL, iv TEXT, cipher TEXT, enabled INTEGER DEFAULT 1,
 blocked INTEGER DEFAULT 0, seen INTEGER DEFAULT 0, UNIQUE(owner,name)
);
CREATE TABLE ai_video_jobs(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES factory_users(id), batch TEXT NOT NULL, pos INTEGER NOT NULL,
 model TEXT NOT NULL, prompt TEXT NOT NULL,title TEXT NOT NULL,caption TEXT NOT NULL,duration INTEGER NOT NULL,
 ratio TEXT NOT NULL,refs TEXT NOT NULL, state TEXT DEFAULT 'queued',account TEXT REFERENCES ai_video_accounts(id),
 tried TEXT DEFAULT '',remote TEXT,stage TEXT, note TEXT DEFAULT '',created INTEGER NOT NULL,updated INTEGER NOT NULL,
 UNIQUE(owner,batch,pos)
);
CREATE INDEX ai_video_queue ON ai_video_jobs(owner,model,state,created,pos);
CREATE UNIQUE INDEX ai_video_busy ON ai_video_jobs(account) WHERE state IN ('submitting','processing','saving','review');
UPDATE factory_users SET sidebar_modules_json=json_insert(sidebar_modules_json,'$[#]','ai-video')
WHERE role='admin' AND EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='psychology-video-hits')
AND NOT EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='ai-video');
