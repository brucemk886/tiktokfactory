UPDATE factory_users SET sidebar_modules_json=json_insert(sidebar_modules_json,'$[#]','ai-accounts') WHERE role='admin' AND EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='ai-video') AND NOT EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='ai-accounts');
UPDATE factory_users SET sidebar_modules_json=json_insert(sidebar_modules_json,'$[#]','ai-center') WHERE role='admin' AND EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='ai-video') AND NOT EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='ai-center');
UPDATE factory_users SET sidebar_modules_json=json_insert(sidebar_modules_json,'$[#]','ai-queue') WHERE role='admin' AND EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='ai-video') AND NOT EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='ai-queue');
UPDATE factory_users SET sidebar_modules_json=json_insert(sidebar_modules_json,'$[#]','ai-image') WHERE role='admin' AND EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='ai-video') AND NOT EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='ai-image');
UPDATE factory_users SET sidebar_modules_json=json_insert(sidebar_modules_json,'$[#]','ai-results') WHERE role='admin' AND EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='ai-video') AND NOT EXISTS(SELECT 1 FROM json_each(sidebar_modules_json) WHERE value='ai-results');
CREATE TABLE ai_studio_images(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES factory_users(id), batch TEXT NOT NULL, pos INTEGER NOT NULL,
 title TEXT NOT NULL, caption TEXT NOT NULL, prompt TEXT NOT NULL, ratio TEXT NOT NULL,
 reference TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'queued',note TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL,updated INTEGER NOT NULL,
 UNIQUE(owner,batch,pos)
);
CREATE INDEX ai_studio_images_queue ON ai_studio_images(state,updated);
