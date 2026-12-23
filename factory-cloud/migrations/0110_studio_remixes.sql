-- New texts written from an existing one keep a link to it.
ALTER TABLE psychology_studio_scripts ADD COLUMN remix_of TEXT NOT NULL DEFAULT '';
CREATE INDEX studio_scripts_remix ON psychology_studio_scripts(remix_of);

-- Requests for new texts. The factory pays no model for them: they are written on the user's PC (job_id) or by an AI that claims them through the API.
CREATE TABLE psychology_studio_remixes (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 script_id TEXT NOT NULL,
 depth TEXT NOT NULL CHECK (depth IN ('same','angle','topic')),
 amount INTEGER NOT NULL,
 note TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','writing','done','failed')),
 writer TEXT NOT NULL DEFAULT '',
 message TEXT NOT NULL DEFAULT '',
 job_id TEXT NOT NULL DEFAULT '',
 claimed_at INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX studio_remixes_queue ON psychology_studio_remixes(owner_id, status, created_at);
CREATE INDEX studio_remixes_script ON psychology_studio_remixes(script_id, created_at DESC);
CREATE INDEX studio_remixes_job ON psychology_studio_remixes(job_id);
