(() => {
  'use strict';
  // Only share public post URLs. No network calls to third-party pages or embeds.
  function publicPost(value) {
    let u;
    try { u = new URL(value); } catch { return ''; }
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return '';
    const host = u.hostname, path = u.pathname.replace(/\/$/, '');
    if (['youtu.be', 'youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(host)) {
      const id = host === 'youtu.be' ? path.slice(1) : path === '/watch'
        ? u.searchParams.get('v') : path.match(/^\/(?:shorts|live|embed)\/([^/]+)$/)?.[1];
      return /^[\w-]{11}$/.test(id || '') ? 'https://www.youtube.com/watch?v=' + id : '';
    }
    if (['www.tiktok.com', 'tiktok.com', 'm.tiktok.com'].includes(host)
      && /^\/(?:@[\w.]{1,64}\/(?:video|photo)\/\d{1,32}|t\/[\w-]{3,48})$/.test(path)) {
      return 'https://www.tiktok.com' + path;
    }
    if (['vm.tiktok.com', 'vt.tiktok.com'].includes(host) && /^\/[\w-]{3,48}$/.test(path)) {
      return u.origin + path + '/';
    }
    return '';
  }

  const count = (n) => n == null ? '–' : Number(n).toLocaleString('zh-CN');
  window.openStudioBenchmarks = function openStudioBenchmarks(onSelect) {
    if (document.querySelector('#psBenchmarks')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'psBenchmarks';
    dialog.className = 'ps-dialog ps-dialog-wide';
    dialog.setAttribute('aria-labelledby', 'psBenchTitle');
    dialog.innerHTML = [
      '<header class="ps-dialog-head"><h2 id="psBenchTitle">对标选题</h2>',
      '<button type="button" data-close aria-label="关闭">×</button></header>',
      '<div class="ps-dialog-body">',
      '<section class="psb-library">',
      '<form class="psb-tools">',
      '<input aria-label="搜索同行爆款" type="search" maxlength="200" placeholder="搜索标题、账号或链接">',
      '<select aria-label="内容类型" name="media"><option value="video">视频</option><option value="photo">图文</option></select>',
      '<select aria-label="排序" name="sort"><option value="plays">播放量最高</option><option value="collected">最近入库</option><option value="published">最近发布</option></select>',
      '<button type="submit">查找</button><button type="button" class="psb-manual">手动录入</button></form>',
      '<div class="psb-list" aria-live="polite"></div>',
      '<div class="psb-pages"><small></small><button type="button" data-step="-1">上一页</button>',
      '<button type="button" data-step="1">下一页</button></div></section>',
      '<form class="psb-edit" hidden>',
      '<label>原帖链接<input name="source" type="url" required maxlength="1000" placeholder="TikTok 或 YouTube 的 HTTPS 视频或图文链接"></label>',
      '<label>选题方向<textarea rows="4" maxlength="240" required placeholder="例如，提取“安全感和自由如何取舍”的冲突，换成异地恋情境，设计不同的原创选项。"></textarea></label>',
      '<small>仅记录来源链接。请写下你想借鉴的场景或矛盾，系统不会下载或解析原视频。</small>',
      '<div class="ps-dialog-foot"><button type="button" class="psb-back">返回列表</button>',
      '<button type="submit" class="psb-primary">带入 AI 出题</button></div></form></div>',
    ].join('');
    const $ = selector => dialog.querySelector(selector);
    const tools = $('.psb-tools'), list = $('.psb-list'), editor = $('.psb-edit');
    const source = $('[name="source"]'), summary = $('textarea');
    const previous = $('[data-step="-1"]'), next = $('[data-step="1"]');
    let currentPage = 1, pending;
    function edit(url = '', title = '') {
      $('.psb-library').hidden = true;
      editor.hidden = false;
      source.value = url;
      summary.value = title.slice(0, 240);
      source.setCustomValidity('');
      summary.setCustomValidity('');
      (url ? summary : source).focus();
    }
    source.oninput = () => source.setCustomValidity('');
    summary.oninput = () => summary.setCustomValidity('');
    editor.onsubmit = event => {
      event.preventDefault();
      const url = publicPost(source.value.trim()), direction = summary.value.trim();
      source.setCustomValidity(url ? '' : '请使用 TikTok 或 YouTube 的公开原帖链接。');
      summary.setCustomValidity(direction ? '' : '请填写选题方向。');
      if (!editor.reportValidity()) return;
      dialog.close();
      onSelect({ direction, url });
    };
    function appendHit(item) {
      const url = publicPost(item.videoUrl);
      if (!url) return;
      const row = document.createElement('article');
      row.innerHTML = '<div><strong></strong><small></small></div><a target="_blank" rel="noreferrer noopener">原帖 ↗</a><button type="button">选用</button>';
      const title = String(item.title || '').trim();
      row.querySelector('strong').textContent = title || '未命名内容';
      row.querySelector('small').textContent = [
        url.startsWith('https://www.youtube.com/') ? 'YouTube' : 'TikTok',
        item.accountUsername || item.accountName, count(item.playCount) + ' 播放',
        count(item.likeCount) + ' 赞', count(item.commentCount) + ' 评论',
      ].filter(Boolean).join('  ·  ');
      row.querySelector('a').href = url;
      row.querySelector('button').onclick = () => edit(url, title);
      list.append(row);
    }
    async function load(page = 1) {
      pending?.abort();
      pending = new AbortController();
      const { signal } = pending;
      const query = new URLSearchParams({
        page: String(page), mediaType: $('[name="media"]').value,
        sort: $('[name="sort"]').value, query: $('input[type="search"]').value.trim(),
      });
      list.textContent = '正在读取同行爆款…';
      previous.disabled = next.disabled = true;
      $('.psb-pages small').textContent = '';
      try {
        const res = await fetch('/api/psychology-peer-hits?' + query, { signal, mode: 'same-origin', cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        if (signal.aborted) return;
        currentPage = data.page;
        list.replaceChildren();
        data.items.forEach(appendHit);
        if (!list.childElementCount) list.textContent = '本页没有可用的 TikTok 或 YouTube 原帖。可换页、调整搜索或手动录入。';
        $('.psb-pages small').textContent = '同行爆款库 · 第 ' + data.page + ' / ' + data.totalPages + ' 页';
        previous.disabled = currentPage <= 1;
        next.disabled = currentPage >= data.totalPages;
      } catch (err) {
        if (signal.aborted) return;
        list.textContent = err.message === '403' ? '暂无同行爆款库权限，可手动录入链接和选题方向。' : '读取失败，请重新查找或手动录入。';
      }
    }
    $('[data-close]').onclick = () => dialog.close();
    tools.onsubmit = e => { e.preventDefault(); load(); };
    $('[name="media"]').onchange = $('[name="sort"]').onchange = () => load();
    $('.psb-manual').onclick = () => edit();
    $('.psb-back').onclick = () => {
      editor.hidden = true;
      $('.psb-library').hidden = false;
      $('input[type="search"]').focus();
    };
    previous.onclick = () => load(currentPage - 1);
    next.onclick = () => load(currentPage + 1);
    dialog.onclose = () => { pending?.abort(); dialog.remove(); };
    document.body.append(dialog);
    dialog.showModal();
    load();
  };
})();
