-- Films in a style: an account keeps one style, and every version of a text gets its own words, voice and pictures.
CREATE TABLE psychology_studio_channels (
 owner_id TEXT NOT NULL,
 style TEXT NOT NULL,
 -- The account that posts in this style, as the owner calls it.
 account TEXT NOT NULL DEFAULT '',
 voice TEXT NOT NULL,
 speed REAL NOT NULL DEFAULT 1,
 updated_at INTEGER NOT NULL,
 PRIMARY KEY (owner_id, style)
);
-- The style a text was written for, or ''.
ALTER TABLE psychology_studio_scripts ADD COLUMN style TEXT NOT NULL DEFAULT '';
CREATE INDEX studio_scripts_style ON psychology_studio_scripts(owner_id, style, created_at DESC) WHERE style <> '';
ALTER TABLE psychology_studio_remixes ADD COLUMN style TEXT NOT NULL DEFAULT '';
-- Earlier texts of a version whose recording was too long: [{narration, seconds}].
ALTER TABLE psychology_studio_remixes ADD COLUMN spoken_json TEXT NOT NULL DEFAULT '[]';
-- One open request per text and style.
CREATE UNIQUE INDEX studio_remixes_style_open ON psychology_studio_remixes(script_id, style) WHERE style <> '' AND status IN ('waiting','writing');
