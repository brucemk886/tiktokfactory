-- The characters asked for, kept until the film's storyboard is written. Empty: the factory takes turns.
ALTER TABLE psychology_studio_board_tasks ADD COLUMN look TEXT NOT NULL DEFAULT '';
