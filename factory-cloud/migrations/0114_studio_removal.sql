-- A removed hit stays as a record, so the daily monitor does not bring it back.
ALTER TABLE psychology_studio_finds ADD COLUMN deleted_at INTEGER NOT NULL DEFAULT 0;

-- Templates live in the code. The owner can take one off the list and put it back.
CREATE TABLE psychology_studio_hidden_templates (
 owner_id TEXT NOT NULL,
 template TEXT NOT NULL,
 hidden_at INTEGER NOT NULL,
 PRIMARY KEY (owner_id, template)
);
