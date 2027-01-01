/* Trade Desk stocks: prices, charts and search for stocks (SpaceX, Tesla, Apple…).
   The data comes through the "stocks" Supabase function (supabase/functions/stocks), because
   Coinbase's free public market data only covers crypto. Trading a stock still goes to Coinbase.
   Without that function deployed, stocks show "Stock prices aren't set up yet" and crypto works as before. */
(() => {
  const C = window.TD_CONFIG || {};
  const BASE = C.supabaseUrl ? C.supabaseUrl.replace(/\/$/, '') + '/functions/v1/stocks' : '';
  const HDR = C.supabaseAnonKey ? { apikey: C.supabaseAnonKey, Authorization: 'Bearer ' + C.supabaseAnonKey } : {};
  // well-known stocks and funds for the Markets list (Coinbase lists thousands more: search finds them)
  const POPULAR = [
    ['SPCX', 'SpaceX'], ['TSLA', 'Tesla'], ['NVDA', 'Nvidia'], ['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['AMZN', 'Amazon'],
    ['GOOGL', 'Alphabet (Google)'], ['META', 'Meta'], ['AMD', 'AMD'], ['PLTR', 'Palantir'], ['COIN', 'Coinbase'], ['HOOD', 'Robinhood'],
    ['MSTR', 'Strategy'], ['NFLX', 'Netflix'], ['AVGO', 'Broadcom'], ['RKLB', 'Rocket Lab'], ['SPY', 'S&P 500 fund (SPY)'], ['QQQ', 'Nasdaq 100 fund (QQQ)'],
  ];
  const known = new Map(POPULAR);
  try { for (const [s, n] of JSON.parse(localStorage.getItem('td-stocks') || '[]')) if (!known.has(s)) known.set(s, n); } catch {}
  const remember = (s, n) => {
    if (!s || known.get(s) === n) return;
    known.set(s, n || s);
    try { localStorage.setItem('td-stocks', JSON.stringify([...known].filter(([x]) => !POPULAR.some(([p]) => p === x)).slice(-60))); } catch {}
  };
  const Q = {};          // latest quote per symbol
  const listeners = new Set();

  async function get(params) {
    if (!BASE) throw new Error('Stock prices aren’t set up yet.');
    const r = await fetch(BASE + '?' + new URLSearchParams(params), { headers: HDR });
    let j = null; try { j = await r.json(); } catch {}
    if (r.status === 404) throw new Error('Stock prices aren’t set up yet.');
    if (!r.ok) throw new Error((j && j.error) || 'Stock data is unavailable right now.');
    return j;
  }
  async function quote(syms) {
    const list = [...new Set(syms.map((s) => String(s).toUpperCase()))].filter(Boolean);
    const out = {};
    for (let i = 0; i < list.length; i += 25) {
      const j = await get({ q: 'quote', s: list.slice(i, i + 25).join(',') });
      for (const x of j.quotes || []) {
        if (x.error || !(x.price > 0)) continue;
        Q[x.symbol] = { ...x, at: Date.now() }; out[x.symbol] = Q[x.symbol];
        if (!known.has(x.symbol) && x.name) remember(x.symbol, x.name);
        for (const f of listeners) { try { f(x.symbol, Q[x.symbol]); } catch {} }
      }
    }
    return out;
  }
  async function chart(sym, tf) {
    const j = await get({ q: 'chart', s: sym, tf });
    return (j.candles || []).map((k) => ({ t: k.t * 1000, o: k.o, h: k.h, l: k.l, c: k.c, v: k.v }));
  }
  let sCache = new Map();
  async function search(text) {
    const k = text.trim().toLowerCase();
    if (!k) return [];
    if (sCache.has(k)) return sCache.get(k);
    const j = await get({ q: 'search', text: k });
    const res = (j.results || []).map((r) => ({ s: r.symbol, name: r.name, type: r.type, exchange: r.exchange }));
    if (sCache.size > 100) sCache = new Map();
    sCache.set(k, res);
    return res;
  }

  // watch a few symbols: fresh prices every 15 seconds while the page is open
  const watched = new Map();
  let timer = 0;
  function tick() {
    const syms = [...watched.keys()];
    if (!syms.length || document.hidden) return;
    quote(syms).catch(() => {});
  }
  function watch(syms) {
    const list = syms.map((s) => String(s).toUpperCase());
    for (const s of list) watched.set(s, (watched.get(s) || 0) + 1);
    if (!timer) timer = setInterval(tick, 15000);
    quote(list).catch(() => {});
    return () => {
      for (const s of list) { const n = (watched.get(s) || 1) - 1; n > 0 ? watched.set(s, n) : watched.delete(s); }
      if (!watched.size) { clearInterval(timer); timer = 0; }
    };
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

  // market hours in words, from the quote's open/close times (New York time, weekdays)
  function hours(q) {
    if (!q) return '';
    if (q.open) return 'Market open';
    const now = Date.now() / 1000;
    if (q.opens && q.opens > now) {
      const d = new Date(q.opens * 1000);
      return 'Market closed · opens ' + d.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    }
    return 'Market closed';
  }

  window.TDStocks = {
    ready: !!BASE,
    popular: () => POPULAR.map(([s, n]) => ({ s, name: n })),
    isStock: (s) => known.has(String(s).toUpperCase()),
    name: (s) => known.get(String(s).toUpperCase()) || '',
    remember, quote, chart, search, watch, hours,
    get: (s) => Q[String(s).toUpperCase()] || null,
    on: (f) => { listeners.add(f); return () => listeners.delete(f); },
  };
})();
