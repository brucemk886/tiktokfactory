-- How a waiting film is spoken: {"audio":"tts","voice":"…"} when it does not use the text's own setting.
ALTER TABLE psychology_studio_board_tasks ADD COLUMN sound_json TEXT NOT NULL DEFAULT '{}';
-- The film to make as soon as the new text is written: {"template","ratios","look","voice"}. Empty: only the text was asked for.
ALTER TABLE psychology_studio_remixes ADD COLUMN film_json TEXT NOT NULL DEFAULT '';
