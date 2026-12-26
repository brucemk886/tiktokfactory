// Cover pictures for the library pages, so that a list never has to load a video.
import { json, readJson } from './http.js';
import { check, q, sendMedia } from './studio-library.js';

const ROUTE = '/api/worker/studio-covers/', READ = '/api/psychology-studio/library/covers/';
const ID = '[a-zA-Z0-9_-]{1,80}', MAX = 300 * 1024, CLAIM = 15 * 60 * 1000, TRIES = 3;
const key = (id) => `studio-covers/${id}.jpg`;

export const coverUrl = (id, ready) => (id && ready ? READ + id : '');
/** SQL that says whether the cover of the video in `column` can be shown. */
export const hasCover = (column) => `EXISTS(SELECT 1 FROM psychology_studio_covers c WHERE c.id=${column} AND c.state='ready')`;

/** The next video without a cover: originals of texts and hits, and finished films. */
const NEXT = `SELECT v.id FROM (
  SELECT m.id,m.created_at FROM psychology_studio_media m WHERE m.content_type LIKE 'video/%' AND
    (EXISTS(SELECT 1 FROM psychology_studio_scripts s WHERE s.media_id=m.id AND s.owner_id=m.owner_id AND s.deleted_at=0) OR EXISTS(SELECT 1 FROM psychology_studio_finds f WHERE f.media_id=m.id AND f.owner_id=m.owner_id AND f.deleted_at=0))
  UNION SELECT a.id,a.created_at FROM psychology_studio_renders r JOIN psychology_video_assets a ON a.id=r.video_asset_id WHERE r.status='done' AND r.script_id<>'' AND a.status='ready' AND a.cleanup_state='active'
) v LEFT JOIN psychology_studio_covers c ON c.id=v.id WHERE c.id IS NULL OR (c.state='claimed' AND c.updated_at<? AND c.tries<${TRIES}) ORDER BY v.created_at DESC LIMIT 1`;

/** Routes of the program on the PC. The caller has checked the worker's token. Returns null for other paths. */
export async function handleWorkerCovers(request, env, url) {
  if (!url.pathname.startsWith(ROUTE)) return null;
  const db = env.DB, stamp = Date.now(), sub = url.pathname.slice(ROUTE.length);
  if (sub === 'claim' && request.method === 'POST') {
    const row = await q(db, NEXT, stamp - CLAIM).first();
    if (row) await q(db, "INSERT INTO psychology_studio_covers(id,state,updated_at) VALUES(?,'claimed',?) ON CONFLICT(id) DO UPDATE SET tries=tries+1,updated_at=excluded.updated_at", row.id, stamp).run();
    return json({ cover: row ? { id: row.id } : null });
  }
  const [, id, action = ''] = sub.match(new RegExp(`^(${ID})(?:/(video|failed))?$`)) || [];
  check(id, '接口不存在', 404);
  if (action === 'video' && request.method === 'GET') {
    return sendMedia(request, env, await q(db, `SELECT r2_key,content_type FROM psychology_studio_media WHERE id=?1
      UNION ALL SELECT r2_key,content_type FROM psychology_video_assets WHERE id=?1 AND status='ready' AND cleanup_state='active' LIMIT 1`, id).first());
  }
  const claimed = await q(db, "SELECT 1 FROM psychology_studio_covers WHERE id=? AND state='claimed'", id).first();
  check(claimed, '这张封面没有被领取', 409);
  if (action === 'failed' && request.method === 'POST') {
    await q(db, "UPDATE psychology_studio_covers SET state='failed',updated_at=? WHERE id=?", stamp, id).run();
    return json({ ok: true });
  }
  check(!action && request.method === 'PUT', '接口不存在', 404);
  const { image } = await readJson(request), bytes = Buffer.from(String(image || ''), 'base64');
  check(bytes.length > 100 && bytes.length <= MAX && bytes[0] === 0xff && bytes[1] === 0xd8, '封面须为 300KB 以内的 JPEG');
  await env.ARCHIVE.put(key(id), bytes, { httpMetadata: { contentType: 'image/jpeg' } });
  await q(db, "UPDATE psychology_studio_covers SET state='ready',updated_at=? WHERE id=?", stamp, id).run();
  return json({ ok: true });
}

/** A cover for the page of its owner. Returns null for other paths. */
export async function readCover(request, env, user, sub) {
  const id = sub.match(new RegExp(`^/covers/(${ID})$`))?.[1];
  if (!id) return null;
  const own = await q(env.DB, `SELECT 1 FROM psychology_studio_media WHERE id=?1 AND owner_id=?2
    UNION ALL SELECT 1 FROM psychology_studio_renders WHERE video_asset_id=?1 AND owner_id=?2 LIMIT 1`, id, user.id).first();
  return sendMedia(request, env, own && { r2_key: key(id), content_type: 'image/jpeg' });
}
