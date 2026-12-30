-- Retain all dated observations and timestamps. Stop on any key collision.
UPDATE factory_kv
SET key = 'benchmark-viral:历史与故事纪实:' || json_extract(value_json,'$.handle'),
    value_json = json_set(value_json,'$.track','历史与故事纪实')
WHERE key GLOB 'benchmark-viral:*' AND json_extract(value_json,'$.track')='深度科普 / 历史 / 故事纪实';

UPDATE factory_kv
SET value_json = json_set(value_json,'$.track','历史与故事纪实')
WHERE key GLOB 'benchmark-video:*' AND json_extract(value_json,'$.track')='深度科普 / 历史 / 故事纪实';
