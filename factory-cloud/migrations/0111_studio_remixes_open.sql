-- Remixes are no longer written by one program on the PC: any AI may claim them. `job_id` is not used any more.
UPDATE factory_jobs SET status = 'cancelled', message = '二创改为由 AI 从接口领取'
 WHERE status = 'queued' AND type = 'psychology-studio-render' AND json_extract(payload_json, '$.spec.kind') = 'remix';
UPDATE psychology_studio_remixes SET job_id = '' WHERE job_id <> '';
