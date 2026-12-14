import {json,sha256Hex} from './http.js';
import {kvGet} from './kv.js';
import {generationSettings,model} from './image-settings.js';

const base='https://generativelanguage.googleapis.com/v1beta/';
const inputKey=hash=>'remake-batch-input/'+hash;
const query=(env,sql,...params)=>env.DB.prepare(sql).bind(...params);
const pending=state=>json({stage:'batch',state},202);

export async function batchStatus(env,hash) {
  const row=await query(env,'SELECT state FROM remake_image_batches WHERE hash=?',hash).first();
  if (!row) return null;
  if (['failed','unknown','done'].includes(row.state)) return json({error:'请核对批量任务和缓存，未重复提交'},409);
  return pending(row.state);
}

export async function enqueueBatch(env,{hash,task,file,key,request}) {
  const now=Date.now();
  await env.ARCHIVE.put(inputKey(hash),JSON.stringify(request));
  await query(env,`INSERT OR IGNORE INTO remake_image_batches(hash,task,file,key_hash,state,created,updated)
    VALUES(?,?,?,?,'queued',?,?)`,hash,task,file,await sha256Hex(key),now,now).run();
  return pending('queued');
}

async function call(env,key,path,body) {
  const response=await (env.fetch||fetch)(base+path,{
    method:body?'POST':'GET',redirect:'manual',signal:AbortSignal.timeout(45000),
    headers:{'x-goog-api-key':key,'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined
  });
  if (!response.ok) throw Error('Gemini Batch HTTP '+response.status);
  return response.json();
}

async function finish(env,row,state) {
  await query(env,'UPDATE remake_image_batches SET state=?,updated=? WHERE hash=?',state,Date.now(),row.hash).run();
  await env.ARCHIVE.delete(inputKey(row.hash)).catch(()=>{});
}

async function poll(env,key,group) {
  if(!/^batches\/[\w.-]+$/.test(group.remote)) return;
  const job=await call(env,key,group.remote);
  const state=job.metadata?.state ?? job.state;
  const rows=(await query(env,"SELECT * FROM remake_image_batches WHERE group_id=? AND state='running'",group.group_id).all()).results;
  if(!job.done && !job.error && !/SUCCEEDED|FAILED|CANCELLED|EXPIRED/.test(state||'')) {
    await query(env,"UPDATE remake_image_batches SET updated=? WHERE group_id=? AND state='running'",Date.now(),group.group_id).run();
    return;
  }
  const dest=job.response?.output ?? job.response ?? job.dest ?? job.output ?? job.metadata?.output ?? {};
  const inline=dest.inlinedResponses ?? dest.inlined_responses;
  const results=Array.isArray(inline)?inline:inline?.inlinedResponses ?? inline?.inlined_responses ?? [];
  if(!results.length && !job.error && !/FAILED|CANCELLED|EXPIRED/.test(state||'')) {
    await query(env,"UPDATE remake_image_batches SET state='unknown',updated=? WHERE group_id=? AND state='running'",Date.now(),group.group_id).run();
    return;
  }
  for(const row of rows) {
    const entry=results.find(r=>r.metadata?.key===row.hash) || results[row.position];
    const parts=entry?.response?.candidates?.[0]?.content?.parts || [];
    const image=parts.filter(p=>!p.thought).map(p=>p.inlineData||p.inline_data).find(d=>d?.data);
    const type=image?.mimeType || image?.mime_type;
    const signature={'image/png':'iVBORw0KGgo','image/jpeg':'/9j/'}[type];
    if((entry?.metadata?.key && entry.metadata.key!==row.hash) || !signature || !image?.data?.startsWith(signature)) {
      await finish(env,row,'failed');
      continue;
    }
    const raw=atob(image.data);
    const bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
    await env.ARCHIVE.put('remake-images/'+row.hash,bytes,{httpMetadata:{contentType:type}});
    await finish(env,row,'done');
  }
}

async function submit(env,key,rows) {
  // A single atomic claim prevents overlapping cron executions from billing twice.
  const group=crypto.randomUUID();
  const claimed=await query(env,`UPDATE remake_image_batches SET state='sending',group_id=?,updated=?
    WHERE hash IN (${rows.map(()=>'?').join(',')}) AND state='queued' RETURNING *`,
    group,Date.now(),...rows.map(r=>r.hash)).all();
  if(!claimed.results.length) return;
  const requests=[];
  for(const [index,row] of claimed.results.entries()) {
    const file=await env.ARCHIVE.get(inputKey(row.hash));
    requests.push({request:await file.json(),metadata:{key:row.hash}});
    await query(env,'UPDATE remake_image_batches SET position=? WHERE hash=?',index,row.hash).run();
  }
  const job=await call(env,key,'models/'+model+':batchGenerateContent',{
    batch:{display_name:'factory-'+group,input_config:{requests:{requests}}}
  });
  if(!/^batches\/[\w-]+$/.test(job.name)) throw Error('Missing Gemini batch ID');
  await query(env,"UPDATE remake_image_batches SET state='running',remote=?,updated=?,submitted=? WHERE group_id=?",job.name,Date.now(),Date.now(),group).run();
}

export async function tickImageBatches(env) {
  const now=Date.now();
  await query(env,"UPDATE remake_image_batches SET state='unknown' WHERE state='sending' AND updated<?",now-600000).run();
  await query(env,"UPDATE remake_image_batches SET state='unknown' WHERE state='running' AND submitted<?",now-7*86400000).run();
  const work=await env.DB.prepare("SELECT 1 FROM remake_image_batches WHERE state IN ('queued','running') LIMIT 1").first();
  if(!work) return;
  const policy=await generationSettings(env);
  if(!policy.key || !policy.symphony) return;
  const digest=await sha256Hex(policy.key);
  const groups=(await query(env,`SELECT group_id,remote FROM remake_image_batches WHERE state='running' AND key_hash=?
    GROUP BY group_id ORDER BY min(updated) LIMIT 8`,digest).all()).results;
  for (const group of groups) {
    try {await poll(env,policy.key,group);}
    catch {await query(env,"UPDATE remake_image_batches SET updated=? WHERE group_id=? AND state='running'",now,group.group_id).run();}
  }
  if(!policy.batch || (await kvGet(env.DB,'psychology-benchmarks-automation',null))?.autoRemakeEnabled!==true) return;
  const rows=(await query(env,"SELECT * FROM remake_image_batches WHERE state='queued' AND key_hash=? ORDER BY created LIMIT 50",digest).all()).results;
  if(!rows.length || (rows.length<50 && rows[0].created>now-1800000)) return;
  const tracks=await kvGet(env.DB,'psychology-content-tracks',[]);
  const eligible=[];
  for(const row of rows) {
    if(row.task.startsWith('rt-')) {
      const task=await query(env,'SELECT status,import_source FROM psychology_remake_tasks WHERE id=?',row.task).first();
      if(!['pending','claimed'].includes(task?.status) ||
        (Array.isArray(tracks)?tracks:tracks.tracks||[]).some(t=>t.id===task.import_source && t.enabled===false)) {
        await finish(env,row,'failed');
        continue;
      }
    }
    eligible.push(row);
  }
  // Bound inline base64 response memory and the size of reference-image inputs.
  while(eligible.length) {
    const chunk=eligible.splice(0,4);
    try { await submit(env,policy.key,chunk); }
    catch { console.warn('Gemini Batch submission unconfirmed. Automatic resubmission disabled.'); }
  }
}
