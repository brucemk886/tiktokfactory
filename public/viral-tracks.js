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
      el('b', recent + ' / ' + total), el('small','近 7 天百万 / 主表账号'), bar);
    btn.onclick = () => { active = key; render(); };
    cards.append(btn);
  }
  const query = $('#search').value.trim().toLowerCase().replace(/^@/,'');
  const status = $('#filter').value;
  const rows = accounts.filter(a => (!active || a.track.toLowerCase() === active)
    && (!status || a.status === status)
    && [a.handle,a.style,a.track,a.display].some(s => s.toLowerCase().includes(query)));
  const rank = a => Object.keys(labels).indexOf(a.status);
  const desc = (a,b) => (b.views ?? -1) - (a.views ?? -1);
  rows.sort(({views:desc, followers:(a,b)=>(b.followers ?? -1)-(a.followers ?? -1),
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
    cell(number(a.followers));
    cell(a.style || '—');
    cell(el('span',labels[a.status],a.status), ' ', a.videoId ? link(number(a.views)+' ↗',a.handle+'/video/'+a.videoId) : number(a.views), el('small',a.evidence));
    cell(a.frequency || '—');
    cell(a.asOf);
    body.append(tr);
  }
}
async function api(options) {
  const res = await fetch(endpoint,options);
  const data = await res.json();
  if (!res.ok) throw Error(data.error || '请求失败');
  return data;
}
async function load() {
  try {
    const data = await api();
    accounts = data.accounts;
    $('#upload').hidden = !data.canImport;
    $('#scope').textContent = 'TikTok 调研快照 · 共 ' + accounts.length + ' 条记录 · 近 7 天以各行调研日为准，时间边界和表外备选不计入达标数';
    render();
  } catch (err) { $('#scope').textContent = '读取失败 · ' + err.message; }
}
for (const selector of ['#search','#filter','#sort']) $(selector).oninput = render;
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
    $('#payload').value = $('#filter').value = $('#search').value = active = '';
    await load();
  } catch (err) { $('#feedback').textContent = err.message; }
  finally { $('#save').disabled = false; }
};
load();
