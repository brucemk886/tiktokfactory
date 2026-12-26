-- The sets of characters of a template live in the code. The owner can switch one off or on, rename it and change its colours and hair.
CREATE TABLE psychology_studio_looks (
 owner_id TEXT NOT NULL,
 template TEXT NOT NULL,
 look TEXT NOT NULL,
 -- '' follows the code, which knows sets in use (casts) and spare ones (parked).
 state TEXT NOT NULL DEFAULT '' CHECK (state IN ('', 'on', 'off')),
 name TEXT NOT NULL DEFAULT '',
 -- {person: {field: value}}, only what differs from the code.
 dress_json TEXT NOT NULL DEFAULT '{}',
 -- The dress before the last change, or '' when there was none.
 before_json TEXT NOT NULL DEFAULT '',
 updated_at INTEGER NOT NULL,
 PRIMARY KEY (owner_id, template, look)
);
