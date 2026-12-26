-- Recognised words are read once more by an AI before a film uses them. '' waits, 'writing' is being read, 'done' and 'failed' are over.
ALTER TABLE psychology_studio_scripts ADD COLUMN proof_state TEXT NOT NULL DEFAULT '';
ALTER TABLE psychology_studio_scripts ADD COLUMN proof_at INTEGER NOT NULL DEFAULT 0;
-- What was corrected, for the owner: "U2 → you two；Sully → Sorry".
ALTER TABLE psychology_studio_scripts ADD COLUMN proof_note TEXT NOT NULL DEFAULT '';
-- A text that has a storyboard keeps its words, because the storyboard quotes them.
UPDATE psychology_studio_scripts SET proof_state='done' WHERE id IN (SELECT script_id FROM psychology_studio_boards);
