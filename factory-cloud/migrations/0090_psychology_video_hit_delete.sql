-- Keep immutable version identities while removing explicitly discarded recreations.
ALTER TABLE psychology_video_hit_versions ADD COLUMN deleted_at INTEGER NOT NULL DEFAULT 0;
CREATE INDEX psychology_video_hit_versions_deleted ON psychology_video_hit_versions(source_id,deleted_at);
CREATE TRIGGER psychology_video_hit_deleted_guard BEFORE UPDATE ON psychology_video_hit_versions
WHEN OLD.deleted_at>0 AND (NEW.deleted_at<>OLD.deleted_at OR NEW.enabled<>0 OR NEW.cleaned_at=0 OR NEW.script<>'' OR NEW.caption<>'' OR NEW.video_asset_id<>'' OR NEW.publish_item_id<>'')
BEGIN SELECT RAISE(ABORT,'video_hit_deleted'); END;
