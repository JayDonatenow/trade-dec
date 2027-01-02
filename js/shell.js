/* Trade Desk web: navigation (sidebar, phone tab bar, coin search), the live price tape,
   Home's most-traded list, and the Markets tab. Prices tick live through TDStream. */
(() => {
  const root = document.querySelector('.tr');
  const wantApp = location.hash === '#get-app';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const px = (p) => (!(p > 0) ? '—' : '$' + (p >= 1000 ? p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : p >= 1 ? p.toFixed(p >= 100 ? 2 : 4) : p.toPrecision(4)));
  const big = (v) => (!(v > 0) ? '—' : v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : '$' + (v / 1e3).toFixed(0) + 'K');
  const pct = (v) => (isFinite(v) ? (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2) + '%' : '—');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STABLE = /^(USDC|USDT|DAI|PYUSD|EURC|GUSD|USDS|FDUSD|TUSD|USD1)$/;

  /* ---------- Sections: one at a time, kept in the address bar ---------- */
  const tabs = [...document.querySelectorAll('.tr-tabs a[data-tab]')];
  const panels = [...document.querySelectorAll('.tr-panel')];
  const dock = $('.up-dock');
  const TITLES = { 'tab-home': 'Home', 'tab-trade': 'Trade', 'tab-markets': 'Crypto', 'tab-stocks': 'Stocks', 'tab-practice': 'Practice', 'tab-school': 'School' };
  // the chart screen belongs to the Crypto or Stocks tab, whichever it was opened from
  const navOf = (id) => (id === 'tab-trade' ? (window.TDLive && TDLive.isStock && TDLive.isStock() ? 'tab-stocks' : 'tab-markets') : id);
  window.trShowTab = (id, scroll) => {
    const p = document.getElementById(id);
    if (!p || !p.classList.contains('tr-panel')) return;
    for (const x of panels) x.hidden = x !== p;
    const nv = navOf(id);
    for (const a of tabs) { const on = a.dataset.tab === nv; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
    for (const b of dock.querySelectorAll('[data-go]')) { const on = b.dataset.go === nv; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
    root.dataset.tab = id;
    document.title = `${TITLES[id] || 'Trade Desk'} · Trade Desk`;
    if (location.hash.slice(1) !== id) { try { history.replaceState(null, '', id === 'tab-home' ? location.pathname : '#' + id); } catch {} }
    if (scroll) window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    if (id === 'tab-home') homeTick();
    if (id === 'tab-markets') mkShow();
    if (id === 'tab-stocks') skShow();
    document.dispatchEvent(new CustomEvent('td:tab', { detail: id }));
  };
  for (const a of tabs) a.addEventListener('click', (e) => { e.preventDefault(); trShowTab(a.dataset.tab, true); });
  dock.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) trShowTab(b.dataset.go, true); });
  root.addEventListener('click', (e) => {
    const g = e.target.closest('[data-goto]');
    if (g) { e.preventDefault(); trShowTab(g.dataset.goto, true); return; }
    const o = e.target.closest('[data-open]');
    if (o) { e.preventDefault(); openCoin(o.dataset.open, o.dataset.kind === 'stock'); return; }
    const pr = e.target.closest('[data-practice]');
    if (pr) { e.preventDefault(); practice(pr.dataset.practice); }
  });
  const fromHash = () => {
    const want = decodeURIComponent(location.hash.slice(1));
    const el = want && document.getElementById(want);
    const p = el && (el.classList.contains('tr-panel') ? el : el.closest('.tr-panel'));
    trShowTab(p ? p.id : 'tab-home', false);
  };
  addEventListener('hashchange', fromHash);

  /* ---------- Open a coin: its chart on Trade (or Practice) ---------- */
  function openCoin(sym, stock) {
    if (window.TDLive && window.TDLive.open) window.TDLive.open(sym, undefined, { stock: !!stock });
    else if (!stock) practice(sym);
  }
  async function practice(sym) {
    trShowTab('tab-practice', true);
    for (let i = 0; i < 40 && !window.PD; i++) await new Promise((r) => setTimeout(r, 100));
    if (window.PD) window.PD.setup({ sym, side: 'buy', type: 'market', focus: 'chart' });
  }
  window.TDOpen = openCoin;

  /* ---------- All coins (shared by search, Markets and Home) ---------- */
  let ALL = null, allAt = 0;
  async function allCoins() {
    if (ALL && Date.now() - allAt < 120e3) return ALL;
    const r = await TDWeb.callTool('Coinbase', 'coinbase_products_list', { product_type: 'SPOT', limit: 1000 });
    ALL = (r.products || [])
      .filter((p) => p.quote_currency_id === 'USD' && p.status === 'online' && !p.trading_disabled && +p.price > 0 && !STABLE.test(p.base_currency_id))
      .map((p) => ({ s: p.base_currency_id, name: p.base_name || p.base_currency_id, p: +p.price, ch: +p.price_percentage_change_24h, vol: (+p.volume_24h || 0) * +p.price }))
      .sort((a, b) => b.vol - a.vol);
    allAt = Date.now();
    return ALL;
  }
  const live = (r) => {
    const t = window.TDStream && TDStream.get(r.s + '-USD');
    if (!t) return { p: r.p, ch: r.ch, t: null };
    return { p: t.price, ch: t.open24 > 0 ? (t.price / t.open24 - 1) * 100 : r.ch, t };
  };

  /* ---------- Coin search (top bar) ---------- */
  const sIn = $('#gSearch'), sOut = $('#gResults');
  let sHits = [], sSel = 0, cHits = [], kHits = [], sQ = '', sTimer = 0, sWait = false;
  const STK = () => window.TDStocks;
  async function search() {
    const q = sIn.value.trim().toLowerCase();
    sQ = q;
    if (!q) { closeSearch(); return; }
    let list = [];
    try { list = await allCoins(); } catch { list = []; }
    if (sQ !== q) return;
    cHits = list.filter((r) => r.s.toLowerCase().startsWith(q) || r.name.toLowerCase().includes(q))
      .sort((a, b) => (b.s.toLowerCase() === q) - (a.s.toLowerCase() === q) || (b.s.toLowerCase().startsWith(q)) - (a.s.toLowerCase().startsWith(q)) || b.vol - a.vol)
      .slice(0, 6);
    // stocks: well-known ones right away, then anything the stock search finds
    const quick = STK() ? STK().popular().filter((x) => x.s.toLowerCase().startsWith(q) || x.name.toLowerCase().includes(q)) : [];
    kHits = quick.slice(0, 4);
    sSel = 0; sWait = !!(STK() && STK().ready);
    drawSearch();
    clearTimeout(sTimer);
    if (sWait) sTimer = setTimeout(async () => {
      let more = [];
      try { more = await STK().search(q); } catch {}
      if (sQ !== q) return;
      const seen = new Set(quick.map((x) => x.s));
      kHits = [...quick, ...more.filter((x) => !seen.has(x.s))].slice(0, 5);
      sWait = false; drawSearch();
      if (kHits.length) STK().quote(kHits.map((x) => x.s)).then(() => { if (sQ === q) drawSearch(); }).catch(() => {});
    }, 250);
  }
  function drawSearch() {
    sHits = [...cHits.map((r) => ({ ...r, kind: 'coin' })), ...kHits.map((r) => ({ ...r, kind: 'stock' }))];
    if (sSel >= sHits.length) sSel = 0;
    const row = (r, i) => {
      let p = '';
      if (r.kind === 'coin') { const l = live(r); p = `${px(l.p)}<em class="${l.ch >= 0 ? 'up' : 'dn'}">${pct(l.ch)}</em>`; }
      else { const k = STK() && STK().get(r.s); p = k ? `${px(k.price)}<em class="${k.change >= 0 ? 'up' : 'dn'}">${pct(k.change)}</em>` : '<em class="ap-r-tag">Stock</em>'; }
      return `<button type="button" role="option" class="ap-r${i === sSel ? ' on' : ''}" data-i="${i}" aria-selected="${i === sSel}">
        <span class="ap-r-c"><b>${esc(r.s)}</b><span>${esc(r.name)}</span></span>
        <span class="ap-r-p">${p}</span></button>`;
    };
    const nc = cHits.length;
    sOut.innerHTML = (nc ? `<p class="ap-r-h">Crypto</p>${sHits.slice(0, nc).map(row).join('')}` : '')
      + (kHits.length ? `<p class="ap-r-h">Stocks</p>${sHits.slice(nc).map((r, j) => row(r, nc + j)).join('')}` : '')
      + (!sHits.length ? `<p class="ap-r-none">${sWait ? 'Searching…' : `Nothing matches “${esc(sIn.value.trim())}”.`}</p>` : '');
    sOut.hidden = false; sIn.setAttribute('aria-expanded', 'true');
  }
  function pick(i) {
    const r = sHits[i]; if (!r) return;
    if (r.kind === 'stock' && STK()) STK().remember(r.s, r.name);
    sIn.value = ''; closeSearch(); sIn.blur(); openCoin(r.s, r.kind === 'stock');
  }
  function closeSearch() { sOut.hidden = true; sIn.setAttribute('aria-expanded', 'false'); }
  sIn.addEventListener('input', search);
  sIn.addEventListener('focus', () => { if (sIn.value.trim()) search(); allCoins().catch(() => {}); });
  sIn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!sHits.length) return;
      sSel = (sSel + (e.key === 'ArrowDown' ? 1 : -1) + sHits.length) % sHits.length;
      sOut.querySelectorAll('.ap-r').forEach((b, i) => { b.classList.toggle('on', i === sSel); b.setAttribute('aria-selected', String(i === sSel)); });
    } else if (e.key === 'Enter') { e.preventDefault(); pick(sSel); }
    else if (e.key === 'Escape') { sIn.value = ''; closeSearch(); sIn.blur(); }
  });
  sOut.addEventListener('mousedown', (e) => { const b = e.target.closest('[data-i]'); if (b) { e.preventDefault(); pick(+b.dataset.i); } });
  sIn.addEventListener('blur', () => setTimeout(closeSearch, 120));
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); sIn.focus(); }
  });

  /* ---------- Live feed status (sidebar) ---------- */
  const feed = $('#apFeed');
  setInterval(() => { feed.textContent = window.TDStream && TDStream.live() ? 'Live prices · streaming' : 'Live prices · checking every few seconds'; }, 1500);

  /* ---------- Live price tape ---------- */
  const TAPE = [['STRK', 'Starknet'], ['BTC', 'Bitcoin'], ['ETH', 'Ethereum'], ['SOL', 'Solana'], ['XRP', 'XRP'], ['DOGE', 'Dogecoin']];
  const tpGet = (id) => { const d = dash.data(id); return d && d.status === 'ok' ? d.data : null; };
  function tpRows() {
    const books = (tpGet('pd_bba') || {}).pricebooks || [];
    return TAPE.map(([s, name]) => {
      const tk = window.TDStream && TDStream.get(s + '-USD');
      const b = books.find((x) => x.product_id === s + '-USD');
      const bid = b && b.bids && b.bids[0] ? +b.bids[0].price : NaN, ask = b && b.asks && b.asks[0] ? +b.asks[0].price : NaN;
      const list = ((tpGet('pd_day_' + s) || {}).candles || []).map((c) => ({ t: +c.start * 1000, o: +c.open, h: +c.high, l: +c.low, c: +c.close })).filter((c) => c.c > 0).sort((a, z) => a.t - z.t);
      const last = list.length ? list[list.length - 1].c : NaN;
      const p = tk ? tk.price : bid > 0 && ask > 0 ? (bid + ask) / 2 : last;
      const since = Date.now() - 864e5, ref = tk && tk.open24 > 0 ? tk.open24 : (list.find((c) => c.t >= since) || list[0] || {}).o;
      const ch = p > 0 && ref > 0 ? p / ref - 1 : null;
      const line = list.slice(-16).map((c, i, a) => (i === a.length - 1 && p > 0 ? { ...c, h: Math.max(c.h, p), l: Math.min(c.l, p), c: p } : c));
      return { s, name, px: p, ch, line };
    });
  }
  function spark(v, up, w = 56, h = 18, cls = 'tp-sp tp-cs') {
    if (v.length < 2) return '';
    const lo = Math.min(...v.map((c) => c.l)), hi = Math.max(...v.map((c) => c.h)), k = hi - lo || 1, Y = (p) => (h - 1 - ((p - lo) / k) * (h - 2)).toFixed(1), sl = w / v.length, bw = Math.max(1, sl * 0.6);
    const body = v.map((c, i) => {
      const x = (i + 0.5) * sl, u = c.c >= c.o ? 'u' : 'd', top = Y(Math.max(c.o, c.c)), bh = Math.max(1, Y(Math.min(c.o, c.c)) - top);
      return `<line class="${u}" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${Y(c.h)}" y2="${Y(c.l)}"/><rect class="${u}" x="${(x - bw / 2).toFixed(1)}" y="${top}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}"/>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" class="${cls} ${up ? 'up' : 'dn'}" aria-hidden="true">${body}</svg>`;
  }
  window.TDSpark = spark;
  const tpLast = {};
  let tapeEl = null;
  dash.draw('tape', {
    mount(el) {
      tapeEl = el;
      el.innerHTML = '<div class="tp-lbl"><span class="tr-live" aria-hidden="true"></span>Markets · 24h</div><div class="tp-win"><div class="tp-run"></div></div>';
      setInterval(() => { if (!document.hidden && !(window.TDStream && TDStream.live())) dash.refresh('pd_bba'); }, 5000);
      setInterval(() => { if (!document.hidden) for (const [s] of TAPE) dash.refresh('pd_day_' + s); }, 300000);
      el.addEventListener('click', (e) => { const i = e.target.closest('[data-tp]'); if (i) openCoin(i.dataset.tp); });
      if (window.TDStream) TDStream.watch(TAPE.map(([s]) => s + '-USD'));
      return {};
    },
    update(el) { paintTape(el); },
  });
  function paintTape(el) {
    const run = el.querySelector('.tp-run');
    const rows = tpRows();
    if (!rows.some((r) => r.px > 0)) {
      const st = (dash.data('pd_bba') || {}).status;
      run.innerHTML = `<span class="tp-wait">${st === 'error' ? 'Live prices didn’t load. Check your internet connection.' : 'Loading live prices…'}</span>`;
      return;
    }
    if (!run.querySelector('.tp-set')) {
      const one = rows.map((r) => `<span class="tp-i" data-tp="${r.s}" title="Open ${esc(r.name)}"></span>`).join('');
      run.innerHTML = `<div class="tp-set">${one}</div><div class="tp-set" aria-hidden="true">${one}</div>`;
    }
    for (const r of rows) {
      const prev = tpLast[r.s], dir = prev > 0 && r.px > 0 && r.px !== prev ? (r.px > prev ? 'fl-up' : 'fl-dn') : '';
      tpLast[r.s] = r.px;
      const up = r.ch == null || r.ch >= 0;
      const pc = r.ch == null ? '' : `<em class="${up ? 'up' : 'dn'}">${up ? '▲' : '▼'} ${Math.abs(r.ch * 100).toFixed(2)}%</em>`;
      for (const n of run.querySelectorAll(`[data-tp="${r.s}"]`)) {
        n.innerHTML = `<b>${r.s}</b><span class="tp-px">${px(r.px)}</span>${pc}${spark(r.line, up)}`;
        if (dir) { n.classList.remove('fl-up', 'fl-dn'); void n.offsetWidth; n.classList.add(dir); }
      }
    }
  }

  /* ---------- Home: the most traded coins right now ---------- */
  const HM = { list: null, spark: {}, sparkAt: 0, err: '', last: {}, unwatch: null };
  const body = $('#hmBody');
  const updated = $('#hmUpdated');
  async function loadSparks(list) {
    await Promise.all(list.map(async (r) => {
      try {
        const c = await TDWeb.callTool('Coinbase', 'coinbase_products_candles', { product_id: r.s + '-USD', granularity: '1h', limit: 24 });
        HM.spark[r.s] = (c.candles || []).map((k) => ({ t: +k.start, o: +k.open, h: +k.high, l: +k.low, c: +k.close })).sort((a, z) => a.t - z.t);
      } catch {}
    }));
    HM.sparkAt = Date.now();
  }
  async function loadPrices(list) {
    const r = await TDWeb.callTool('Coinbase', 'coinbase_products_best_bid_ask', { product_ids: list.map((x) => x.s + '-USD') });
    for (const b of r.pricebooks || []) {
      const s = b.product_id.replace(/-USD$/, ''), row = list.find((x) => x.s === s);
      const bid = +(b.bids?.[0]?.price), ask = +(b.asks?.[0]?.price);
      if (row && bid > 0 && ask > 0) row.p = (bid + ask) / 2;
    }
  }
  function renderHome() {
    if (!HM.list) {
      body.innerHTML = `<tr><td colspan="7" class="hm-wait">${HM.err ? esc(HM.err) : 'Loading live prices from Coinbase…'}</td></tr>`;
      return;
    }
    if (!body.querySelector('tr[data-sym]')) {
      body.innerHTML = HM.list.map((r, i) => `<tr data-sym="${esc(r.s)}" tabindex="0" aria-label="Open ${esc(r.name)}">
        <td class="hm-n">${i + 1}</td>
        <td><span class="hm-coin"><b>${esc(r.s)}</b><span>${esc(r.name)}</span></span></td>
        <td class="num"><span class="hm-px"></span></td><td class="num hm-ch"></td><td class="hm-sp"></td>
        <td class="num hm-vol">${big(r.vol)}</td>
        <td class="hm-go"><span class="hm-acts"><button type="button" class="hm-btn" data-open="${esc(r.s)}">Trade</button><button type="button" class="hm-btn ghost" data-practice="${esc(r.s)}">Practice</button></span></td>
      </tr>`).join('');
    }
    for (const r of HM.list) homeRow(r, false);
    updated.textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  }
  function homeRow(r, sparkOnly) {
    const tr = body.querySelector(`tr[data-sym="${r.s}"]`);
    if (!tr) return;
    const l = live(r), p = l.p;
    const s = HM.spark[r.s] || [];
    const ref = l.t && l.t.open24 > 0 ? l.t.open24 : s.length ? s[0].o : NaN;
    const ch = ref > 0 ? (p / ref - 1) * 100 : r.ch;
    const up = !(ch < 0);
    const pxEl = tr.querySelector('.hm-px'), chEl = tr.querySelector('.hm-ch');
    const prev = HM.last[r.s];
    if (!sparkOnly || prev !== p) {
      pxEl.textContent = px(p);
      if (prev > 0 && prev !== p) { pxEl.classList.remove('fl-up', 'fl-dn'); void pxEl.offsetWidth; pxEl.classList.add(p > prev ? 'fl-up' : 'fl-dn'); }
      HM.last[r.s] = p;
      chEl.textContent = pct(ch); chEl.className = 'num hm-ch ' + (up ? 'up' : 'dn');
    }
    const line = s.length ? s.map((c, j, a) => (j === a.length - 1 ? { ...c, h: Math.max(c.h, p), l: Math.min(c.l, p), c: p } : c)) : [];
    tr.querySelector('.hm-sp').innerHTML = spark(line, up, 120, 32, 'hm-cs tp-cs');
  }
  let busy = false;
  async function homeTick() {
    if (busy || document.hidden || root.dataset.tab !== 'tab-home') return;
    busy = true;
    try {
      if (!HM.list) {
        HM.list = (await allCoins()).slice(0, 12).map((r) => ({ ...r }));
        if (window.TDStream) HM.unwatch = TDStream.watch(HM.list.map((r) => r.s + '-USD'));
        renderHome();
      }
      if (Date.now() - HM.sparkAt > 300e3) await loadSparks(HM.list);
      if (!(window.TDStream && TDStream.live())) await loadPrices(HM.list);
      HM.err = '';
    } catch {
      HM.err = 'Live prices didn’t load. Check your internet connection; this retries by itself.';
    }
    busy = false;
    renderHome();
  }
  body.addEventListener('click', (e) => { if (e.target.closest('button')) return; const r = e.target.closest('tr[data-sym]'); if (r) openCoin(r.dataset.sym); });
  body.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-sym]')) { e.preventDefault(); openCoin(e.target.dataset.sym); } });
  setInterval(homeTick, 5000);
  document.addEventListener('visibilitychange', homeTick);

  /* ---------- Markets tab: every coin, live ---------- */
  const MK = { sort: 'vol', q: '', n: 50, unwatch: null, built: false };
  const mk = $('#mkApp');
  function mkShell() {
    mk.innerHTML = `<div class="ap-head"><div><h1>Crypto</h1><p class="ap-sub" id="mkSub">Every coin you can trade on Coinbase in US dollars. Prices update live. Tap a coin for its chart.</p></div></div>
      <div class="ap-card">
        <div class="mk-tools">
          <label class="mk-q">${'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'}<input type="search" id="mkQ" placeholder="Filter by name or symbol" autocomplete="off" spellcheck="false" aria-label="Filter coins"></label>
          <div class="ap-seg" role="group" aria-label="Sort">
            <button type="button" data-sort="vol" aria-pressed="true">Most traded</button><button type="button" data-sort="up" aria-pressed="false">Top gainers</button><button type="button" data-sort="dn" aria-pressed="false">Top losers</button><button type="button" data-sort="az" aria-pressed="false">A–Z</button>
          </div>
        </div>
        <div class="hm-scroll"><table class="hm-table mk-table"><thead><tr><th class="hm-n">#</th><th id="mkH1">Coin</th><th class="num">Price</th><th class="num" id="mkH2">24h</th><th class="num hm-vol" id="mkH3">24h traded</th><th class="hm-go"><span class="tr-sr">Actions</span></th></tr></thead><tbody id="mkBody"><tr><td colspan="6" class="hm-wait">Loading every coin…</td></tr></tbody></table></div>
        <div class="mk-more" id="mkMore"></div>
      </div>`;
    MK.built = true;
    $('#mkQ').addEventListener('input', (e) => { MK.q = e.target.value.trim().toLowerCase(); MK.n = 50; mkRender(); });
    mk.querySelector('.ap-seg').addEventListener('click', (e) => {
      const b = e.target.closest('[data-sort]'); if (!b) return;
      MK.sort = b.dataset.sort; MK.n = 50;
      mk.querySelectorAll('[data-sort]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      mkRender();
    });
    $('#mkMore').addEventListener('click', (e) => { if (e.target.closest('button')) { MK.n += 50; mkRender(); } });
    $('#mkBody').addEventListener('click', (e) => { if (e.target.closest('button')) return; const r = e.target.closest('tr[data-sym]'); if (r) openCoin(r.dataset.sym, r.dataset.kind === 'stock'); });
  }
  let mkRows = [];
  async function mkShow() {
    if (!MK.built) mkShell();
    try { await allCoins(); mkRender(); } catch { $('#mkBody').innerHTML = '<tr><td colspan="6" class="hm-wait">Couldn’t load coins. Check your internet connection.</td></tr>'; }
  }
  /* ---------- Stocks tab ---------- */
  const SK = { q: '', built: false, unS: null, id: 0 };
  const sk = $('#skApp');
  function skShell() {
    sk.innerHTML = `<div class="ap-head"><div><h1>Stocks</h1><p class="ap-sub">Popular stocks and funds you can buy on Coinbase, from $1 in part shares. Search for any other US stock below or at the top. Tap one for its chart.</p></div><span class="cl-mkt" id="skMkt"></span></div>
      <div class="ap-card">
        <div class="mk-tools">
          <label class="mk-q">${'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'}<input type="search" id="skQ" placeholder="Filter or search stocks, like Tesla" autocomplete="off" spellcheck="false" aria-label="Search stocks"></label>
        </div>
        <div class="hm-scroll"><table class="hm-table mk-table"><thead><tr><th class="hm-n">#</th><th>Stock</th><th class="num">Price</th><th class="num">Today</th><th class="num hm-vol">Traded today</th><th class="hm-go"><span class="tr-sr">Actions</span></th></tr></thead><tbody id="skBody"><tr><td colspan="6" class="hm-wait">Loading stocks…</td></tr></tbody></table></div>
        <div class="mk-more" id="skMore"></div>
      </div>`;
    SK.built = true;
    let t = 0;
    $('#skQ').addEventListener('input', (e) => { SK.q = e.target.value.trim().toLowerCase(); clearTimeout(t); t = setTimeout(skRender, 250); });
    $('#skBody').addEventListener('click', (e) => { if (e.target.closest('button')) return; const r = e.target.closest('tr[data-sym]'); if (r) openCoin(r.dataset.sym, true); });
  }
  function skShow() { if (!SK.built) skShell(); skRender(); }
  async function skRender() {
    const T = window.TDStocks, body = $('#skBody'), id = ++SK.id;
    if (!T || !T.ready) { body.innerHTML = '<tr><td colspan="6" class="hm-wait">Stock prices aren’t set up yet.</td></tr>'; return; }
    let list = T.popular();
    if (SK.q) {
      const q = SK.q, hit = list.filter((r) => r.s.toLowerCase().startsWith(q) || r.name.toLowerCase().includes(q));
      let more = []; try { more = await T.search(q); } catch {}
      if (id !== SK.id) return;
      const seen = new Set(hit.map((r) => r.s));
      list = [...hit, ...more.filter((r) => !seen.has(r.s))];
    }
    const row = (r, i) => { const k = T.get(r.s); return `<tr data-sym="${esc(r.s)}" data-kind="stock" tabindex="0">
      <td class="hm-n">${i + 1}</td><td><span class="hm-coin"><b>${esc(r.s)}</b><span>${esc(r.name)}</span></span></td>
      <td class="num"><span class="hm-px" data-mks="${esc(r.s)}">${k ? px(k.price) : '—'}</span></td><td class="num ${k && k.change >= 0 ? 'up' : 'dn'}" data-mksc="${esc(r.s)}">${k ? pct(k.change) : '—'}</td>
      <td class="num hm-vol">${k ? big(k.volume * k.price) : '—'}</td>
      <td class="hm-go"><span class="hm-acts"><button type="button" class="hm-btn" data-open="${esc(r.s)}" data-kind="stock">Trade</button></span></td></tr>`; };
    const draw = () => {
      if (id !== SK.id) return;
      body.innerHTML = list.length ? list.map(row).join('') : `<tr><td colspan="6" class="hm-wait">No stock matches “${esc(SK.q)}”.</td></tr>`;
      const k = list[0] && T.get(list[0].s), m = $('#skMkt');
      if (m && k) { m.textContent = T.hours(k); m.dataset.open = k.open ? '1' : '0'; }
      $('#skMore').innerHTML = '<span>Stock prices from Yahoo Finance, can be a little delayed. Practice is crypto only for now.</span>';
    };
    draw();
    if (SK.unS) SK.unS();
    SK.unS = list.length ? T.watch(list.slice(0, 25).map((r) => r.s)) : null;
    try { await T.quote(list.slice(0, 25).map((r) => r.s)); draw(); }
    catch (e) { if (id === SK.id) body.innerHTML = `<tr><td colspan="6" class="hm-wait">${esc(e.message)}</td></tr>`; }
  }
  function mkRender() {
    if (!ALL) return;
    let list = ALL.filter((r) => !MK.q || r.s.toLowerCase().includes(MK.q) || r.name.toLowerCase().includes(MK.q)).map((r) => ({ ...r, ...live(r), vol: r.vol }));
    if (MK.sort === 'up') list.sort((a, b) => b.ch - a.ch); else if (MK.sort === 'dn') list.sort((a, b) => a.ch - b.ch); else if (MK.sort === 'az') list.sort((a, b) => a.s.localeCompare(b.s)); else list.sort((a, b) => b.vol - a.vol);
    mkRows = list.slice(0, MK.n);
    $('#mkBody').innerHTML = mkRows.length ? mkRows.map((r, i) => `<tr data-sym="${esc(r.s)}" tabindex="0">
      <td class="hm-n">${i + 1}</td><td><span class="hm-coin"><b>${esc(r.s)}</b><span>${esc(r.name)}</span></span></td>
      <td class="num"><span class="hm-px" data-mkp="${esc(r.s)}">${px(r.p)}</span></td><td class="num ${r.ch >= 0 ? 'up' : 'dn'}" data-mkc="${esc(r.s)}">${pct(r.ch)}</td>
      <td class="num hm-vol">${big(r.vol)}</td>
      <td class="hm-go"><span class="hm-acts"><button type="button" class="hm-btn" data-open="${esc(r.s)}">Trade</button><button type="button" class="hm-btn ghost" data-practice="${esc(r.s)}">Practice</button></span></td></tr>`).join('')
      : `<tr><td colspan="6" class="hm-wait">No coin matches “${esc(MK.q)}”.</td></tr>`;
    $('#mkMore').innerHTML = list.length > MK.n ? `<button type="button" class="ap-btn ghost">Show more (${list.length - MK.n} more)</button>` : `<span>${list.length} coins</span>`;
    if (MK.unwatch) MK.unwatch();
    MK.unwatch = window.TDStream ? TDStream.watch(mkRows.map((r) => r.s + '-USD')) : null;
  }
  document.addEventListener('td:tab', (e) => {
    if (e.detail !== 'tab-markets' && MK.unwatch) { MK.unwatch(); MK.unwatch = null; }
    if (e.detail !== 'tab-stocks' && SK.unS) { SK.unS(); SK.unS = null; }
  });
  // fresh stock prices on the Markets list
  if (window.TDStocks) TDStocks.on((sym, k) => {
    if (root.dataset.tab !== 'tab-stocks') return;
    const pe = sk.querySelector(`[data-mks="${sym}"]`), ce = sk.querySelector(`[data-mksc="${sym}"]`);
    if (pe) pe.textContent = px(k.price);
    if (ce) { ce.textContent = pct(k.change); ce.className = 'num ' + (k.change >= 0 ? 'up' : 'dn'); }
  });

  /* ---------- Live ticks: repaint just the numbers that changed ---------- */
  let tapeDue = false;
  if (window.TDStream) TDStream.on((id, t) => {
    const s = id.replace(/-USD$/, '');
    if (root.dataset.tab === 'tab-home' && HM.list) { const r = HM.list.find((x) => x.s === s); if (r) homeRow(r, true); }
    if (root.dataset.tab === 'tab-markets') {
      const pe = mk.querySelector(`[data-mkp="${s}"]`), ce = mk.querySelector(`[data-mkc="${s}"]`);
      if (pe) { const old = pe.textContent, now = px(t.price); if (old !== now) { pe.textContent = now; pe.classList.remove('fl-up', 'fl-dn'); void pe.offsetWidth; pe.classList.add(parseFloat(old.replace(/[$,]/g, '')) < t.price ? 'fl-up' : 'fl-dn'); } }
      if (ce && t.open24 > 0) { const ch = (t.price / t.open24 - 1) * 100; ce.textContent = pct(ch); ce.className = 'num ' + (ch >= 0 ? 'up' : 'dn'); }
    }
    if (tapeEl && TAPE.some(([x]) => x === s) && !tapeDue) { tapeDue = true; setTimeout(() => { tapeDue = false; paintTape(tapeEl); }, 400); }
  });

  fromHash();

  /* ---------- Installable app ---------- */
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  /* "Get the app": installs Trade Desk to the phone's Home Screen (or the computer's dock) with its own icon. */
  let ask = null;
  const ua = navigator.userAgent;
  const iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const appBtns = () => document.querySelectorAll('[data-getapp]');
  const showBtns = () => { const on = !installed(); appBtns().forEach((b) => { b.hidden = !on; }); };
  showBtns();
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; showBtns(); });
  addEventListener('appinstalled', () => { ask = null; appBtns().forEach((b) => { b.hidden = true; }); if (dlg.open) dlg.close(); });
  const dlg = document.createElement('dialog');
  dlg.className = 'ac-dlg td-app-dlg';
  root.appendChild(dlg);
  const shareIco = '<svg class="td-app-ico" viewBox="0 0 24 24" aria-label="Share"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>';
  const dotsIco = '<svg class="td-app-ico" viewBox="0 0 24 24" aria-label="Menu"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg>';
  const plusIco = '<svg class="td-app-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  function steps() {
    if (ask) return `<button type="button" class="ac-go td-app-go" data-app="install">Install Trade Desk</button><p class="td-app-small">One tap. It adds the Trade Desk icon to your ${android ? 'Home Screen' : 'computer'}.</p>`;
    if (iOS) {
      const safari = !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
      return `<ol class="td-app-steps">
        <li><b>1</b><span>Tap the <em>Share</em> button ${shareIco} ${safari ? 'at the bottom of Safari (at the top on iPad)' : 'in your browser (at the top or bottom)'}.</span></li>
        <li><b>2</b><span>Scroll down and tap <em>Add to Home Screen</em> ${plusIco}</span></li>
        <li><b>3</b><span>Tap <em>Add</em>. Open Trade Desk from your Home Screen from now on.</span></li>
      </ol>${safari ? '' : '<p class="td-app-small">Don’t see it? Open this page in Safari and try again.</p>'}`;
    }
    if (android) return `<ol class="td-app-steps">
        <li><b>1</b><span>Tap the menu ${dotsIco} at the top right of Chrome.</span></li>
        <li><b>2</b><span>Tap <em>Install app</em> or <em>Add to Home screen</em>.</span></li>
        <li><b>3</b><span>Tap <em>Install</em>. Open Trade Desk from your Home Screen.</span></li>
      </ol>`;
    return `<ol class="td-app-steps">
        <li><b>1</b><span><em>Chrome or Edge:</em> click the install icon at the right end of the address bar, or the menu, then <em>Install Trade Desk</em>.</span></li>
        <li><b>2</b><span><em>Safari on Mac:</em> click <em>File</em>, then <em>Add to Dock</em>.</span></li>
        <li><b>3</b><span><em>On your phone:</em> open this same link there and tap <em>Get the app</em>.</span></li>
      </ol><button type="button" class="ac-btn ghost td-app-copy" data-app="copy">Copy link for your phone</button>`;
  }
  function openApp() {
    dlg.innerHTML = `<form method="dialog" class="ac-box">
      <button class="ac-x" value="no" aria-label="Close">×</button>
      <div class="td-app-head"><img src="img/icon-192.png" alt="" width="56" height="56"><div><h2>Get the Trade Desk app</h2><p class="ac-sub">Free. ${iOS || android ? 'Its own icon on your phone, full screen' : 'Its own icon and window on your computer'}, no app store needed.</p></div></div>
      ${steps()}
      <ul class="td-app-perks"><li>Opens in one tap, like any app</li><li>Price alerts and sold alerts${iOS ? ' (on iPhone they only work from the Home Screen app)' : ''}</li><li>Always the newest version, no updates to download</li></ul>
    </form>`;
    dlg.showModal();
  }
  dlg.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-app]');
    if (!b) return;
    if (b.dataset.app === 'install' && ask) { ask.prompt(); const r = await ask.userChoice.catch(() => ({})); ask = null; if (r && r.outcome === 'accepted') dlg.close(); else dlg.querySelector('.td-app-go')?.replaceWith(document.createRange().createContextualFragment(steps())); }
    if (b.dataset.app === 'copy') { try { await navigator.clipboard.writeText(location.origin + location.pathname); b.textContent = 'Link copied'; } catch { b.textContent = location.origin + location.pathname; } }
  });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-getapp]')) { e.preventDefault(); openApp(); } });
  if (wantApp && !installed()) openApp();
})();
