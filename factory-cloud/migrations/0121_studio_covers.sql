-- Small cover pictures of original videos (psychology_studio_media) and finished films (psychology_video_assets), by their ID.
-- The factory program on the PC cuts them; the pages show them instead of loading the videos.
CREATE TABLE psychology_studio_covers (
 id TEXT PRIMARY KEY,
 state TEXT NOT NULL CHECK (state IN ('claimed','ready','failed')),
 tries INTEGER NOT NULL DEFAULT 1,
 updated_at INTEGER NOT NULL
);
