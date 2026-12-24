import { kvGet } from "./kv.js";
import { factoryArchiveKeys } from "../../scripts/factory-archive-scope.js";

export async function loadFactoryArchiveScope(db) {
  const store = await kvGet(db, "official-account-groups", {});
  const { results } = await db.prepare("SELECT account_key, group_id FROM official_account_assignments").all();
  const assignments = Object.fromEntries((results || []).map(row => [row.account_key, row.group_id]));
  // Canonical assignments are authoritative; never revive removed legacy grants.
  return factoryArchiveKeys({ ...store, assignments });
}

/** Accounts whose numbers are stored: the grouped ones, and any account that published a film of the template library. Reports still show grouped accounts only. */
export async function loadArchiveSyncScope(db) {
  const { results } = await db.prepare("SELECT DISTINCT f.account_key FROM psychology_studio_renders r JOIN ops_task_facts f ON f.source=r.video_source_id||':v1' WHERE r.script_id<>'' AND r.video_source_id<>''").all();
  return [...new Set([...await loadFactoryArchiveScope(db), ...(results || []).map(row => row.account_key).filter(Boolean)])];
}
