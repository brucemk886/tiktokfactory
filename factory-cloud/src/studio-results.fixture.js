import { applyOfficialArchivePush } from './official-archive-store.js';
import { refreshReportFacts } from './psychology-report-facts.js';

const HOUR = 3600000;

/** Publishes films from an account without a group and pushes their numbers the way the hub does. */
export async function publishFilms({ env, db, sqlite }, films) {
  const videos = [], now = Date.now();
  sqlite.prepare("INSERT INTO psychology_publish_batches(id,created_by,config_json,created_at) VALUES('batch','admin','{\"mediaType\":\"video\"}',?)").run(now);
  films.forEach((film, i) => {
    const at = now - (film.hours ?? 72) * HOUR, source = `vh-${String(i).padStart(32, '0')}`, video = String(7000 + i);
    sqlite.prepare("INSERT INTO psychology_studio_scripts(id,owner_id,title,narration,created_at,updated_at) VALUES(?,?,?,?,?,?)").run('sc-' + i, 'admin', 'Film ' + i, film.text, at, at);
    sqlite.prepare("INSERT INTO psychology_studio_renders(id,owner_id,topic_id,template_id,job_id,script_id,title,spec_json,status,video_source_id,created_at,updated_at) VALUES(?,?,'',?,?,?,?,?,'done',?,?,?)")
      .run('psf-' + i, film.owner || 'admin', film.template, 'job-' + i, 'sc-' + i, 'Film ' + i, JSON.stringify({ version: '1.1', ...film.spec }), source, at, at);
    sqlite.prepare("INSERT INTO psychology_publish_items(id,batch_id,source_id,job_id,connection_id,schedule_at) VALUES(?,'batch',?,?,'solo',?)").run('item-' + i, source + ':v1', 'pub-' + i, Math.floor(at / 1000));
    if (film.waiting) return;
    sqlite.prepare('INSERT INTO factory_publish_records(id,value_json,created_at) VALUES(?,?,?)').run('psychology:item-' + i, JSON.stringify({ id: 'psychology:item-' + i, autoTaskId: 'item-' + i, autoBatchId: 'batch', connectionId: 'solo', status: 'published', publishStatus: 'published', videoId: video, publishedAt: at }), at);
    if (film.views !== undefined) videos.push({ id: video, createTime: Math.floor(at / 1000), views: film.views, likes: 1, comments: 0, shares: film.shares, fullWatchRate: film.done, averageTimeWatched: 9, shareUrl: 'https://www.tiktok.com/@solo/video/' + video,
      ...(film.hold ? { retention: [{ second: 0, percentage: 1 }, { second: 3, percentage: film.hold }, { second: 9, percentage: 0.1 }] } : {}) });
  });
  env.ARCHIVE = { async put() {}, async get() { return null; }, async head() { return null; } };
  await refreshReportFacts(db);
  await applyOfficialArchivePush(env, db, { accounts: [{ schema: 'tiktok:solo', connectionId: 'solo', username: 'solo', label: '@solo', syncedAt: now, videos }, { schema: 'tiktok:stranger', connectionId: 'stranger', label: '@stranger', syncedAt: now, videos: [] }] });
}
export const strong = { template: 'dating-you', text: 'If he pulls away, read this. More.', views: 5000, shares: 100, done: 0.4, hold: 0.7, spec: { opening: 'If he pulls away, read this.', look: 'x1' } };
export const weak = { template: 'stickman-story', text: 'He stopped calling. More.', views: 300, shares: 1, done: 0.1, hold: 0.3 };
export const FILMS = [...Array(5).fill(strong), ...Array(5).fill(weak), { ...strong, hours: 5, views: 90000 }, { ...weak, views: undefined }, { ...weak, waiting: true }, { ...strong, owner: 'someone' }];
