ALTER TABLE yt_channels ADD COLUMN verified_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE yt_channels ADD COLUMN next_check INTEGER NOT NULL DEFAULT 0;
UPDATE yt_channels SET verified_at=unixepoch()*1000;
CREATE INDEX yt_check_due ON yt_channels(next_check);
CREATE TRIGGER yt_channel_cleanup AFTER DELETE ON yt_channels BEGIN
  DELETE FROM yt_uploads WHERE owner=OLD.owner AND channel=OLD.channel;
END;
CREATE TRIGGER yt_account_cleanup AFTER DELETE ON factory_users BEGIN
  DELETE FROM yt_states WHERE owner=OLD.id;
  DELETE FROM yt_channels WHERE owner=OLD.id;
  DELETE FROM yt_uploads WHERE owner=OLD.id;
END;
CREATE TRIGGER yt_check_owner BEFORE INSERT ON yt_channels
WHEN NOT EXISTS(SELECT 1 FROM factory_users WHERE id=NEW.owner)
BEGIN
  SELECT RAISE(ABORT,'YouTube account removed');
END;
CREATE TRIGGER yt_check_channel BEFORE INSERT ON yt_uploads
WHEN NOT EXISTS(SELECT 1 FROM yt_channels WHERE owner=NEW.owner AND channel=NEW.channel)
BEGIN
  SELECT RAISE(ABORT,'YouTube channel disconnected');
END;
