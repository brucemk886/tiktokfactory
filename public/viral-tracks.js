const $ = selector => document.querySelector(selector);
const endpoint = '/api/psychology-benchmarks/viral';
const labels = {recent:'近 7 天百万', boundary:'时间边界', history:'历史百万', extra:'表外备选', unknown:'待核实'};
const fmt = new Intl.NumberFormat('en-US', {notation:'compact',maximumFractionDigits:1});
const number = n => n == null ? '—' : fmt.format(n);
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
let accounts = [], active = '';
function link(text, path) {
  const a = el('a', text);
  a.href = 'https://www.tiktok.com/@' + path;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
const low = a => a.followers > 0 && a.followers <= 50000 && a.views >= 1000000;
const ratio = a => a.followers > 0 ? a.views/a.followers : 0;
const signed = n => (n > 0 ? '+' : '') + n.toLocaleString('en-US');
function trend(rows) {
  const panel = $('#trend');
  const series = rows.map(a => new Map([...(a.history || []),a].map(r=>[r.asOf,r])));
  const dates = [...new Set(series.flatMap(s=>[...s.keys()]))].sort().slice(-8);
  panel.replaceChildren(el('h2','赛道增长趋势 · '+(active ? rows[0].track : '全部赛道')),
    el('small','相邻调研日只比较两次都在主表的账号。低粉高播为粉丝 ≤ 5 万、代表作播放 ≥ 100 万。'));
  const watched = new Map(rows.filter(a=>a.monitor?.samples.length).map(a=>[a.handle,a.monitor.samples]));
  const days = [...new Set([...watched.values()].flatMap(samples=>samples.map(s=>s.day)))].sort();
  if (days.length >= 2) {
    const [before,after] = days.slice(-2);
    const matched = [...watched.values()].map(samples=>[before,after].map(day=>samples.find(s=>s.day===day)?.views))
      .filter(pair=>pair.every(n=>n!=null));
    if (matched.length) {
      const change = matched.reduce((sum,[a,b])=>sum+b-a,0);
      panel.append(el('p','定时监控 · '+before+' → '+after+' · '+matched.length+' 个连续监测账号的近 7 天最高播放合计变化 '+signed(change)));
    }
  }
  if (dates.length < 2) {
    panel.append(el('p',dates.length ? dates[0]+' 已建立基线，下一次导入不同日期的同一批账号后显示增长。' : '等待首次调研'));
    return;
  }
  const strip = el('div',null,'deltas');
  for (let i=dates.length-1;i>0;i--) {
    const pairs = series.map(s=>[s.get(dates[i-1]),s.get(dates[i])])
      .filter(pair=>pair.every(a=>a && a.status!=='extra'));
    const fans = pairs.filter(pair=>pair.every(a=>a.followers!=null));
    const hits = pairs.filter(pair=>pair.every(a=>['recent','history'].includes(a.status)));
    const diff = (list,fn) => signed(list.reduce((n,[a,b])=>n+fn(b)-fn(a),0));
    const box = el('div');
    box.append(el('small',dates[i-1]+' → '+dates[i]),
      el('strong',fans.length ? '粉丝 '+diff(fans,a=>a.followers)+'（'+fans.length+' 号）' : '暂无可比粉丝数据'),
      el('small',hits.length ? '近 7 天百万账号 '+diff(hits,a=>Number(a.status==='recent'))+'（可比 '+hits.length+' 号）' : '暂无可比达标数据'));
    strip.append(box);
  }
  panel.append(strip);
}

function monitor(a) {
  const m = a.monitor;
  if (!m) {
    if ($('#upload').hidden) return '未监控';
    const btn = el('button','加入监控');
    btn.title = '加入对标定时扫描，仅监控，不自动复刻';
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        await api({method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({track:a.track,handle:a.handle})},'/watch');
        await load();
      } catch (err) { $('#summary').textContent = err.message; }
      finally { btn.disabled=false; }
    };
    return btn;
  }
  const box = el('div');
  const manage = el('a',m.enabled ? (m.watchOnly ? '已加入监控' : '已有对标') : '对标已暂停');
  manage.href = '/psychology-benchmarks';
  box.append(manage);
  if (m.samples.length) {
    const detail = el('details');
    const last = m.samples.at(-1);
    detail.append(el('summary','近 7 天最高 '+number(last.views)));
    for (const s of [...m.samples].reverse()) {
      const line = el('small',s.day+' · ');
      line.append(s.videoId ? link(number(s.views)+' ↗',a.handle+'/video/'+s.videoId) : '未采到近期作品');
      detail.append(line);
    }
    box.append(detail);
  } else if (m.enabled) box.append(el('small',m.synced ? '上次扫描 '+new Date(m.synced).toLocaleDateString() : '等待首次扫描'));
  return box;
}
function render() {
  const cards = $('#cards');
  cards.replaceChildren();
  const groups = new Map();
  for (const a of accounts) {
    const key = a.track.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(a);
  }
  for (const [key, rows] of [['', accounts], ...groups]) {
    const btn = el('button');
    btn.setAttribute('aria-pressed', String(key === active));
    const recent = rows.filter(a => a.status === 'recent').length;
    const total = rows.filter(a => a.status !== 'extra').length;
    const bar = el('progress');
    bar.max = total || 1;
    bar.value = recent;
    btn.append(el('strong',key ? rows[0].track : '全部赛道 · ' + groups.size),
      el('b', recent + ' / ' + total), el('small','近 7 天百万 / 主表账号'), bar,
      el('small','低粉高播 '+rows.filter(low).length+' · 已启用对标 '+rows.filter(a=>a.monitor?.enabled).length));
    btn.onclick = () => { active = key; render(); };
    cards.append(btn);
  }
  trend(groups.get(active) || accounts);
  const query = $('#search').value.trim().toLowerCase().replace(/^@/,'');
  const status = $('#filter').value;
  const rows = accounts.filter(a => (!active || a.track.toLowerCase() === active)
    && (!$('#low').checked || low(a))
    && (!status || a.status === status)
    && [a.handle,a.style,a.track,a.display].some(s => s.toLowerCase().includes(query)));
  const rank = a => Object.keys(labels).indexOf(a.status);
  const desc = (a,b) => (b.views ?? -1) - (a.views ?? -1);
  rows.sort(({views:desc, ratio:(a,b)=>ratio(b)-ratio(a), followers:(a,b)=>(b.followers ?? -1)-(a.followers ?? -1),
    small:(a,b)=>(a.followers ?? Infinity)-(b.followers ?? Infinity),
    status:(a,b)=>rank(a)-rank(b)||desc(a,b)})[$('#sort').value]);
  $('#heading').textContent = '账号明细 · ' + rows.length;
  $('#summary').textContent = rows.length ? Object.entries(labels).map(([key,label]) =>
    label + ' ' + rows.filter(a=>a.status===key).length).join('　·　') : '暂无匹配账号';
  const body = $('tbody');
  body.replaceChildren();
  for (const a of rows) {
    const tr = el('tr');
    const cell = (...nodes) => { const td = el('td'); td.append(...nodes); tr.append(td); };
    cell(link('@'+a.handle,a.handle),el('small',[a.display,a.track].filter(Boolean).join(' · ')));
    cell(number(a.followers),el('small',a.followers && a.views ? ratio(a).toFixed(1)+'× 播粉比' : ''),
      low(a) ? el('span','低粉高播','recent') : '');
    cell(a.style || '—');
    cell(el('span',labels[a.status],a.status), ' ', a.videoId ? link(number(a.views)+' ↗',a.handle+'/video/'+a.videoId) : number(a.views), el('small',a.evidence));
    cell(a.frequency || '—');
    cell(a.asOf);
    cell(monitor(a));
    body.append(tr);
  }
}
async function api(options, suffix = '') {
  const res = await fetch(endpoint+suffix,options);
  const data = await res.json();
  if (!res.ok) throw Error(data.error || '请求失败');
  return data;
}
async function load() {
  try {
    const data = await api();
    accounts = data.accounts;
    $('#upload').hidden = !data.canImport;
    accountScope = 'TikTok 调研快照 · 共 ' + accounts.length + ' 条记录 · 近 7 天以各行调研日为准，边界及表外备选不计达标 · 新增监控只扫描，不复刻 · 定时扫描'+(data.scanEnabled?'已开启':'已关闭');
    if (!videoMode) $('#scope').textContent=accountScope;
    render();
  } catch (err) { $('#scope').textContent = '读取失败 · ' + err.message; }
}
for (const selector of ['#search','#filter','#sort','#low']) $(selector).oninput = render;
let accountScope = '';
const sample = {asOf:'2026-12-29',tracks:[{name:'Learning',accounts:[{handle:'example',display:'Example',followers:18600,style:'2D 动画',views:1100000,videoId:'1234567890123456789',frequency:'日更',status:'recent',evidence:'2 天前 1.1M'}]}]};
const prompt = '将我的 TikTok 调研整理成纯 JSON，每批最多 50 个赛道、200 条账号。按赛道和账号去重。asOf 用实际调研日期，followers 和代表作 views 用整数，videoId 为原链接中的数字字符串。缺失字段省略，不猜测。status 用 recent（明确近7天百万）、boundary（1周前等边界）、history（历史百万）、extra（表外备选）、unknown（待核实）。保留原始播放和时间说明。示例结构：'+JSON.stringify(sample);
const videoSample = {asOf:'2026-12-29',videos:[{track:'Learning',handle:'example',videoId:'1234567890123456789',title:'示例标题',publishedOn:'2026-12-25',views:1500000,likes:53200,comments:910,shares:2000,saves:700}]};
const videoAction = 'benchmarks.viral.videos.import';
const videoPrompt = '每日用已配置的工厂密钥 POST https://factory.tiktokaitool.com/api/v1/factory。先发 {"module":"psychology","action":"benchmarks.viral.videos.list","params":{}}，nextCursor 非空时按 params.query.cursor 继续翻页。逐条访问 videos 的 url，核实最新累计数据，可添加新发现的爆款。不要使用 TikHub。每批最多 200 条，用新 UUID 作为 requestId，重试保持请求不变。asOf 用采集日，保留原赛道名、账号与字符串视频 ID，views 必填整数，无法核实播放量就跳过，可选指标缺失时省略。回传结构如下，替换示例数据。若不能执行 HTTP，仅输出 params.body 的 JSON。';
let videos = [], selectedTrack = '', videoMode = false, sequence = 0;
const countText = n => n == null ? '—' : n.toLocaleString('en-US');
async function showHistory(v) {
  const box = $('#historyRows');
  box.replaceChildren(el('p','读取中…'));
  $('#videoHistory').showModal();
  try {
    const {video} = await api(undefined,'/videos?videoId='+v.videoId);
    if (box.dataset.id !== v.videoId) return;
    box.replaceChildren(el('p','@'+v.handle+' · '+(v.title || v.videoId)));
    if (video.sourceNote) box.append(el('p','原账号调研说明（不计入增量） · '+video.sourceNote));
    if (!video.history.length) return box.append(el('p','等待首次采集'));
    const table = el('table');
    const head = el('tr');
    for (const name of ['采集日','播放','增量','点赞','评论','分享','收藏']) head.append(el('th',name));
    table.append(head);
    video.history.forEach((s,i,list)=>{
      const tr = el('tr');
      tr.append(el('td',s.asOf),el('td',countText(s.views)),el('td',list[i+1] ? signed(s.views-list[i+1].views) : '—'));
      for (const k of ['likes','comments','shares','saves']) tr.append(el('td',countText(s[k])));
      table.append(tr);
    });
    box.append(table);
  } catch (e) { box.textContent = e.message; }
}

function renderVideos() {
  const groups = new Map([['',videos]]);
  for (const v of videos) {
    const key = v.track.toLowerCase();
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(v);
  }
  if (!groups.has(selectedTrack)) selectedTrack = '';
  const cards = $('#videoCards');
  cards.replaceChildren();
  for (const [key,items] of groups) {
    const btn = el('button');
    btn.setAttribute('aria-pressed',String(key===selectedTrack));
    btn.append(el('strong',key ? items[0].track : '全部赛道'),el('b',items.length+' 条'),
      el('small','百万播放 '+items.filter(v=>v.latest?.views>=1000000).length+' · 待采集 '+items.filter(v=>!v.latest).length));
    btn.onclick = () => { selectedTrack=key; renderVideos(); };
    cards.append(btn);
  }
  const q = $('#videoSearch').value.trim().toLowerCase().replace(/^@/,'');
  const items = groups.get(selectedTrack).filter(v=>[v.handle,v.title,v.videoId].some(s=>s?.toLowerCase().includes(q)));
  const mode = $('#videoSort').value;
  const views = v => v.latest?.views ?? -1;
  items.sort((a,b)=>{
    if (mode==='pending') return Number(Boolean(a.latest))-Number(Boolean(b.latest));
    if (mode==='date') return (b.latest?.asOf || '').localeCompare(a.latest?.asOf || '');
    if (mode==='growth') return ((b.growth ?? -Infinity)-(a.growth ?? -Infinity)) || views(b)-views(a);
    return views(b)-views(a);
  });
  $('#videoCount').textContent='视频监控 · '+items.length;
  $('#videoSummary').textContent=items.length ? '增量按相邻两次采集计算，点击日期查看历史。未核实的指标显示为 —。' : '暂无匹配视频，可导入 Gemini 采集结果。';
  const body = $('#videoRows');
  body.replaceChildren();
  for (const v of items) {
    const tr = el('tr'), s = v.latest;
    const cell = (...nodes) => { const td=el('td'); td.append(...nodes); tr.append(td); };
    cell(link((v.title || v.videoId)+' ↗',v.handle+'/video/'+v.videoId),el('small','@'+v.handle));
    cell(v.track,el('small',v.publishedOn || '发布日期未知'));
    cell(countText(s?.views));
    cell(el('b',v.growth==null?'—':signed(v.growth),v.growth>0?'gain':''),el('small',v.previousDate || ''));
    cell(countText(s?.likes)+' / '+countText(s?.comments));
    cell(countText(s?.shares)+' / '+countText(s?.saves));
    const btn=el('button',s?.asOf || '待采集');
    btn.onclick=()=>{ $('#historyRows').dataset.id=v.videoId; showHistory(v); };
    cell(btn);
    body.append(tr);
  }
}
async function refresh() {
  const seq=++sequence;
  if (!videoMode) return load();
  $('#videoSummary').textContent='正在读取视频…';
  try {
    const all=[];
    let cursor='';
    do {
      const res=await api(undefined,'/videos'+(cursor?'?cursor='+encodeURIComponent(cursor):''));
      if (seq!==sequence) return;
      all.push(...res.videos);
      cursor=res.nextCursor;
    } while(cursor);
    videos=all;
    renderVideos();
  } catch (e) { $('#videoSummary').textContent='读取失败 · '+e.message; }
}
function switchView(isVideo) {
  videoMode=isVideo;
  $('#videoView').hidden=!isVideo;
  $('#accountView').hidden=isVideo;
  $('#videoTab').setAttribute('aria-pressed',String(isVideo));
  $('#accountTab').setAttribute('aria-pressed',String(!isVideo));
  $('#upload').textContent=isVideo?'导入视频数据':'导入调研';
  $('#scope').textContent=isVideo?'TikTok 视频监控 · 由 Gemini 或手动写入数据，不触发 TikHub、复刻或发布。':accountScope;
  history.replaceState(null,'',location.pathname+(isVideo?'?view=videos':''));
  if (isVideo) refresh();
  else sequence++;
}
$('#videoSort').oninput=$('#videoSearch').oninput=renderVideos;
$('#accountTab').onclick=()=>switchView(false);
$('#videoTab').onclick=()=>switchView(true);
$('#reload').onclick=refresh;
const originalIntro=$('#importer p').textContent;
$('#upload').onclick=()=>{
  $('#feedback').textContent='';
  $('#importer h2').textContent=videoMode?'导入爆款视频':'导入爆款赛道';
  $('#importer p').textContent=videoMode?'同一视频每天保留一条记录。同日重传合并数据，遗漏指标请省略。需提供赛道、账号、视频 ID 和播放量。':originalIntro;
  $('#payload').placeholder=videoMode?'{"asOf":"YYYY-MM-DD","videos":[…]}':'{"asOf":"YYYY-MM-DD","tracks":[…]}';
  $('#example').textContent=JSON.stringify({module:'psychology',action:videoMode?videoAction:'benchmarks.viral.import',requestId:crypto.randomUUID(),params:{body:videoMode?videoSample:sample}},null,2);
  $('#importer').showModal();
};
$('#copy').onclick=async()=>{
  const msg=videoMode?videoPrompt+$('#example').textContent:prompt;
  try { await navigator.clipboard.writeText(msg); $('#feedback').textContent='提示词已复制'; }
  catch { $('#feedback').textContent=msg; }
};
$('#save').onclick = async () => {
  $('#save').disabled = true;
  try {
    const value = JSON.parse($('#payload').value.trim().replace(/^\x60{3}(?:json)?|\x60{3}$/gi,''));
    const result = await api({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value.params?.body ?? value)},videoMode?'/videos':'');
    $('#feedback').textContent = '已写入 '+result.saved+' 条'+(videoMode?'':'，跳过旧数据 '+result.skippedOlder+' 条');
    $('#low').checked = false;
    $('#payload').value = $('#filter').value = $('#search').value = active = '';
    if (videoMode) selectedTrack=$('#videoSearch').value='';
    await refresh();
  } catch (err) { $('#feedback').textContent = err.message; }
  finally { $('#save').disabled = false; }
};
load();
if (new URLSearchParams(location.search).get('view')==='videos') switchView(true);
