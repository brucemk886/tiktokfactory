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
    $('#scope').textContent = 'TikTok 调研快照 · 共 ' + accounts.length + ' 条记录 · 近 7 天以各行调研日为准，边界及表外备选不计达标 · 新增监控只扫描，不复刻 · 定时扫描'+(data.scanEnabled?'已开启':'已关闭');
    render();
  } catch (err) { $('#scope').textContent = '读取失败 · ' + err.message; }
}
for (const selector of ['#search','#filter','#sort','#low']) $(selector).oninput = render;
$('#reload').onclick = load;
const sample = {asOf:'2026-12-29',tracks:[{name:'Learning',accounts:[{handle:'example',display:'Example',followers:18600,style:'2D 动画',views:1100000,videoId:'1234567890123456789',frequency:'日更',status:'recent',evidence:'2 天前 1.1M'}]}]};
const prompt = '将我的 TikTok 调研整理成纯 JSON，每批最多 50 个赛道、200 条账号。按赛道和账号去重。asOf 用实际调研日期，followers 和代表作 views 用整数，videoId 为原链接中的数字字符串。缺失字段省略，不猜测。status 用 recent（明确近7天百万）、boundary（1周前等边界）、history（历史百万）、extra（表外备选）、unknown（待核实）。保留原始播放和时间说明。示例结构：'+JSON.stringify(sample);
$('#example').textContent = JSON.stringify({module:'psychology',action:'benchmarks.viral.import',requestId:crypto.randomUUID(),params:{body:sample}},null,2);
$('#upload').onclick = () => $('#importer').showModal();
$('#copy').onclick = async () => {
  try { await navigator.clipboard.writeText(prompt); $('#feedback').textContent = '提示词已复制'; }
  catch { $('#feedback').textContent = prompt; }
};
$('#save').onclick = async () => {
  $('#save').disabled = true;
  try {
    const value = JSON.parse($('#payload').value.trim().replace(/^\x60{3}(?:json)?|\x60{3}$/gi,''));
    const result = await api({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value.params?.body ?? value)});
    $('#feedback').textContent = '已写入 '+result.saved+' 条，跳过旧数据 '+result.skippedOlder+' 条';
    $('#low').checked = false;
    $('#payload').value = $('#filter').value = $('#search').value = active = '';
    await load();
  } catch (err) { $('#feedback').textContent = err.message; }
  finally { $('#save').disabled = false; }
};
load();
