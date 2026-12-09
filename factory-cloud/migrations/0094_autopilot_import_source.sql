-- Optional per-plan Video Hits importSource filter so multi-niche / multi-IP autopilot plans stay isolated.
ALTER TABLE psychology_autopilots ADD COLUMN content_import_source TEXT NOT NULL DEFAULT '';
