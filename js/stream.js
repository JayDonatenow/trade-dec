/* Trade Desk: live prices, tick by tick, from Coinbase's public market feed.
   One WebSocket for the whole page. Anything can ask to watch a coin and hear every price change.
   If the feed drops, it reconnects by itself; until then the page keeps its regular price checks. */
(() => {
  const URL = 'wss://ws-feed.exchange.coinbase.com';
  const ticks = new Map();      // product_id -> { price, bid, ask, open24, high24, low24, vol24, t }
  const want = new Map();       // product_id -> number of watchers
  const subs = new Set();       // listeners (product_id, tick)
  let ws = null, ready = false, retry = 0, timer = null, flush = null, sent = new Set();

  function connect() {
    if (ws || document.hidden && !want.size) return;
    try { ws = new WebSocket(URL); } catch { schedule(); return; }
    ws.onopen = () => { ready = true; retry = 0; sent = new Set(); sync(); };
    ws.onmessage = (m) => {
      let d; try { d = JSON.parse(m.data); } catch { return; }
      if (d.type !== 'ticker' || !d.product_id) return;
      const t = {
        price: +d.price, bid: +d.best_bid, ask: +d.best_ask, open24: +d.open_24h,
        high24: +d.high_24h, low24: +d.low_24h, vol24: +d.volume_24h, size: +d.last_size || 0,
        t: Date.parse(d.time) || Date.now(),
      };
      if (!(t.price > 0)) return;
      ticks.set(d.product_id, t);
      for (const fn of subs) { try { fn(d.product_id, t); } catch {} }
    };
    ws.onclose = () => { ws = null; ready = false; schedule(); };
    ws.onerror = () => { try { ws.close(); } catch {} };
  }
  function schedule() {
    clearTimeout(timer);
    retry = Math.min(retry + 1, 6);
    timer = setTimeout(connect, 1000 * 2 ** retry);
  }
  // tell the feed about added / removed coins (batched)
  function sync() {
    clearTimeout(flush);
    flush = setTimeout(() => {
      if (!ready || !ws) { connect(); return; }
      const now = new Set([...want.keys()]);
      const add = [...now].filter((p) => !sent.has(p)), drop = [...sent].filter((p) => !now.has(p));
      if (add.length) ws.send(JSON.stringify({ type: 'subscribe', channels: [{ name: 'ticker', product_ids: add }] }));
      if (drop.length) ws.send(JSON.stringify({ type: 'unsubscribe', channels: [{ name: 'ticker', product_ids: drop }] }));
      sent = now;
    }, 60);
  }

  window.TDStream = {
    // watch(['BTC-USD', ...]) -> call the returned function to stop watching
    watch(ids) {
      const list = [...new Set((ids || []).filter((x) => /^[A-Z0-9]{1,15}-[A-Z]{2,5}$/.test(x)))];
      for (const id of list) want.set(id, (want.get(id) || 0) + 1);
      sync();
      let done = false;
      return () => {
        if (done) return; done = true;
        for (const id of list) { const n = (want.get(id) || 1) - 1; n > 0 ? want.set(id, n) : want.delete(id); }
        sync();
      };
    },
    on(fn) { subs.add(fn); return () => subs.delete(fn); },
    get(id, maxAge = 60000) { const t = ticks.get(id); return t && Date.now() - t.t < maxAge ? t : null; },
    live: () => ready,
  };
  // the feed sleeps while the page is hidden for a long time; wake it when the page comes back
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !ws) { retry = 0; connect(); } });
})();
