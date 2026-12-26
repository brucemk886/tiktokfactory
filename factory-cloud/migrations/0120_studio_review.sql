ALTER TABLE psychology_studio_renders ADD COLUMN review TEXT NOT NULL DEFAULT 'pending';
CREATE TABLE psychology_studio_presets (
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  settings TEXT NOT NULL,
  PRIMARY KEY(owner_id,name)
);
