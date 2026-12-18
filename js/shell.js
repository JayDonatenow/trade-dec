/* Trade Desk web: tabs, the live price tape, the Home page's markets, and the phone tab bar. */
(() => {
  const root = document.querySelector('.tr');
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const px = (p) => (!(p > 0) ? '—' : '$' + (p >= 1000 ? p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : p >= 1 ? p.toFixed(p >= 100 ? 2 : 4) : p.toPrecision(4)));
  const big = (v) => (!(v > 0) ? '—' : v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : '$' + (v / 1e3).toFixed(0) + 'K');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Tabs: one panel at a time, kept in the address bar ---------- */
  const tabs = [...document.querySelectorAll('.tr-tabs a[data-tab]')];
  const panels = [...document.querySelectorAll('.tr-panel')];
  const dock = $('.up-dock');
  window.trShowTab = (id, scroll) => {
    const p = document.getElementById(id);
    if (!p || !p.classList.contains('tr-panel')) return;
    for (const x of panels) x.hidden = x !== p;
    for (const a of tabs) { const on = a.dataset.tab === id; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
    for (const b of dock.querySelectorAll('[data-go]')) b.classList.toggle('on', b.dataset.go === id);
    root.dataset.tab = id;
    if (location.hash.slice(1) !== id) { try { history.replaceState(null, '', id === 'tab-home' ? location.pathname : '#' + id); } catch {} }
    if (scroll) window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    if (id === 'tab-home') homeTick();
  };
  for (const a of tabs) a.addEventListener('click', (e) => { e.preventDefault(); trShowTab(a.dataset.tab, true); });
  dock.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) trShowTab(b.dataset.go, true); });
  root.addEventListener('click', (e) => {
    const g = e.target.closest('[data-goto]');
    if (!g) return;
    e.preventDefault();
    trShowTab(g.dataset.goto, true);
  });
  const fromHash = () => {
    const want = decodeURIComponent(location.hash.slice(1));
    const el = want && document.getElementById(want);
    const p = el && (el.classList.contains('tr-panel') ? el : el.closest('.tr-panel'));
    trShowTab(p ? p.id : 'tab-home', false);
  };
  addEventListener('hashchange', fromHash);

  /* ---------- Open a coin in Practice ---------- */
  async function practice(sym) {
    trShowTab('tab-practice', true);
    for (let i = 0; i < 40 && !window.PD; i++) await new Promise((r) => setTimeout(r, 100));
    if (window.PD) window.PD.setup({ sym, side: 'buy', type: 'market', focus: 'chart' });
  }

  /* ---------- Live price tape (same as the desk) ---------- */
  const TAPE = [['STRK', 'Starknet'], ['BTC', 'Bitcoin'], ['ETH', 'Ethereum'], ['SOL', 'Solana'], ['XRP', 'XRP'], ['DOGE', 'Dogecoin']];
  const tpGet = (id) => { const d = dash.data(id); return d && d.status === 'ok' ? d.data : null; };
  function tpRows() {
    const books = (tpGet('pd_bba') || {}).pricebooks || [];
    return TAPE.map(([s, name]) => {
      const b = books.find((x) => x.product_id === s + '-USD');
      const bid = b && b.bids && b.bids[0] ? +b.bids[0].price : NaN, ask = b && b.asks && b.asks[0] ? +b.asks[0].price : NaN;
      const list = ((tpGet('pd_day_' + s) || {}).candles || []).map((c) => ({ t: +c.start * 1000, o: +c.open, h: +c.high, l: +c.low, c: +c.close })).filter((c) => c.c > 0).sort((a, z) => a.t - z.t);
      const last = list.length ? list[list.length - 1].c : NaN;
      const p = bid > 0 && ask > 0 ? (bid + ask) / 2 : last;
      const since = Date.now() - 864e5, ref = (list.find((c) => c.t >= since) || list[0] || {}).o;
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
  const tpLast = {};
  dash.draw('tape', {
    mount(el) {
      el.innerHTML = '<div class="tp-lbl"><span class="tr-live" aria-hidden="true"></span>Markets · 24h</div><div class="tp-win"><div class="tp-run"></div></div>';
      setInterval(() => { if (!document.hidden && root.dataset.tab === 'tab-home') dash.refresh('pd_bba'); }, 5000);
      setInterval(() => { if (!document.hidden) for (const [s] of TAPE) dash.refresh('pd_day_' + s); }, 300000);
      el.addEventListener('click', (e) => { const i = e.target.closest('[data-tp]'); if (i) practice(i.dataset.tp); });
      return {};
    },
    update(el) {
      const run = el.querySelector('.tp-run');
      const rows = tpRows();
      if (!rows.some((r) => r.px > 0)) {
        const st = (dash.data('pd_bba') || {}).status;
        run.innerHTML = `<span class="tp-wait">${st === 'error' ? 'Live prices didn’t load. Check your internet connection.' : 'Loading live prices…'}</span>`;
        return;
      }
      if (!run.querySelector('.tp-set')) {
        const one = rows.map((r) => `<span class="tp-i" data-tp="${r.s}" title="Practice ${esc(r.name)}"></span>`).join('');
        run.innerHTML = `<div class="tp-set">${one}</div><div class="tp-set" aria-hidden="true">${one}</div>`;
      }
      for (const r of rows) {
        const prev = tpLast[r.s], dir = prev > 0 && r.px > 0 && r.px !== prev ? (r.px > prev ? 'fl-up' : 'fl-dn') : '';
        tpLast[r.s] = r.px;
        const up = r.ch == null || r.ch >= 0;
        const pct = r.ch == null ? '' : `<em class="${up ? 'up' : 'dn'}">${up ? '▲' : '▼'} ${Math.abs(r.ch * 100).toFixed(2)}%</em>`;
        for (const n of run.querySelectorAll(`[data-tp="${r.s}"]`)) {
          n.innerHTML = `<b>${r.s}</b><span class="tp-px">${px(r.px)}</span>${pct}${spark(r.line, up)}`;
          if (dir) { n.classList.remove('fl-up', 'fl-dn'); void n.offsetWidth; n.classList.add(dir); }
        }
      }
    },
  });

  /* ---------- Home: the most traded coins right now ---------- */
  const HM = { list: null, spark: {}, sparkAt: 0, err: '', last: {} };
  const body = $('#hmBody');
  const updated = $('#hmUpdated');
  async function loadList() {
    const r = await TDWeb.callTool('Coinbase', 'coinbase_products_list', { product_type: 'SPOT', limit: 1000 });
    return (r.products || [])
      .filter((p) => p.quote_currency_id === 'USD' && p.status === 'online' && !p.trading_disabled && +p.price > 0 && !/^(USDC|USDT|DAI|PYUSD|EURC|GUSD)$/.test(p.base_currency_id))
      .map((p) => ({ s: p.base_currency_id, name: p.base_name || p.base_currency_id, p: +p.price, ch: +p.price_percentage_change_24h, vol: (+p.volume_24h || 0) * +p.price }))
      .sort((a, b) => b.vol - a.vol)
      .slice(0, 12);
  }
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
    body.innerHTML = HM.list.map((r, i) => {
      const s = HM.spark[r.s] || [];
      const ref = s.length ? s[0].o : NaN;
      const ch = ref > 0 ? (r.p / ref - 1) * 100 : r.ch;
      const up = !(ch < 0);
      const line = s.length ? s.map((c, j, a) => (j === a.length - 1 ? { ...c, h: Math.max(c.h, r.p), l: Math.min(c.l, r.p), c: r.p } : c)) : [];
      const prev = HM.last[r.s], fl = prev > 0 && prev !== r.p ? (r.p > prev ? ' fl-up' : ' fl-dn') : '';
      HM.last[r.s] = r.p;
      return `<tr data-sym="${esc(r.s)}" tabindex="0" aria-label="Practice ${esc(r.name)}">
        <td class="hm-n">${i + 1}</td>
        <td><span class="hm-coin"><b>${esc(r.s)}</b><span>${esc(r.name)}</span></span></td>
        <td class="num"><span class="hm-px${fl}">${px(r.p)}</span></td>
        <td class="num ${up ? 'up' : 'dn'}">${isFinite(ch) ? (up ? '+' : '−') + Math.abs(ch).toFixed(2) + '%' : '—'}</td>
        <td class="hm-sp">${spark(line, up, 120, 32, 'hm-cs tp-cs')}</td>
        <td class="num hm-vol">${big(r.vol)}</td>
        <td class="hm-go"><button type="button" class="hm-btn" data-sym="${esc(r.s)}">Practice</button></td>
      </tr>`;
    }).join('');
    updated.textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  }
  let busy = false;
  async function homeTick() {
    if (busy || document.hidden || root.dataset.tab !== 'tab-home') return;
    busy = true;
    try {
      if (!HM.list) { HM.list = await loadList(); renderHome(); }
      if (Date.now() - HM.sparkAt > 300e3) await loadSparks(HM.list);
      await loadPrices(HM.list);
      HM.err = '';
    } catch (err) {
      HM.err = 'Live prices didn’t load. Check your internet connection; this retries by itself.';
    }
    busy = false;
    renderHome();
  }
  body.addEventListener('click', (e) => { const r = e.target.closest('[data-sym]'); if (r) practice(r.dataset.sym); });
  body.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-sym]')) { e.preventDefault(); practice(e.target.dataset.sym); } });
  setInterval(homeTick, 5000);
  document.addEventListener('visibilitychange', homeTick);
  fromHash();

  /* ---------- Installable app ---------- */
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  let ask = null;
  const inst = $('#hmInstall');
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; inst.hidden = false; });
  inst.addEventListener('click', async () => { if (!ask) return; ask.prompt(); await ask.userChoice.catch(() => {}); ask = null; inst.hidden = true; });
})();
