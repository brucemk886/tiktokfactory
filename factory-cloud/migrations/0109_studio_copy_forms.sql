-- Short videos (TikTok) and long videos (YouTube) are separate parts of the copy library.
ALTER TABLE psychology_studio_scripts ADD COLUMN form TEXT NOT NULL DEFAULT 'short' CHECK (form IN ('short','long'));

-- The monitor only reports videos that reached its bar, so their texts no longer wait for a review.
UPDATE psychology_studio_scripts SET status = 'ready' WHERE status = 'draft' AND source_ref LIKE 'find:%';
