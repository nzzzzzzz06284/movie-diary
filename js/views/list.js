// 视图：影音库（首页）—— 搜索栏（爱奇艺式自动联想）+ 本地库列表 + 筛选
window.App = window.App || {};
App.views = App.views || {};

App.views.list = (function () {
  let state = { query: '', tags: new Set(), year: '', selecting: false, selSet: new Set(), media: 'all', tvFilter: 'all', batchAction: 'delete' };
  let records = [];
  let key = '';
  let curRoot = null, curParam = null;   // 当前 root/param，供子控件重渲染
  let suppressClick = false; // 长按进入多选后抑制紧随的 click，避免刚勾选又被取消
  let srSeq = 0;             // 搜索序号：慢的旧结果不许盖掉新一次搜索（否则"搜一次就搜不了了"）

  function posterBlock(poster) {
    if (poster) return `<div class="poster"><img src="${App.util.escapeHtml(poster)}" onerror="this.parentNode.classList.add('ph');this.remove();" alt=""></div>`;
    return `<div class="poster ph">${App.util.icon('film', { size: 26, sw: 1.5 })}</div>`;
  }

  function debounce(fn, ms) {
    let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }

  function renderLibrary() {
    const box = document.getElementById('library');
    if (!box) return;
    let list = records.slice();
    if (state.media === 'all') {
      // 「全部」不显示"想看"的剧集（想看只在 剧集·想看 里出现）
      list = list.filter(r => !(App.util.isTv(r) && App.util.tvStatus(r) === 'want'));
    } else if (state.media === 'movie') {
      list = list.filter(r => !App.util.isTv(r));
    } else {
      list = list.filter(r => App.util.isTv(r));
      list = state.tvFilter === 'all'
        ? list.filter(r => App.util.tvStatus(r) !== 'want')
        : list.filter(r => App.util.tvStatus(r) === state.tvFilter);
    }
    if (state.query) {
      const q = state.query.toLowerCase();
      list = list.filter(r => (r.title || '').toLowerCase().includes(q)
        || App.util.entries(r).some(e => (e.review || '').toLowerCase().includes(q)
          || (e.comment || '').toLowerCase().includes(q)
          || (e.quotes || []).some(qt => (qt || '').toLowerCase().includes(q))));
    }
    if (state.year) list = list.filter(r => App.util.watchDates(r).some(d => d.slice(0, 4) === state.year));
    if (state.tags.size) list = list.filter(r => (r.tags || []).some(t => state.tags.has(t)));

    // 「想看」的剧集在当前视图被隐藏时给个入口，避免"加了却找不到"
    const wantHidden = (state.media === 'all' || (state.media === 'tv' && state.tvFilter === 'all'))
      ? records.filter(r => App.util.isTv(r) && App.util.tvStatus(r) === 'want').length : 0;
    const wantHint = wantHidden
      ? `<div class="want-hint" id="wantHint">${App.util.icon('bookmark', { size: 13 })}另有 ${wantHidden} 部「想看」的剧集 · 点此查看</div>` : '';
    const bindWantHint = () => {
      const wh = document.getElementById('wantHint');
      if (wh) wh.onclick = () => { state.media = 'tv'; state.tvFilter = 'want'; render(curParam, curRoot); };
    };

    if (!list.length) {
      const base = state.query || state.tags.size || state.year || state.media !== 'all' || state.tvFilter !== 'all';
      const word = state.media === 'tv' ? '剧集' : (state.media === 'movie' ? '电影' : '影片');
      box.innerHTML = wantHint + `<div class="empty"><div class="big">${App.util.icon(state.media === 'tv' ? 'tv' : 'film', { size: 44, sw: 1.4 })}</div>${base ? '没有匹配的' + word : '还没有记录，去搜索或点右下角 ＋ 添加'}</div>`;
      bindWantHint();
      return;
    }
    const sel = state.selSet;
    box.innerHTML = wantHint + `<div class="movie-grid ${state.selecting ? 'selecting' : ''}">` + list.map(r => {
      const isSel = sel.has(r.id);
      const tv = App.util.isTv(r);
      const st = App.util.tvStatus(r);
      const dateTxt = App.util.dateShort(App.util.latestWatch(r));
      const rewatch = App.util.watchCount(r) > 1 ? App.util.watchCount(r) + '刷' : '';
      const metaLeft = [dateTxt, rewatch].filter(Boolean).join(' · ');
      let statusRow = '';
      if (tv) {
        if (st === 'watching') {
          const pct = App.util.tvProgressPct(r);
          const t = r.tv || {};
          let txt = '第' + (t.episode || 0) + '集';
          if (t.timeInEpisode) txt += ' · ' + t.timeInEpisode;
          statusRow = `<div class="tv-prog">
          ${pct != null ? `<div class="tv-prog-bar"><i style="width:${pct}%"></i></div>` : ''}
          <div class="tv-prog-txt">${App.util.icon('play', { size: 10, sw: 2.4 })} ${App.util.escapeHtml(txt)}</div>
        </div>`;
        } else if (st === 'watched') {
          statusRow = `<div class="tv-status watched">${App.util.icon('check', { size: 12, sw: 2 })}已看完</div>`;
        } else {
          statusRow = `<div class="tv-status want">${App.util.icon('bookmark', { size: 12, sw: 2 })}想看</div>`;
        }
      }
      return `
      <div class="movie-card ${state.selecting ? 'selectable' : ''} ${isSel ? 'sel' : ''}" data-id="${r.id}">
        ${state.selecting ? '<span class="check ' + (isSel ? 'on' : '') + '"></span>' : ''}
        ${posterBlock(r.posterUrl)}
        <div class="body">
          <p class="name">${App.util.escapeHtml(r.title)}</p>
          <div class="meta"><span>${metaLeft}</span>${App.util.latestRating(r) ? `<span class="rate-num">${App.util.ratingText(App.util.latestRating(r))}</span>` : ''}</div>
          ${statusRow}
        </div>
      </div>`;
    }).join('') + `</div>`;
    box.querySelectorAll('.movie-card').forEach(c => {
      c.onclick = () => {
        if (suppressClick) { suppressClick = false; return; }
        const id = c.dataset.id;
        if (state.selecting) {
          if (state.selSet.has(id)) state.selSet.delete(id); else state.selSet.add(id);
          c.classList.toggle('sel');
          const ck = c.querySelector('.check'); if (ck) ck.classList.toggle('on');
          updateListBatch();
        } else {
          // 搜索状态下点结果 → 直接进入编辑；浏览状态下 → 进详情
          App.router.go((state.query ? '#/edit/' : '#/detail/') + id);
        }
      };
    });
    bindWantHint();
    const cnt = document.getElementById('listCountHint');
    if (cnt) cnt.textContent = list.length + ' 部';
  }

  function renderFilters() {
    const box = document.getElementById('filters');
    if (!box) return;
    const allTags = [...new Set(records.flatMap(r => r.tags || []))].sort();
    const years = [...new Set(records.flatMap(r => App.util.watchDates(r).map(d => d.slice(0, 4))))].filter(Boolean).sort().reverse();
    let html = '';
    if (allTags.length) html += `<div class="chips">` + allTags.map(t =>
      `<span class="chip ${state.tags.has(t) ? 'active' : ''}" data-tag="${App.util.escapeHtml(t)}">${App.util.escapeHtml(t)}</span>`).join('') + `</div>`;
    if (years.length) html += `<div class="row" style="margin-top:8px"><select id="yearSel"><option value="">全部年份</option>${years.map(y => `<option value="${y}" ${state.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select></div>`;
    box.innerHTML = html;
    box.querySelectorAll('.chip').forEach(c => c.onclick = () => {
      const t = c.dataset.tag;
      if (state.tags.has(t)) state.tags.delete(t); else state.tags.add(t);
      renderFilters(); renderLibrary();
    });
    const ys = document.getElementById('yearSel');
    if (ys) ys.onchange = () => { state.year = ys.value; renderLibrary(); };
  }

  // 判断某部搜索结果是否已在库
  function inLibrary(m) {
    return records.some(r => (m.tmdbId && r.tmdbId === m.tmdbId)
      || (r.title || '').toLowerCase() === (m.title || '').toLowerCase());
  }

  // 渲染搜索联想下拉（爱奇艺式：海报 + 片名 + 年份 + 简介 + 点选加入）
  function renderResults(list) {
    const box = document.getElementById('searchResults');
    if (!box) return;
    if (!list) { box.innerHTML = ''; box.classList.remove('open'); return; }
    box.classList.add('open');
    box.innerHTML = `<div class="sr-head">搜索结果 · 点电影即加入</div>` + list.map(m => {
      const added = inLibrary(m);
      const over = m.overview ? (m.overview.length > 46 ? m.overview.slice(0, 46) + '…' : m.overview) : '暂无简介';
      return `
      <div class="result-row ${added ? 'added' : ''}" data-tmdb="${m.tmdbId}" data-title="${App.util.escapeHtml(m.title)}" data-year="${m.year}" data-poster="${App.util.escapeHtml(m.poster)}" data-over="${App.util.escapeHtml(m.overview)}">
        ${m.poster ? `<img class="sr-poster" src="${m.poster}" onerror="this.style.visibility='hidden'">` : `<div class="sr-poster ph">${App.util.icon('film', { size: 20, sw: 1.5 })}</div>`}
        <div class="sr-info">
          <div class="sr-title">${App.util.escapeHtml(m.title)} <span class="sr-year">${m.year || ''}</span></div>
          <div class="sr-over">${App.util.escapeHtml(over)}</div>
        </div>
        <div class="sr-action">${added ? '<span class="badge-done">已在库</span>' : '＋'}</div>
      </div>`;
    }).join('');
    box.querySelectorAll('.result-row').forEach(r => r.onclick = () => {
      if (r.classList.contains('added')) { App.util.toast('这部已在你的影音库'); return; }
      // 加入后停留在搜索结果里，方便继续搜下一部（不跳转）
      quickAdd({ tmdbId: r.dataset.tmdb, title: r.dataset.title, year: r.dataset.year, posterUrl: r.dataset.poster, overview: r.dataset.over, mediaType: state.media === 'tv' ? 'tv' : 'movie' }, true, () => {
        r.classList.add('added');
        const a = r.querySelector('.sr-action'); if (a) a.innerHTML = '<span class="badge-done">已在库</span>';
      });
    });
  }

  function renderResultsMsg(msg, showManual) {
    const box = document.getElementById('searchResults');
    if (!box) return;
    box.classList.add('open');
    box.innerHTML = `<div class="sr-head">搜索</div><div class="empty" style="padding:14px">${msg}</div>` +
      (showManual ? `<div style="text-align:center;padding-bottom:12px"><button class="btn primary" id="manualFromSearch">手动添加《${App.util.escapeHtml(state.query)}》</button></div>` : '');
    const mb = document.getElementById('manualFromSearch');
    if (mb) mb.onclick = () => App.router.go('#/edit?title=' + encodeURIComponent(state.query));
  }

  // 快速加入：选观影时间（首刷）+ 快速评分，点确定即入库
  function quickAdd(seed, enrich, onAdded) {
    seed = seed || {};
    // 包装成与下拉「＋」一致的字段（poster 兼容 posterUrl）
    seed = Object.assign({}, seed, { poster: seed.poster || seed.posterUrl });
    const isTv = seed.mediaType === 'tv' || (seed.tv && typeof seed.tv === 'object');
    const mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.innerHTML = `
      <div class="modal">
        <h3>加入${isTv ? '剧集库' : '影音库'}</h3>
        <div class="preview">
          ${seed.posterUrl ? `<img src="${seed.posterUrl}" onerror="this.style.display='none'">` : `<div style="width:70px;height:105px;background:var(--bg-soft);border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--muted)">${App.util.icon(isTv ? 'tv' : 'film', { size: 28, sw: 1.5 })}</div>`}
          <div><div style="font-weight:600">${App.util.escapeHtml(seed.title || '')}</div><div class="muted">${seed.year || ''}</div></div>
        </div>
        <div class="field"><label>观影时间（首刷）</label><input type="date" id="qaDate" value="${App.util.today()}"></div>
        <label class="unk-toggle"><input type="checkbox" id="qaUnknown"> 记不清具体哪天了</label>
        <div class="field" id="qaNoteWrap" style="display:none;margin-top:8px"><label>大概什么时候？（选填，如 2020 / 大学时）</label><input type="text" id="qaNote" placeholder="可留空"></div>
        ${isTv ? `
        <div class="field tv-add">
          <label>看到第几集（可留空，稍后在详情补）</label>
          <div class="stepper-row">
            <span>第</span><button type="button" class="stp" id="qaSMinus">−</button><span class="stp-val" id="qaS">1</span><button type="button" class="stp" id="qaSPlus">＋</button>
            <span>季 · 第</span><button type="button" class="stp" id="qaEMinus">−</button><span class="stp-val" id="qaE">0</span><button type="button" class="stp" id="qaEPlus">＋</button><span>集</span>
          </div>
          <label class="unk-toggle" style="margin-top:8px"><input type="checkbox" id="qaDone" checked> 已经看完</label>
        </div>` : ''}
        <div class="field"><label>快速评分（可留空，进详情再评）</label><div class="stars" id="qaStars"></div></div>
        <div style="display:flex;gap:10px;margin-top:6px">
          <button class="btn block" id="qaCancel">取消</button>
          <button class="btn primary block" id="qaOk">加入${isTv ? '剧集库' : '影音库'}</button>
        </div>
      </div>`;
    document.body.appendChild(mask);
    let rating = 0;
    const starsBox = mask.querySelector('#qaStars');
    function paintStars() {
      starsBox.innerHTML = [1,2,3,4,5].map(i => `<span class="s ${i <= rating ? 'on' : ''}" data-i="${i}">★</span>`).join('');
      starsBox.querySelectorAll('.s').forEach(s => s.onclick = () => { rating = +s.dataset.i; paintStars(); });
    }
    paintStars();
    if (isTv) {
      const qaS = mask.querySelector('#qaS'), qaE = mask.querySelector('#qaE');
      const stepN = (el, d, min) => { let v = parseInt(el.textContent, 10) + d; if (v < min) v = min; el.textContent = v; };
      mask.querySelector('#qaSMinus').onclick = () => stepN(qaS, -1, 1);
      mask.querySelector('#qaSPlus').onclick = () => stepN(qaS, 1, 1);
      mask.querySelector('#qaEMinus').onclick = () => stepN(qaE, -1, 0);
      mask.querySelector('#qaEPlus').onclick = () => stepN(qaE, 1, 0);
    }
    const qaUnk = mask.querySelector('#qaUnknown');
    const qaNoteWrap = mask.querySelector('#qaNoteWrap');
    const qaDate = mask.querySelector('#qaDate');
    qaUnk.onchange = () => { qaDate.disabled = qaUnk.checked; qaNoteWrap.style.display = qaUnk.checked ? 'block' : 'none'; if (qaUnk.checked) qaDate.value = ''; };
    mask.querySelector('#qaCancel').onclick = () => mask.remove();
    mask.querySelector('#qaOk').onclick = () => {
      const unknown = qaUnk.checked;
      const note = mask.querySelector('#qaNote').value.trim();
      const date = unknown ? '' : (qaDate.value || App.util.today());
      const rec = {
        id: App.util.uid(),
        watchDates: date ? [date] : [],
        title: seed.title || '未命名',
        posterUrl: seed.posterUrl || '',
        overview: seed.overview || '',
        director: '', cast: [], castInfo: [], rating: rating || 0,
        review: '', comment: '', tags: [], quotes: [],
        tmdbId: seed.tmdbId || '',
        mediaType: isTv ? 'tv' : 'movie',
        tv: isTv ? { season: 1, episode: 0, completed: false, totalEpisodes: 0, totalSeasons: 0, seasons: [] } : null,
        entries: [{ seq: 1, watchDate: date, rating: rating || 0, review: '', comment: '', quotes: [], dateUnknown: unknown, dateNote: unknown ? note : '' }],
        createdAt: Date.now(), updatedAt: Date.now()
      };
      if (isTv) {
        const s = mask.querySelector('#qaS'), e = mask.querySelector('#qaE'), done = mask.querySelector('#qaDone');
        rec.tv = { season: parseInt(s.textContent, 10) || 1, episode: parseInt(e.textContent, 10) || 0, completed: !!(done && done.checked), totalEpisodes: 0, totalSeasons: 0, seasons: [] };
        if (rec.tv.completed && !rec.tv.episode) rec.tv.episode = 1;   // 直接归入「看过」时集数别显示 0
      }
      const finish = (r) => App.db.saveRecord(r).then(() => { mask.remove(); App.util.toast('已加入' + (isTv ? '剧集库' : '影音库')); App.audio.sfx('success'); if (onAdded) onAdded(r); });
      // 点选时自动补全导演 / 演员，确保资料正确
      if (enrich && seed.tmdbId && key) {
        const enricher = isTv ? App.tmdb.tvDetails(seed.tmdbId, key) : App.tmdb.details(seed.tmdbId, key);
        enricher.then(d => {
          rec.director = d.director || ''; rec.cast = d.cast || []; rec.castInfo = d.castInfo || []; rec.overview = d.overview || rec.overview; rec.year = d.year || seed.year; rec.genres = d.genres || [];
          if (isTv && rec.tv) { rec.tv.totalEpisodes = d.totalEpisodes || 0; rec.tv.totalSeasons = d.totalSeasons || 0; rec.tv.seasons = d.seasons || []; if (rec.tv.completed && rec.tv.totalEpisodes && rec.tv.episode <= 1) rec.tv.episode = rec.tv.totalEpisodes; }
          finish(rec);
        }).catch(() => finish(rec));
      } else finish(rec);
    };
    mask.onclick = (e) => { if (e.target === mask) mask.remove(); };
  }

  function doSearch(q) {
    if (!q) {
      // 清空：收起下拉，恢复全部库列表
      const box = document.getElementById('searchResults');
      if (box) { box.classList.remove('open'); box.innerHTML = ''; }
      const bd = document.getElementById('listBackdrop');
      if (bd) bd.hidden = true;
      state.query = '';
      renderLibrary();
      return;
    }
    if (!key) { renderLibrary(); return; }  // 没密钥：直接在本地库里按片名过滤（grid 已按 query 过滤）
    renderLibrary(); // 有密钥时也同步过滤本地库，搜索结果里能直接点我的电影进去编辑
    const my = ++srSeq;
    const searcher = state.media === 'tv' ? App.tmdb.searchTv : App.tmdb.search;
    searcher(q, key)
      .then(list => {
        if (my !== srSeq) return;   // 已经有更新的搜索了，丢弃这份旧结果
        if (!list.length) renderResultsMsg('没找到相关电影，可手动添加', true); else renderResults(list);
      })
      .catch(err => {
        if (my !== srSeq) return;
        if (err && err.message === 'NO_KEY') renderResultsMsg('未配置 TMDB 密钥', true);
        else renderResultsMsg('网络不太稳，没搜到，改几个字再试或手动添加', true);
      });
  }

  function render(param, root) {
    curRoot = root; curParam = param;
    root.innerHTML = `
      <div class="view-block search-wrap">
        <div class="search-bar">
          ${App.util.icon('search', { size: 18 })}
          <input id="listSearch" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="搜我库里的影音…">
          <span class="search-clear" id="listClear" style="display:none">${App.util.icon('close', { size: 15 })}</span>
        </div>
        <div class="disc-backdrop" id="listBackdrop" hidden></div>
        <div class="search-results disc-results" id="searchResults"></div>
      </div>
      <div class="view-block">
        <div class="seg media-seg">
          <button class="seg-btn ${state.media === 'all' ? 'active' : ''}" data-media="all">全部</button>
          <button class="seg-btn ${state.media === 'movie' ? 'active' : ''}" data-media="movie">${App.util.icon('film', { size: 14 })}电影</button>
          <button class="seg-btn ${state.media === 'tv' ? 'active' : ''}" data-media="tv">${App.util.icon('tv', { size: 14 })}剧集</button>
        </div>
        ${state.media === 'tv' ? `<div class="seg tv-status-seg" id="tvStatusSeg" style="margin-top:8px">
          <button class="seg-btn ${state.tvFilter === 'all' ? 'active' : ''}" data-tvf="all">全部</button>
          <button class="seg-btn ${state.tvFilter === 'watched' ? 'active' : ''}" data-tvf="watched">看过</button>
          <button class="seg-btn ${state.tvFilter === 'watching' ? 'active' : ''}" data-tvf="watching">在看</button>
          <button class="seg-btn ${state.tvFilter === 'want' ? 'active' : ''}" data-tvf="want">想看</button>
        </div>` : ''}
        <div class="section-title" style="margin-top:10px">我的影音库 <span class="hint" id="listCountHint">${records.length} 部</span>
          <span class="ml-auto" style="display:flex;gap:8px;margin-left:auto">
            ${!(state.media === 'tv' && state.tvFilter === 'want') ? `<button class="btn sm ghost" id="listDup">清除重复</button>` : ''}
            ${state.media === 'tv' && state.tvFilter === 'want' ? `<button class="btn sm primary" id="listMarkMulti">多选归入看过</button>` : ''}
            <button class="btn sm" id="listMulti">多选删除</button>
          </span>
        </div>
        <div id="filters"></div>
        <div id="library" style="margin-top:10px"></div>
      </div>
      <div id="listBatchBar" class="fab-select" hidden>
        <span class="sel-count" id="listCount">已选 0 部</span>
        <button class="btn primary fab-add" id="listMark" hidden>归入看过</button>
        <button class="btn primary fab-add" id="listBatchEdit">批量编辑</button>
        <button class="btn danger fab-add" id="listDel">删除</button>
      </div>`;
    renderFilters();
    renderLibrary();
    const multi = document.getElementById('listMulti');
    if (multi) multi.onclick = () => { if (state.selecting) exitMulti(); else enterMulti('delete'); };
    const markMulti = document.getElementById('listMarkMulti');
    if (markMulti) markMulti.onclick = () => { if (state.selecting) exitMulti(); else enterMulti('watched'); };
    const markBtn = document.getElementById('listMark');
    if (markBtn) markBtn.onclick = markWatched;
    const dup = document.getElementById('listDup');
    if (dup) dup.onclick = clearDuplicates;
    const cancel = document.getElementById('listCancel');
    if (cancel) cancel.onclick = exitMulti;
    const del = document.getElementById('listDel');
    if (del) del.onclick = batchDelete;
    const bedit = document.getElementById('listBatchEdit');
    if (bedit) bedit.onclick = batchEdit;
    // 搜索（我的库里按片名过滤，有密钥则联机搜索 TMDB 可顺手加新片）
    const linput = document.getElementById('listSearch');
    if (linput) {
      linput.oninput = debounce((e) => {
        const q = e.target.value.trim();
        state.query = q;
        const cl = document.getElementById('listClear');
        if (cl) cl.style.display = q ? 'block' : 'none';
        doSearch(q);
      }, 350);
      linput.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(linput.value.trim()); } };
    }
    const lbd = document.getElementById('listBackdrop');
    if (lbd) lbd.onclick = () => { const b = document.getElementById('searchResults'); if (b) { b.classList.remove('open'); b.innerHTML = ''; } lbd.hidden = true; };
    const lcl = document.getElementById('listClear');
    if (lcl) lcl.onclick = () => { const i = document.getElementById('listSearch'); if (i) i.value = ''; state.query = ''; lcl.style.display = 'none'; const b = document.getElementById('searchResults'); if (b) { b.classList.remove('open'); b.innerHTML = ''; } if (lbd) lbd.hidden = true; renderLibrary(); };
    // 全部 / 电影 / 剧集 筛选（切到剧集时再显示 全部/看过/在看/想看 子分类）
    root.querySelectorAll('.media-seg .seg-btn').forEach(b => b.onclick = () => {
      state.media = b.dataset.media;
      if (state.media !== 'tv') state.tvFilter = 'all';
      render(param, root);
    });
    root.querySelectorAll('#tvStatusSeg .seg-btn').forEach(b => b.onclick = () => {
      state.tvFilter = b.dataset.tvf;
      render(param, root);   // 整页重渲染：切到「想看」时要同步出现「多选归入看过」按钮
    });
    bindLongPressLibrary(root);
  }

  function updateListBatch() {
    const bar = document.getElementById('listBatchBar');
    if (!bar) return;
    const c = document.getElementById('listCount'); if (c) c.textContent = '已选 ' + state.selSet.size + ' 部';
    const d = document.getElementById('listDel');
    if (d) { d.style.opacity = state.selSet.size ? '1' : '.5'; d.hidden = state.batchAction === 'watched'; }
    const be = document.getElementById('listBatchEdit');
    if (be) be.hidden = state.batchAction === 'watched';
    const mk = document.getElementById('listMark');
    if (mk) { mk.hidden = state.batchAction !== 'watched'; mk.style.opacity = state.selSet.size ? '1' : '.5'; }
  }
  function enterMulti(action) {
    state.selecting = true; state.selSet.clear();
    state.batchAction = action || 'delete';
    const bar = document.getElementById('listBatchBar'); if (bar) bar.hidden = false;
    const b1 = document.getElementById('listMulti');
    const b2 = document.getElementById('listMarkMulti');
    if (b1) { b1.textContent = '完成'; b1.hidden = state.batchAction === 'watched'; }
    if (b2) { b2.textContent = '完成'; b2.hidden = state.batchAction !== 'watched'; }
    updateListBatch(); renderLibrary();
  }
  function exitMulti() {
    state.selecting = false; state.selSet.clear();
    const bar = document.getElementById('listBatchBar'); if (bar) bar.hidden = true;
    const b1 = document.getElementById('listMulti');
    const b2 = document.getElementById('listMarkMulti');
    if (b1) { b1.textContent = '多选删除'; b1.hidden = false; }
    if (b2) { b2.textContent = '多选归入看过'; b2.hidden = false; }
    renderLibrary();
  }

  // 批量把选中的剧集归入「看过」
  function markWatched() {
    const ids = [...state.selSet];
    if (!ids.length) { App.util.toast('先选几部再点归入看过'); return; }
    App.util.toast('正在归入看过…');
    Promise.all(ids.map(id => App.db.getRecord(id).then(r => {
      if (!r) return;
      r.tv = r.tv || { season: 1, episode: 1, totalEpisodes: 0, totalSeasons: 0, seasons: [] };
      r.tv.completed = true;
      if (!r.tv.episode && r.tv.totalEpisodes) r.tv.episode = r.tv.totalEpisodes;
      if (!r.tv.episode) r.tv.episode = 1;
      r.updatedAt = Date.now();
      return App.db.saveRecord(r);
    }))).then(() => { exitMulti(); return reload(); })
      .then(() => { renderFilters(); renderLibrary(); App.util.toast('已归入看过 ' + ids.length + ' 部'); App.audio.sfx('success'); })
      .catch(() => App.util.toast('操作失败，请重试'));
  }
  // 通用确认弹窗，返回 Promise<boolean>
  function confirmModal(msg) {
    return new Promise(resolve => {
      const mask = document.createElement('div');
      mask.className = 'modal-mask';
      mask.innerHTML = `<div class="modal"><p style="margin:6px 0 16px;line-height:1.5">${msg}</p>
        <div style="display:flex;gap:10px"><button class="btn block" id="cmNo">取消</button><button class="btn danger block" id="cmYes">删除</button></div></div>`;
      document.body.appendChild(mask);
      const close = (v) => { mask.remove(); resolve(v); };
      mask.querySelector('#cmNo').onclick = () => close(false);
      mask.querySelector('#cmYes').onclick = () => close(true);
      mask.onclick = (e) => { if (e.target === mask) close(false); };
    });
  }
  // 多选批量删除
  function batchDelete() {
    const ids = [...state.selSet];
    if (!ids.length) return;
    confirmModal(`确定删除选中的 ${ids.length} 部电影吗？此操作不可恢复。`).then(ok => {
      if (!ok) return;
      let i = 0; const total = ids.length;
      (function del() {
        if (i >= total) {
          exitMulti();
          reload().then(() => { renderFilters(); renderLibrary(); });
          App.util.toast('已删除 ' + total + ' 部');
          App.audio.sfx('success');
          return;
        }
        App.db.deleteRecord(ids[i++]).then(del);
      })();
    });
  }
  // 一键清除重复电影（同 TMDB 编号或同片名视为重复，保留第一部）
  function clearDuplicates() {
    const seen = new Set(); const dup = [];
    records.forEach(r => {
      const k = (r.tmdbId && r.tmdbId !== '') ? ('t' + r.tmdbId) : ('n' + (r.title || '').toLowerCase());
      if (seen.has(k)) dup.push(r.id); else seen.add(k);
    });
    if (!dup.length) { App.util.toast('没有发现重复影片'); return; }
    confirmModal(`发现 ${dup.length} 部重复影片，将保留第一部、删除其余重复项。确定清除？`).then(ok => {
      if (!ok) return;
      let i = 0; const total = dup.length;
      (function del() {
        if (i >= total) {
          reload().then(() => { renderFilters(); renderLibrary(); });
          App.util.toast('已清除 ' + total + ' 部重复');
          App.audio.sfx('success');
          return;
        }
        App.db.deleteRecord(dup[i++]).then(del);
      })();
    });
  }

  // 批量编辑：给选中的电影统一设置观影时间 / 评分 / 标签（留空的项不改变）
  function batchEdit() {
    const ids = [...state.selSet];
    if (!ids.length) return;
    const mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.innerHTML = `
      <div class="modal">
        <h3>批量编辑（${ids.length} 部）</h3>
        <div class="muted" style="margin:-6px 0 12px">留空的项表示「不改」；填了就对选中电影统一生效。</div>
        <div class="field"><label>统一观影时间（都记这一次）</label><input type="date" id="beDate"></div>
        <label class="unk-toggle" style="margin-bottom:10px"><input type="checkbox" id="beUnknown"> 这些时间都记不清了</label>
        <div class="field"><label>统一评分（可留空）</label><div class="stars" id="beStars"></div></div>
        <div class="field"><label>统一加标签（多个用逗号分隔，可留空）</label><input type="text" id="beTags" placeholder="如：科幻,治愈"></div>
        <div style="display:flex;gap:10px;margin-top:6px">
          <button class="btn block" id="beCancel">取消</button>
          <button class="btn primary block" id="beOk">保存修改</button>
        </div>
      </div>`;
    document.body.appendChild(mask);
    let rating = 0;
    const starsBox = mask.querySelector('#beStars');
    function paintStars() {
      starsBox.innerHTML = [1,2,3,4,5].map(i => `<span class="s ${i <= rating ? 'on' : ''}" data-i="${i}">★</span>`).join('');
      starsBox.querySelectorAll('.s').forEach(s => s.onclick = () => { rating = +s.dataset.i; paintStars(); });
    }
    paintStars();
    mask.querySelector('#beCancel').onclick = () => mask.remove();
    mask.querySelector('#beOk').onclick = () => {
      const date = mask.querySelector('#beDate').value;
      const unknown = mask.querySelector('#beUnknown').checked;
      const tagsRaw = mask.querySelector('#beTags').value.trim();
      const addTags = tagsRaw ? tagsRaw.split(/[，,、]/).map(t => t.trim()).filter(Boolean) : [];
      const setDate = !unknown && !!date;
      if (!setDate && !rating && !addTags.length) { App.util.toast('至少填一项再保存'); return; }
      App.util.toast('正在保存…');
      Promise.all(ids.map(id => App.db.getRecord(id).then(r => {
        if (!r) return;
        // 统一时间：追加一条新观看（不覆盖原有）
        if (setDate) {
          const seq = (App.util.entries(r).length || 0) + 1;
          r.entries = r.entries || [];
          r.entries.push({ seq, watchDate: date, rating: rating || 0, review: '', comment: '', quotes: [], dateUnknown: false, dateNote: '' });
        }
        if (unknown) {
          const seq = (App.util.entries(r).length || 0) + 1;
          r.entries = r.entries || [];
          r.entries.push({ seq, watchDate: '', rating: rating || 0, review: '', comment: '', quotes: [], dateUnknown: true, dateNote: '' });
        }
        if (rating) {
          // 写入最新一条观看的评分
          const es = App.util.entries(r);
          if (es.length) es[es.length - 1].rating = rating;
        }
        if (addTags.length) {
          const set = new Set(r.tags || []); addTags.forEach(t => set.add(t));
          r.tags = [...set];
        }
        r.watchDates = App.util.watchDates(r).slice().sort();
        r.rating = App.util.latestRating(r);
        r.updatedAt = Date.now();
        return App.db.saveRecord(r);
      }))).then(() => {
        mask.remove();
        exitMulti();
        return reload();
      }).then(() => { renderFilters(); renderLibrary(); App.util.toast('已批量修改 ' + ids.length + ' 部'); App.audio.sfx('success'); })
        .catch(() => App.util.toast('批量编辑失败，请重试'));
    };
    mask.onclick = (e) => { if (e.target === mask) mask.remove(); };
  }

  // 长按电影卡片 → 进入多选模式并自动勾选（事件委托，容器只绑一次，避免泄漏）
  function bindLongPressLibrary(root) {
    const box = root.querySelector('#library');
    if (!box || box._lpBound) return;
    box._lpBound = true;
    let timer = null, target = null, sx = 0, sy = 0;
    const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } target = null; };
    box.addEventListener('touchstart', e => {
      const card = e.target.closest('.movie-card'); if (!card) return;
      target = card; sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      timer = setTimeout(() => {
        timer = null;
        suppressClick = true; // 抑制松手后紧随的 click，避免刚勾选又被取消
        const id = target.dataset.id;
        if (!state.selecting) enterMulti();
        const fresh = box.querySelector('.movie-card[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
        if (fresh && !state.selSet.has(id)) {
          state.selSet.add(id); fresh.classList.add('sel');
          const ck = fresh.querySelector('.check'); if (ck) ck.classList.add('on');
          updateListBatch();
        }
      }, 480);
    }, { passive: true });
    box.addEventListener('touchmove', e => { if (!timer) return; const t = e.touches[0]; if (Math.abs(t.clientX - sx) > 12 || Math.abs(t.clientY - sy) > 12) cancel(); }, { passive: true });
    box.addEventListener('touchend', cancel, { passive: true });
    box.addEventListener('touchcancel', cancel, { passive: true });
  }

  // 初始化时加载数据
  function init() {
    return App.db.getSettings().then(s => { key = s.tmdbApiKey || ''; })
      .then(() => App.db.getRecords()).then(r => { records = r; });
  }

  // 每次进入刷新数据
  function reload() {
    return App.db.getRecords().then(r => { records = r; })
      .then(() => App.db.getSettings()).then(s => { key = s.tmdbApiKey || ''; });
  }

  return { render, init, reload, quickAdd };
})();
