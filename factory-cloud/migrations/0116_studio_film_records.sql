-- The film records show every film with the steps that led to it: remix → storyboard → film.
ALTER TABLE psychology_studio_board_tasks ADD COLUMN remix_id TEXT NOT NULL DEFAULT '';
ALTER TABLE psychology_studio_renders ADD COLUMN task_id TEXT NOT NULL DEFAULT '';
-- Films were queued in the moment their storyboard was handed in.
UPDATE psychology_studio_renders SET task_id=COALESCE((SELECT b.id FROM psychology_studio_board_tasks b WHERE b.script_id=psychology_studio_renders.script_id AND b.template=psychology_studio_renders.template_id
  AND b.status='done' AND psychology_studio_renders.created_at BETWEEN b.updated_at AND b.updated_at+30000 ORDER BY b.updated_at DESC LIMIT 1),'') WHERE script_id<>'';
