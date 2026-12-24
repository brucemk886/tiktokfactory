-- A film that waits for its storyboard. Any AI claims the task through the API; its storyboard queues the film in `ratios_json`.
CREATE TABLE psychology_studio_board_tasks (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 script_id TEXT NOT NULL,
 template TEXT NOT NULL,
 ratios_json TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','writing','done','failed')),
 writer TEXT NOT NULL DEFAULT '',
 message TEXT NOT NULL DEFAULT '',
 claimed_at INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX studio_board_tasks_queue ON psychology_studio_board_tasks(owner_id, status, created_at);
CREATE INDEX studio_board_tasks_script ON psychology_studio_board_tasks(script_id, created_at DESC);
CREATE UNIQUE INDEX studio_board_tasks_open ON psychology_studio_board_tasks(script_id, template) WHERE status IN ('waiting','writing');
