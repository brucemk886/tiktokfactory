-- Drafts own their script and image selections. Neither editing nor rendering a draft edits the master topic.
ALTER TABLE psychology_studio_topics ADD COLUMN reference_url TEXT NOT NULL DEFAULT '';
CREATE TABLE psychology_studio_versions (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 topic_id TEXT NOT NULL,
 platform TEXT NOT NULL,
 ordinal INTEGER NOT NULL,
 template_id TEXT NOT NULL,
 draft_json TEXT NOT NULL,
 render_id TEXT NOT NULL DEFAULT '',
 plan_id TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 1,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 deleted_at INTEGER NOT NULL DEFAULT 0,
 UNIQUE(owner_id,topic_id,platform,ordinal)
);
CREATE INDEX studio_versions_queue ON psychology_studio_versions(owner_id,deleted_at,created_at DESC);
CREATE TABLE psychology_studio_plans (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL,
 config_json TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0,
 next_at INTEGER NOT NULL, last_at INTEGER NOT NULL DEFAULT 0, last_note TEXT NOT NULL DEFAULT '',
 updated_at INTEGER NOT NULL
);
CREATE INDEX studio_plans_due ON psychology_studio_plans(enabled,next_at);
CREATE INDEX studio_plans_owner ON psychology_studio_plans(owner_id);
-- Only retire untouched demo prompts. Keep originals and all render history intact.
UPDATE psychology_studio_topics SET deleted_at=unixepoch()*1000
WHERE source='seed' AND deleted_at=0 AND used_count=0 AND created_at=updated_at
AND (title IN ('你的真实个人气场属于哪种风格？（YT 105万播母题）','别人暗中嫉妒你的真正特质是什么？','别人是喜欢你、讨厌你，还是暗中羡慕你？（YT 110万播母题）','最让人悄悄上头的 4 种高阶吸引力（深度榜单）')
 OR (title='发消息已读 2 小时不回，你的第一反应暴露依恋型' AND EXISTS (
 SELECT 1 FROM psychology_studio_topics t WHERE t.owner_id=psychology_studio_topics.owner_id AND t.deleted_at=0 AND t.title='已读不回两小时，你第一秒的真实反应？')));
