-- The orphan collector looks up references by asset_id. The existing primary
-- key cannot serve that lookup and scans all frames for each candidate image.
CREATE INDEX IF NOT EXISTS psychology_video_hit_frames_asset
ON psychology_video_hit_frames(asset_id);
