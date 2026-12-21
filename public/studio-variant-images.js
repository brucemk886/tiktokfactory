(() => {
  const base = '/api/psychology-studio/card-images/';
  const image = id => '/api/psychology-video-hits/assets/' + id + '/file';
  const stage = {queued:'排队中', processing:'生成中', submitting:'提交中', failed:'生成失败', cancelled:'已取消', completed:'已生成'};
  const processing = job => ['queued','processing','submitting'].includes(job.state);

  async function request(path, params) {
    const response = await fetch(path, params);
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error || '请求未完成，请核对生成队列'),{status:response.status});
    return data;
  }

  window.openStudioCardImage = function openStudioCardImage(input) {
    const batchMode = Array.isArray(input.options);
    const options = batchMode ? input.options : [input.option];
    if (!options.length || options.length > 10) return;
    const cards = options.map((opt, i) => ({
      name:opt.label || opt.zh || '卡片 ' + (i+1),
      imageUrl:opt.imageUrl,
      imagePrompt:opt.imagePrompt || [
        'Create a full-bleed editorial photograph for an interactive relationship and values quiz.',
        'Show a distinctive visual metaphor for ' + [opt.label,opt.sub].filter(Boolean).join(' – ') + '.',
        input.hookEn ? 'Context only, not text to display: ' + input.hookEn : '',
        'Natural light, believable surroundings, adult subjects if needed, one clear focal point near center, no lettering, logos, borders, or collage.',
      ].filter(Boolean).join(' '),
    }));
    const key = ['studio-art',input.topicId,input.variantId || '',input.platform,batchMode?'all':input.index].join('/');
    const readBatch = () => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
    let active = 0, batch = readBatch(), timer, sending = false, jobs = [], canGenerate = false, polling = false;
    const remember = id => {
      batch = id;
      try { if (id) localStorage.setItem(key,id); else localStorage.removeItem(key); } catch { /* private window */ }
    };
    const dialog = document.createElement('dialog');
    dialog.className = 'svi-dialog';
    dialog.setAttribute('aria-label',batchMode ? '整组换图' : '单张换图');
    dialog.innerHTML = `
      <header><strong></strong><button type="button" data-id="close">关闭</button></header>
      <main>
        <div class="svi-strip"></div>
        <section class="svi-work">
          <img class="svi-preview" alt="当前配图">
          <div>
            <div class="svi-row"><b></b><select aria-label="生成图片比例"><option>1:1</option><option>9:16</option><option>16:9</option></select></div>
            <textarea aria-label="当前卡片图片提示词" maxlength="3000" rows="5"></textarea>
            <div class="svi-row">
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden>
              <button type="button" data-id="upload">上传替换</button>
              <button type="button" data-id="generate"></button>
            </div>
          </div>
        </section>
        <div class="svi-row"><b>最近图片</b><small>点选替换当前卡片</small><button type="button" data-id="refresh">刷新</button></div>
        <div class="svi-gallery"></div>
        <div role="status"></div>
        <div role="alert"></div><button type="button" data-id="reset" hidden>已核对队列，解除提交保护</button>
      </main>
      <footer><small>仅更新当前版本草稿，原题和已渲染视频保持不变。</small>
        <button type="button" class="primary-action" data-id="use">应用到版本</button>
      </footer>`;
    const $ = selector => dialog.querySelector(selector);
    const button = id => $('[data-id="' + id + '"]');
    const prompt = $('textarea'), status = $('[role=status]'), error = $('[role=alert]');
    const currentJobs = () => jobs.filter(j => j.batch === batch);
    const pending = () => currentJobs().some(processing);
    const sync = () => {
      button('generate').disabled = sending || polling || !canGenerate || pending() || Boolean(batch && !currentJobs().length);
      button('use').disabled = sending;
      button('upload').disabled = sending;
      button('refresh').disabled = sending || polling;
      $('select').disabled = sending || pending();
      prompt.disabled = sending || pending();
    };
    const tile = (name,url,select) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.title = name;
      const img = document.createElement('img');
      img.alt = name;
      img.src = url;
      img.loading = 'lazy';
      el.append(img);
      el.onclick = select;
      return el;
    };
    function paint() {
      $('.svi-strip').replaceChildren(...cards.map((card,i) => {
        const b = tile(card.name,card.imageUrl,() => { active = i; paint(); });
        b.setAttribute('aria-pressed',String(i === active));
        const job = currentJobs().find(j => j.pos === i);
        b.append(document.createTextNode(job ? stage[job.state] || card.name : card.name));
        return b;
      }));
      $('.svi-preview').src = cards[active].imageUrl;
      $('.svi-work b').textContent = cards[active].name;
      prompt.value = cards[active].imagePrompt;
      sync();
    }
    function gallery() {
      const list = jobs.filter(j => j.state === 'completed');
      $('.svi-gallery').replaceChildren(...list.map(j => tile(j.title,image(j.id),() => {
        cards[active].imageUrl = image(j.id);
        if (j.prompt) cards[active].imagePrompt = j.prompt;
        paint();
      })));
      if (!list.length) $('.svi-gallery').textContent = '还没有可用配图，可本地上传 JPG、PNG、WebP，每张最多 8 MB。';
    }

    const applied = new Set();
    async function refresh() {
      if (polling || !dialog.open) return;
      polling = true;
      clearTimeout(timer);
      sync();
      try {
        const data = await request(base + 'library?batch=' + encodeURIComponent(batch));
        if (!dialog.open) return;
        jobs = data.jobs;
        canGenerate = data.canGenerate;
        button('reset').hidden = true;
        const current = currentJobs();
        const complete = current.filter(j => j.state === 'completed');
        const failed = current.find(j => ['failed','cancelled'].includes(j.state));
        if (current.length) {
          for (const job of current) {
            if (!cards[job.pos] || applied.has(job.id)) continue;
            if (job.state === 'completed') {
              cards[job.pos].imageUrl = image(job.id);
              applied.add(job.id);
            }
            cards[job.pos].imagePrompt = job.prompt;
          }
          status.textContent = `已生成 ${complete.length} / ${current.length} 张。 ` +
            (pending() ? '可关闭窗口，稍后从本版本继续。' : '检查配图后点击「应用到版本」。');
          error.textContent = failed ? failed.note || stage[failed.state] : '';
        } else if (batch) {
          status.textContent = '暂未查到上次提交，请在 AI 生成队列中核对后再试。';
          button('reset').hidden = false;
        } else {
          status.textContent = canGenerate ? 'AI 生成按实际用量计费，确认后才会提交。' : '尚无 AI 生图权限，可以上传或使用已有图片。';
        }
        paint();
        gallery();
      } catch (e) { error.textContent = e.message; }
      finally {
        polling = false;
        if (pending() && dialog.open) timer = setTimeout(refresh, 6500);
        sync();
      }
    }

    $('header strong').textContent = batchMode ? '整组换图 · ' + cards.length + ' 张' : '更换配图';
    button('generate').textContent = 'AI 生成 ' + cards.length + ' 张';
    prompt.oninput = () => { cards[active].imagePrompt = prompt.value; };
    button('generate').onclick = async () => {
      const prompts = cards.map(c => c.imagePrompt.trim());
      if (prompts.some(p => !p || p.length > 3000)) {
        error.textContent = '每张卡片的图片提示词须为 1–3000 字。';
        return;
      }
      if (!confirm(`将按当前提示词生成 ${cards.length} 张 ${$('select').value} 图片，使用已配置的生图账号并可能计费。确认提交？`)) return;
      sending = true;
      sync();
      error.textContent = '';
      status.textContent = '正在提交，请勿重复操作…';
      remember(crypto.randomUUID());
      jobs = [];
      try {
        await request('/api/ai-studio', {
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action:'create',batch,ratio:$('select').value,prompts,
            title:('心理卡片 · ' + (input.title || input.hookEn || cards[0].name)).slice(0,120),caption:''}),
        });
      } catch (e) {
        if (e.status >= 400 && e.status < 500) remember('');
        error.textContent = e.message;
      } finally {
        sending = false;
        await refresh();
      }
    };

    const upload = $('input');
    button('upload').onclick = () => upload.click();
    upload.onchange = async () => {
      const file = upload.files[0];
      upload.value = '';
      if (!file) return;
      if (file.size > 8*1024*1024) { error.textContent = '每张图片最多 8 MB'; return; }
      const card = cards[active];
      sending = true;
      sync();
      error.textContent = '';
      try {
        const {previewUrl} = await request(base + crypto.randomUUID(),{method:'PUT',body:file});
        card.imageUrl = previewUrl;
        paint();
        await refresh();
      } catch (e) { error.textContent = e.message; }
      finally { sending = false; sync(); }
    };

    button('reset').onclick = () => {
      if (confirm('确认上次任务尚未提交？再次生成可能重复计费。')) { remember(''); refresh(); }
    };
    button('refresh').onclick = refresh;
    button('use').onclick = async () => {
      if (pending() && !confirm('有图片仍在生成，现在只应用已显示的图片，其他图片可稍后再选。继续吗？')) return;
      try {
        if (batchMode) await input.onBatchSelect(cards.map(({imageUrl,imagePrompt})=>({imageUrl,imagePrompt})));
        else await input.onSelect(cards[0].imageUrl,cards[0].imagePrompt);
        if (!pending()) remember('');
        dialog.close();
      } catch (e) { error.textContent = e.message; }
    };
    button('close').onclick = () => dialog.close();
    dialog.onclose = () => { clearTimeout(timer); dialog.remove(); };
    document.body.append(dialog);
    dialog.showModal();
    paint();
    refresh();
  };
})();
