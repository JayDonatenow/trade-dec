/* Trade Desk web runtime.
   Gives the Practice and School code the same small API they used inside Claude
   (dash.data / params / setParams / refresh / draw, and claude.use('mcp')),
   but answers every question from Coinbase's free public market data.
   No login, no keys, nothing sent anywhere but api.exchange.coinbase.com. Read-only. */
(() => {
  // Coinbase Exchange public market data: free, no key, and open to any website.
  const API = 'https://api.exchange.coinbase.com';
  const GRAN = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '6h': 21600, '1d': 86400 };
  const ID = /^[A-Z0-9]{1,15}-(USD|USDC)$/;

  async function get(path, q = {}) {
    const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== '' && v !== null)).toString();
    const r = await fetch(`${API}${path}${qs ? '?' + qs : ''}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`Coinbase answered ${r.status}`);
    return r.json();
  }
  const secs = (v) => (v == null || v === '' ? NaN : /^\d+$/.test(String(v)) ? +v : Math.floor(Date.parse(v) / 1000));
  const iso = (t) => new Date(t * 1000).toISOString();
  const lvl = (rows, n) => (rows || []).slice(0, n).map(([price, size]) => ({ price: String(price), size: String(size) }));
  const book = (id, x, n) => ({ product_id: id, bids: lvl(x.bids, n), asks: lvl(x.asks, n), time: x.time || new Date().toISOString() });

  /* Coin names and 24-hour figures for every market, shared by the lists. */
  let NAMES = null, STATS = null;
  const names = () => (NAMES = NAMES || get('/currencies').then((a) => Object.fromEntries(a.map((c) => [c.id, c.name]))).catch(() => { NAMES = null; return {}; }));
  function stats() {
    if (!STATS || Date.now() - STATS.t > 60e3) STATS = { t: Date.now(), p: get('/products/stats').catch((err) => { STATS = null; throw err; }) };
    return STATS.p;
  }
  function asProduct(p, st, nm) {
    const d = (st && st.stats_24hour) || {}, last = +d.last, open = +d.open;
    return {
      product_id: p.id, product_type: 'SPOT', base_currency_id: p.base_currency, quote_currency_id: p.quote_currency,
      base_name: nm[p.base_currency] || p.base_currency, display_name: p.display_name,
      price: last > 0 ? String(last) : '', price_percentage_change_24h: last > 0 && open > 0 ? String((last / open - 1) * 100) : '',
      volume_24h: d.volume || '', status: p.status, trading_disabled: !!p.trading_disabled,
      base_increment: p.base_increment, quote_increment: p.quote_increment, quote_min_size: p.min_market_funds,
    };
  }

  /* The read-only Coinbase questions the pages ask, answered in the same shape as before. */
  const TOOLS = {
    async coinbase_products_best_bid_ask({ product_ids = [] }) {
      const ids = product_ids.filter((p) => ID.test(p)).slice(0, 40);
      const books = await Promise.all(ids.map((id) => get(`/products/${id}/ticker`).then((t) => ({
        product_id: id, bids: [{ price: String(t.bid), size: '0' }], asks: [{ price: String(t.ask), size: '0' }], time: t.time,
      })).catch(() => null)));
      const ok = books.filter(Boolean);
      if (ids.length && !ok.length) throw new Error('no prices');
      return { pricebooks: ok };
    },
    async coinbase_products_book({ product_id, limit = 12 }) {
      if (!ID.test(product_id)) throw new Error('unknown market');
      const n = Math.min(+limit || 12, 100);
      const x = await get(`/products/${product_id}/book`, { level: 2 });
      const pb = book(product_id, x, n), b = +(pb.bids[0] || {}).price, a = +(pb.asks[0] || {}).price;
      return { pricebook: pb, mid_market: b > 0 && a > 0 ? String((a + b) / 2) : '', spread_absolute: b > 0 && a > 0 ? String(a - b) : '' };
    },
    async coinbase_products_ticker({ product_id, limit = 30 }) {
      if (!ID.test(product_id)) throw new Error('unknown market');
      const [tr, tk] = await Promise.all([get(`/products/${product_id}/trades`, { limit: Math.min(+limit || 30, 100) }), get(`/products/${product_id}/ticker`)]);
      // Exchange data names the resting (maker) side; flip it so a "BUY" means someone bought at the ask
      const trades = tr.map((t) => ({ trade_id: String(t.trade_id), product_id, price: t.price, size: t.size, time: t.time, side: t.side === 'buy' ? 'SELL' : 'BUY' }));
      return { trades, best_bid: String(tk.bid), best_ask: String(tk.ask) };
    },
    async coinbase_products_candles({ product_id, granularity = '1h', limit = 300, start, end }) {
      if (!ID.test(product_id)) throw new Error('unknown market');
      const g = GRAN[granularity] || 3600, n = Math.min(+limit || 300, 300);
      let e = secs(end), s = secs(start);
      if (!(e > 0)) e = Math.floor(Date.now() / 1000);
      if (!(s > 0)) s = e - g * n;
      const rows = await get(`/products/${product_id}/candles`, { granularity: g, start: iso(s), end: iso(e) });
      const candles = rows.slice(0, n).map(([t, lo, hi, op, cl, vol]) => ({ start: String(t), low: String(lo), high: String(hi), open: String(op), close: String(cl), volume: String(vol) }));
      return { candles };
    },
    async coinbase_products_get({ product_id }) {
      if (!ID.test(product_id)) throw new Error('unknown market');
      const [p, st, nm] = await Promise.all([get(`/products/${product_id}`), get(`/products/${product_id}/stats`), names()]);
      return asProduct(p, { stats_24hour: st }, nm);
    },
    async coinbase_products_list({ product_type = 'SPOT', limit = 250, cursor }) {
      if (product_type !== 'SPOT') return { products: [], num_products: 0, has_next: false, cursor: '' };
      const key = 'list:SPOT';
      if (!LIST[key] || Date.now() - LIST[key].t > 60e3) {
        LIST[key] = { t: Date.now(), p: Promise.all([get('/products'), stats(), names()]).then(([ps, st, nm]) => ps.map((p) => asProduct(p, st[p.id], nm))) };
      }
      let all;
      try { all = await LIST[key].p; } catch (err) { delete LIST[key]; throw err; }
      const from = +cursor || 0, n = Math.max(1, Math.min(+limit || 250, 1000));
      return { products: all.slice(from, from + n), num_products: all.length, has_next: from + n < all.length, cursor: from + n < all.length ? String(from + n) : '' };
    },
  };
  const LIST = {};
  async function callTool(server, tool, args = {}) {
    const f = TOOLS[tool];
    if (!f) throw new Error(`${tool} isn’t available on the web version`);
    return f(args || {});
  }

  /* ---------- Datasets: the same names and settings the desk used ---------- */
  const COIN = { pattern: /^[A-Z0-9]{1,15}-USD$/ };
  const TIME = { pattern: /^20\d{2}-[01]\d-[0-3]\dT[0-2]\d:[0-5]\d:[0-5]\dZ$/ };
  const DS = {
    pd_bba: { tool: 'coinbase_products_best_bid_ask', args: { product_ids: ['STRK-USD', 'BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD', 'DOGE-USD'] } },
    pd_book: { tool: 'coinbase_products_book', args: { product_id: '{{pd_coin}}', limit: 12 }, rules: { pd_coin: COIN } },
    pd_ticker: { tool: 'coinbase_products_ticker', args: { product_id: '{{pd_coin}}', limit: 30 }, rules: { pd_coin: COIN } },
    pd_candles: { tool: 'coinbase_products_candles', args: { product_id: '{{pd_coin}}', granularity: '{{pd_tf}}', limit: 300 }, rules: { pd_coin: COIN, pd_tf: { enum: ['1m', '5m', '15m', '1h', '6h', '1d'] } } },
    pd_replay: { tool: 'coinbase_products_candles', args: { product_id: '{{pd_coin}}', granularity: '5m', start: '{{rp_start}}', end: '{{rp_end}}', limit: 300 }, rules: { pd_coin: COIN, rp_start: TIME, rp_end: TIME } },
  };
  for (const s of ['STRK', 'BTC', 'ETH', 'SOL', 'XRP', 'DOGE']) DS['pd_day_' + s] = { tool: 'coinbase_products_candles', args: { product_id: s + '-USD', granularity: '1h', limit: 30 } };

  const params = { pd_coin: 'STRK-USD', pd_tf: '5m' };
  const state = {}; // id -> { status, data, busy, again, key }
  const fill = (v) => (typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, k) => params[k] ?? '') : Array.isArray(v) ? v.map(fill) : v);
  function argsFor(id) {
    const d = DS[id];
    for (const [k, r] of Object.entries(d.rules || {})) {
      const v = params[k];
      if (v == null || (r.pattern && !r.pattern.test(v)) || (r.enum && !r.enum.includes(v))) return null;
    }
    return Object.fromEntries(Object.entries(d.args).map(([k, v]) => [k, fill(v)]));
  }
  function load(id) {
    if (!DS[id]) return;
    const s = state[id] || (state[id] = { status: 'loading', data: null });
    const args = argsFor(id);
    if (!args) { if (!s.data) s.status = 'loading'; return; }
    if (s.busy) { s.again = true; return; }
    s.busy = true;
    const key = JSON.stringify(args);
    TOOLS[DS[id].tool](args).then((data) => {
      // a coin switch while this was in flight: drop the old answer
      if (JSON.stringify(argsFor(id)) !== key) return;
      s.status = 'ok'; s.data = data; s.key = key; s.err = null;
    }).catch((err) => {
      s.err = String(err && err.message || err);
      if (!s.data) s.status = 'error';
    }).finally(() => {
      s.busy = false; changed();
      if (s.again) { s.again = false; load(id); }
    });
  }

  /* ---------- Drawing: mount each [data-draw] once, update when data changes ---------- */
  const draws = {}; // name -> { def, made: Map(el -> made) }
  let queued = false;
  function changed() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      for (const [name, d] of Object.entries(draws)) {
        for (const el of document.querySelectorAll(`[data-draw="${name}"]`)) {
          const made = d.made.get(el);
          try { if (typeof d.def === 'function') d.def(el); else if (d.def.update) d.def.update(el, made); } catch (err) { console.error(name, err); }
        }
      }
    });
  }
  function draw(name, def) {
    const d = draws[name] = { def, made: new Map() };
    const mount = () => {
      for (const el of document.querySelectorAll(`[data-draw="${name}"]`)) {
        if (d.made.has(el)) continue;
        let made = null;
        try { made = typeof def === 'function' ? def(el) : def.mount ? def.mount(el) : null; } catch (err) { console.error(name, err); }
        d.made.set(el, made);
      }
      changed();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
  }

  window.dash = {
    data(id) {
      if (!DS[id]) return { status: 'missing', data: null };
      if (!state[id]) load(id);
      const s = state[id];
      return { status: s.status, data: s.data };
    },
    params: () => ({ ...params }),
    setParams(ch = {}) {
      const keys = Object.keys(ch).filter((k) => params[k] !== ch[k]);
      if (!keys.length) return;
      Object.assign(params, ch);
      for (const [id, d] of Object.entries(DS)) if (state[id] && JSON.stringify(d.args).match(new RegExp(keys.map((k) => `\\{\\{${k}\\}\\}`).join('|')))) load(id);
      changed();
    },
    refresh(id) { if (DS[id]) load(id); },
    draw,
    setLink(id) { try { history.replaceState(null, '', '#' + id); } catch {} },
    calc() {},
  };

  /* claude.use('mcp') stand-in, so the "All markets" list and coin pages still work. */
  const mcp = { callTool: (server, tool, args) => callTool(server, tool, args) };
  window.claude = { use: async (what) => (what === 'mcp' ? mcp : null) };
  window.TDWeb = { callTool, api: API };
})();
