/* Trade Desk: real trading on your own Coinbase account.
   Home shows your account, what each trade is up or down, and your orders and fills.
   Trade shows a candle chart of any coin with your buy price, target and stop drawn on it,
   next to the order form.

   How it stays safe
   - You make an API key on Coinbase with View + Trade only. A key that can Transfer (move money out)
     is refused, so nothing here can ever withdraw or send your money.
   - The secret part of the key is turned into a locked browser key the moment you paste it: it can sign
     requests but can't be read back, not even by this page. It is kept on this device only, never sent
     anywhere, and removed when you log out or press Disconnect.
   - Every request is signed here, in your browser, with a token that works for that one address for
     2 minutes. The Trade Desk relay (supabase/functions/coinbase) only passes it on to Coinbase.
   - Every order is previewed first, with Coinbase's own fee estimate, and only placed when you press
     Confirm.

   Up / down numbers are worked out from your Coinbase fill history (average cost), and "if sold now"
   takes off Coinbase's estimated taker fee for your account. */
(() => {
  const A = window.TDAuth, C = window.TD_CONFIG || {};
  const root = document.querySelector('.tr');
  const homeEl = document.getElementById('lvHome'), tradeEl = document.getElementById('lvTrade');
  if (!root || !homeEl || !tradeEl) return;
  const sb = A && A.client;
  const RELAY = sb ? C.supabaseUrl.replace(/\/$/, '') + '/functions/v1/coinbase' : '';
  const BR = '/api/v3/brokerage';
  const CASH = new Set(['USD', 'USDC']);
  const GRAN = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '6h': 21600, '1d': 86400 };
  const TF_NAME = { '1m': '1 minute', '5m': '5 minutes', '15m': '15 minutes', '1h': '1 hour', '6h': '6 hours', '1d': '1 day' };
  const $ = (s) => root.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => { const n = parseFloat(String(v ?? '').replace(/[$,\s]/g, '')); return isFinite(n) ? n : NaN; };
  const usd = (v, d) => {
    const n = Number(v);
    if (!isFinite(n)) return '—';
    const a = Math.abs(n);
    const dec = d ?? (a === 0 || a >= 1 ? 2 : a >= 0.01 ? 4 : 6);
    return (n < 0 ? '−$' : '$') + a.toLocaleString('en-US', { minimumFractionDigits: Math.min(dec, 2), maximumFractionDigits: dec });
  };
  const signed = (v, d) => (!isFinite(v) ? '—' : (v > 0 ? '+' : '') + usd(v, d));
  const pctS = (v) => (!isFinite(v) ? '' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + '%');
  const tone = (v) => (!isFinite(v) || Math.abs(v) < 0.005 ? '' : v > 0 ? 'up' : 'dn');
  const qty = (v) => { const n = Number(v); if (!isFinite(n)) return '—'; return n.toLocaleString('en-US', { maximumFractionDigits: n >= 1000 ? 2 : n >= 1 ? 4 : 8 }); };
  const when = (t) => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
  const decimals = (inc) => { const s = String(inc || '0.01'); const i = s.indexOf('.'); if (i < 0) return 0; const t = s.slice(i + 1).replace(/0+$/, ''); return t.length; };
  // round to a product's step size (down for amounts, nearest for prices), as a plain string Coinbase accepts
  const step = (v, inc, mode = 'down') => {
    const d = decimals(inc), f = 10 ** d, st = num(inc) || 1 / f;
    let n = mode === 'down' ? Math.floor(v / st + 1e-9) * st : mode === 'up' ? Math.ceil(v / st - 1e-9) * st : Math.round(v / st) * st;
    n = Math.round(n * f) / f;
    return n.toFixed(d);
  };
  const store_ = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
  const read_ = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  // a coloured letter badge for a coin
  const icon = (c) => { let h = 0; for (const ch of String(c)) h = (h * 31 + ch.charCodeAt(0)) % 360; return `<i class="lv-ic" style="--h:${h}" aria-hidden="true">${esc(String(c).slice(0, 1))}</i>`; };

  const S = {
    uid: null, key: null, perms: null, accounts: [], prices: {}, products: {}, orders: [], fills: [], hist: [], histAt: 0, histErr: '',
    book: {}, fillPL: {}, moreOpen: new Set(), memo: {}, spark: {}, sparkAt: 0, fee: null, err: '', loaded: false, side: 'BUY', sellAll: false, unlock: false, view: 'loading',
    coin: (read_('td-coin') || 'BTC').replace(/[^A-Z0-9]/g, '') || 'BTC', tf: GRAN[read_('td-tf')] ? read_('td-tf') : '1h', names: {}, info: {}, hl: {}, stock: read_('td-kind') === 'stock',
  };
  // the symbol on the Trade screen is a stock (SpaceX, Tesla…) rather than a coin
  const stk = (c) => S.stock && c === S.coin;
  // for links to a symbol from orders and fills: a known stock that isn't also a coin
  const kindAttr = (c) => (window.TDStocks && TDStocks.isStock(c) && !S.names[c] ? ' data-kind="stock"' : '');
  const stkQ = (c) => (stk(c) && window.TDStocks ? TDStocks.get(c) : null);

  /* ---------- Key storage: a locked browser key in IndexedDB, one per Trade Desk login ---------- */
  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open('td-live', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('keys');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  async function store(mode, fn) {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction('keys', mode);
      const q = fn(tx.objectStore('keys'));
      tx.oncomplete = () => { db.close(); res(q && q.result); };
      tx.onerror = () => { db.close(); rej(tx.error); };
    });
  }
  const loadKey = (uid) => store('readonly', (s) => s.get(uid));
  const saveKey = (uid, v) => store('readwrite', (s) => s.put(v, uid));
  const dropKey = (uid) => store('readwrite', (s) => s.delete(uid));
  const dropAll = () => store('readwrite', (s) => s.clear());

  /* ---------- Reading a pasted Coinbase key ---------- */
  const enc = new TextEncoder();
  const b64d = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/=]/g, '')), (c) => c.charCodeAt(0));
  const b64u = (buf) => { let s = ''; for (const x of new Uint8Array(buf)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const hex = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
  const derLen = (n) => { if (n < 128) return [n]; const o = []; while (n) { o.unshift(n & 255); n >>= 8; } return [0x80 | o.length, ...o]; };
  const der = (tag, b) => cat(Uint8Array.from([tag, ...derLen(b.length)]), b);
  // Coinbase ECDSA keys come as "EC PRIVATE KEY" (SEC1); browsers want PKCS#8, so wrap it.
  const EC_P256 = hex('301306072a8648ce3d020106082a8648ce3d030107');
  const sec1ToPkcs8 = (sec1) => der(0x30, cat(hex('020100'), EC_P256, der(0x04, sec1)));
  const ED_PREFIX = hex('302e020100300506032b657004220420');
  // keeps only the key's letters (the BEGIN/END lines are put on their own lines first)
  const pemBody = (p) => p.split('\n').filter((l) => !/(BEGIN|END)\b/.test(l)).join('');
  // undoes what copying on a phone can do to text: invisible characters, curly quotes, long dashes, odd spaces
  const tidy = (t) => String(t || '').replace(/[\u200b-\u200d\u2060\ufeff]/g, '').replace(/[\u00a0\u2000-\u200a\u202f\u3000]/g, ' ').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\u2018\u2019\u201c\u201d]/g, '"').replace(/\r\n?/g, '\n');

  async function readKey(nameIn, secretIn) {
    let name = tidy(nameIn).trim(), secret = tidy(secretIn).trim();
    // the whole downloaded key file pasted into either box
    for (const t of [name, secret]) {
      if (t.startsWith('{')) { try { const j = JSON.parse(t); if (j.name || j.id) name = String(j.name || j.id); if (j.privateKey) secret = String(j.privateKey); } catch {} }
    }
    if (/PRIVATE KEY/.test(name) && !/PRIVATE KEY/.test(secret)) [name, secret] = [secret, name];
    secret = secret.replace(/\\n/g, '\n').trim();
    name = name.replace(/^\s*"?(name|id)"?\s*:\s*/i, '').replace(/[\s"',]/g, '');
    // the PEM's lines run together (some phones paste it as one line): put the BEGIN/END lines back on their own
    secret = secret.replace(/^"|",?$/g, '').replace(/-+\s*((?:BEGIN|END) [A-Z ]*?PRIVATE KEY)\s*-+/g, '\n-----$1-----\n').trim();
    if (!/^[A-Za-z0-9/_.-]{8,200}$/.test(name)) throw new Error('That key name doesn’t look right. It looks like organizations/…/apiKeys/… (or a long ID). Copy it again from Coinbase.');
    if (!secret) throw new Error('Paste the private key too.');
    const tries = [];
    if (/BEGIN EC PRIVATE KEY/.test(secret)) tries.push(['ES256', sec1ToPkcs8(b64d(pemBody(secret)))]);
    else if (/BEGIN PRIVATE KEY/.test(secret)) { const d = b64d(pemBody(secret)); tries.push(['ES256', d], ['EdDSA', d]); }
    else {
      let raw; try { raw = b64d(secret); } catch { raw = new Uint8Array(); }
      if (raw.length === 64 || raw.length === 32) tries.push(['EdDSA', cat(ED_PREFIX, raw.slice(0, 32))]);
    }
    if (!tries.length) throw new Error('That private key doesn’t look right. Copy the whole thing, including the BEGIN and END lines.');
    let lastErr;
    for (const [alg, pk8] of tries) {
      try {
        const key = await crypto.subtle.importKey('pkcs8', pk8, alg === 'ES256' ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'Ed25519' }, false, ['sign']);
        return { name, alg, key };
      } catch (e) { lastErr = e; }
    }
    if (tries.every(([a]) => a === 'EdDSA')) throw new Error('This browser can’t use that kind of key. Make a new key on Coinbase and choose ECDSA as the signature algorithm.');
    throw new Error('That private key couldn’t be read. Copy it again, including the BEGIN and END lines.'); void lastErr;
  }

  async function signFor(k, method, path) {
    const now = Math.floor(Date.now() / 1000);
    const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const head = { alg: k.alg, kid: k.name, nonce, typ: 'JWT' };
    const body = { sub: k.name, iss: 'cdp', nbf: now, exp: now + 120, uri: `${method} api.coinbase.com${path}` };
    if (k.alg === 'EdDSA') body.aud = ['cdp_service'];
    const input = b64u(enc.encode(JSON.stringify(head))) + '.' + b64u(enc.encode(JSON.stringify(body)));
    const sig = await crypto.subtle.sign(k.alg === 'ES256' ? { name: 'ECDSA', hash: 'SHA-256' } : { name: 'Ed25519' }, k.key, enc.encode(input));
    return input + '.' + b64u(sig);
  }

  /* ---------- Talking to Coinbase through the relay ---------- */


  const REASONS = {
    INSUFFICIENT_FUND: 'Not enough money available for this order.',
    INSUFFICIENT_FUNDS: 'Not enough money available for this order.',
    ORDER_SIZE_TOO_SMALL: 'That amount is below Coinbase’s minimum for this coin.',
    INVALID_SIZE_PRECISION: 'That amount has too many decimal places for this coin.',
    INVALID_PRICE_PRECISION: 'That price has too many decimal places for this coin.',
    INVALID_LIMIT_PRICE: 'That price isn’t allowed for this coin right now.',
    INVALID_STOP_PRICE: 'The stop price isn’t allowed. It must be below the current price.',
    INVALID_STOP_PRICE_DIRECTION: 'The stop price is on the wrong side of the current price.',
    INVALID_PRODUCT_ID: 'Coinbase doesn’t trade that pair.',
    UNSUPPORTED_ORDER_CONFIGURATION: 'Coinbase doesn’t allow this order type here.',
    ACCOUNT_NOT_TRADABLE: 'This coin can’t be traded from this account.',
    TARGET_ACCOUNT_NOT_TRADABLE: 'This key can’t trade that coin.',
    SOURCE_ACCOUNT_NOT_TRADABLE: 'This key can’t use that balance.',
    TRADING_DISABLED: 'Trading in this coin is paused on Coinbase.',
    INVALID_ORDER_CONFIG: 'The order details aren’t valid.',
    INVALID_LIMIT_PRICE_POST_ONLY: 'That price would fill right away.',
  };
  const plainReason = (code) => {
    const c = String(code || '').replace(/^(PREVIEW_|ORDER_ENTRY_)/, '').replace(/^UNKNOWN_FAILURE_REASON$/, '');
    if (!c) return '';
    return REASONS[c] || c.toLowerCase().replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase()) + '.';
  };
  function coinbaseMessage(data) {
    if (!data || typeof data !== 'object') return 'Coinbase said no.';
    const er = data.error_response || data;
    return plainReason(er.preview_failure_reason || er.new_order_failure_reason) || er.message || er.error_details || er.error || 'Coinbase said no.';
  }

  async function cb(method, path, { query = '', body } = {}) {
    if (!S.key) throw new Error('Connect your Coinbase first.');
    const { data } = await sb.auth.getSession();
    const session = data && data.session;
    if (!session) throw new Error('Log in to Trade Desk first.');
    const full = BR + path;
    let r;
    try {
      r = await fetch(RELAY, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + session.access_token, apikey: C.supabaseAnonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ method, path: full, query, body, jwt: await signFor(S.key, method, full) }),
      });
    } catch { throw Object.assign(new Error('Couldn’t reach the Trade Desk trading relay. Check your internet connection. If it keeps happening, the relay may not be set up yet.'), { relay: true }); }
    let j = {};
    try { j = await r.json(); } catch {}
    if (r.status === 404) throw Object.assign(new Error('The Trade Desk trading relay isn’t set up yet.'), { relay: true });
    if (!r.ok) throw new Error(j.error || j.message || `The trading relay answered ${r.status}.`);
    if (j.status === 401 && S.key && S.key.alg === 'EdDSA') throw Object.assign(new Error('Coinbase didn’t accept this Ed25519 key. Make a new key on Coinbase and, under Advanced settings, change the signature algorithm to ECDSA (Coinbase picks Ed25519 by default). Then paste the new key here.'), { auth: true });
    if (j.status === 401) throw Object.assign(new Error('Coinbase didn’t accept this key. Check that you copied the full key name and private key, that the key uses ECDSA, and that it hasn’t been deleted. If you set an IP allowlist on the key, remove it.'), { auth: true });
    if (j.status === 403) throw new Error('This key isn’t allowed to do that. Make sure it has View and Trade switched on.');
    if (j.status === 429) throw new Error('Coinbase says too many requests. Wait a few seconds and try again.');
    if (j.status >= 400) throw new Error(coinbaseMessage(j.data));
    return j.data;
  }

  async function product(id) {
    if (S.products[id]) return S.products[id];
    const p = await cb('GET', '/products/' + encodeURIComponent(id));
    return (S.products[id] = p);
  }

  /* ---------- Loading account data ---------- */
  async function loadAccounts() {
    const all = [];
    let cursor = '';
    for (let i = 0; i < 6; i++) {
      const d = await cb('GET', '/accounts', { query: 'limit=250' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '') });
      all.push(...(d.accounts || []));
      if (!d.has_next || !d.cursor) break;
      cursor = d.cursor;
    }
    S.accounts = all.map((a) => ({
      cur: a.currency,
      name: a.name,
      avail: num(a.available_balance && a.available_balance.value) || 0,
      hold: num(a.hold && a.hold.value) || 0,
    })).filter((a) => a.avail + a.hold > 0);
  }
  const holdings = () => S.accounts.filter((a) => !CASH.has(a.cur));
  const cash = (cur) => S.accounts.filter((a) => (cur ? a.cur === cur : CASH.has(a.cur))).reduce((n, a) => n + a.avail, 0);
  const cashHeld = () => S.accounts.filter((a) => CASH.has(a.cur)).reduce((n, a) => n + a.hold, 0);

  async function loadPrices(extra = []) {
    const ids = [...new Set([...holdings().map((a) => a.cur + '-USD'), ...extra])].slice(0, 100);
    if (!ids.length) return;
    const d = await cb('GET', '/best_bid_ask', { query: ids.map((i) => 'product_ids=' + encodeURIComponent(i)).join('&') });
    for (const p of d.pricebooks || []) {
      const bid = num(p.bids && p.bids[0] && p.bids[0].price), ask = num(p.asks && p.asks[0] && p.asks[0].price);
      S.prices[p.product_id] = { bid, ask, t: Date.now() };
    }
  }
  async function loadOrders() {
    const d = await cb('GET', '/orders/historical/batch', { query: 'order_status=OPEN&limit=50' });
    S.orders = d.orders || [];
  }
  async function loadFills() {
    const d = await cb('GET', '/orders/historical/fills', { query: 'limit=25' });
    S.fills = d.fills || [];
  }
  // the whole fill history (up to 2,000 fills), for average cost and closed-trade results
  async function loadHistory() {
    const all = [];
    let cursor = '';
    try {
      for (let i = 0; i < 8; i++) {
        const d = await cb('GET', '/orders/historical/fills', { query: 'limit=250' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '') });
        all.push(...(d.fills || []));
        if (!d.cursor || !(d.fills || []).length) break;
        cursor = d.cursor;
      }
      S.hist = all; S.histAt = Date.now(); S.histErr = '';
      S.book = book();
    } catch (e) { S.histErr = e.message; S.histAt = Date.now() - 240000; }
  }
  async function loadFee() {
    try { const d = await cb('GET', '/transaction_summary'); S.fee = d.fee_tier || null; } catch {}
  }
  const feeRate = () => { const r = num(S.fee && S.fee.taker_fee_rate); return isFinite(r) && r >= 0 && r < 0.1 ? r : 0.012; };

  /* ---------- Up / down: average cost from your fills ---------- */
  function book() {
    const by = {};
    S.fillPL = {};
    const list = [...S.hist].sort((a, b) => Date.parse(a.trade_time) - Date.parse(b.trade_time));
    for (const f of list) {
      const [base, quote] = String(f.product_id || '').split('-');
      if (!base || !CASH.has(quote)) continue;
      const size = num(f.size), price = num(f.price), fee = num(f.commission) || 0;
      if (!(size > 0) || !(price > 0)) continue;
      const coins = f.size_in_quote ? size / price : size, value = f.size_in_quote ? size : size * price;
      const b = by[base] || (by[base] = { qty: 0, cost: 0, fees: 0, closedFees: 0, realized: 0, buys: 0, sells: 0, closedSells: 0, first: null, last: null, lot: [], lotSold: 0 });
      b.last = f.trade_time; if (!b.first) b.first = f.trade_time;
      if (f.side === 'BUY') { b.qty += coins; b.cost += value + fee; b.fees += fee; b.buys++; b.lot.push({ t: f.trade_time, coins, price, value, fee }); continue; }
      if (f.side !== 'SELL') continue;
      b.sells++;
      if (b.qty <= 1e-12) continue; // sold coins with no buy in the history: cost unknown, left out
      const part = Math.min(coins, b.qty), avg = b.cost / b.qty, out = avg * part, got = (value - fee) * (part / coins);
      b.realized += got - out; b.closedSells++;
      S.fillPL[f.trade_id || f.entry_id] = got - out;
      b.closedFees += b.fees * (part / b.qty) + fee * (part / coins);
      b.fees -= b.fees * (part / b.qty); b.lotSold += part;
      b.qty -= part; b.cost -= out;
      if (b.qty < 1e-12) { b.qty = 0; b.cost = 0; b.fees = 0; b.lot = []; b.lotSold = 0; }
    }
    return by;
  }

  // the live sell price: the price feed when it's fresh, otherwise the last Coinbase quote
  function bidOf(c) {
    const t = window.TDStream && TDStream.get(c + '-USD', 90000);
    if (t && t.bid > 0) return t.bid;
    const p = S.prices[c + '-USD'];
    if (p && isFinite(p.bid)) return p.bid;
    const q = stkQ(c); if (q) return q.price;
    return t ? t.price : NaN;
  }
  function askOf(c) {
    const t = window.TDStream && TDStream.get(c + '-USD', 90000);
    if (t && t.ask > 0) return t.ask;
    const p = S.prices[c + '-USD'];
    if (p && isFinite(p.ask)) return p.ask;
    const q = stkQ(c); return q ? q.price : NaN;
  }
  function chOf(c) {
    const t = window.TDStream && TDStream.get(c + '-USD', 300000);
    if (t && t.open24 > 0) return (t.price / t.open24 - 1) * 100;
    const q = stkQ(c); if (q && isFinite(q.change)) return q.change;
    const i = S.info[c];
    return i ? i.ch : NaN;
  }

  function planOf(o, avg, fr) {
    const cfg = o.order_configuration || {}, k = Object.keys(cfg)[0] || '', c = cfg[k] || {};
    const base = num(c.base_size);
    if (o.side !== 'SELL' || !(base > 0)) return null;
    const at = (p) => (isFinite(avg) && p > 0 ? base * p * (1 - fr) - base * avg : NaN);
    if (k.startsWith('trigger_bracket')) { const t = num(c.limit_price), s = num(c.stop_trigger_price); return { kind: 'bracket', id: o.order_id, base, target: t, stop: s, atT: at(t), atS: at(s) }; }
    if (k.startsWith('stop_limit')) { const s = num(c.stop_price); return { kind: 'stop', id: o.order_id, base, stop: s, atS: at(num(c.limit_price) || s) }; }
    if (k.startsWith('limit')) { const t = num(c.limit_price); return { kind: 'limit', id: o.order_id, base, target: t, atT: at(t) }; }
    return null;
  }

  function position(a) {
    const fr = feeRate(), c = a.cur, amt = a.avail + a.hold, bid = bidOf(c), worth = amt * bid, b = S.book[c];
    let known = 0, cost = NaN, avg = NaN, buyFee = NaN;
    if (b && b.qty > 0) { avg = b.cost / b.qty; known = Math.min(amt, b.qty); cost = avg * known; buyFee = b.fees * (known / b.qty); }
    const net = known * bid * (1 - fr);
    const pl = known > 0 && isFinite(bid) ? net - cost : NaN;
    const plPct = isFinite(pl) && cost > 0 ? (pl / cost) * 100 : NaN;
    const plan = S.orders.filter((o) => String(o.product_id).split('-')[0] === c).map((o) => planOf(o, avg, fr)).filter(Boolean);
    return { c, name: S.names[c] || a.name || c, amt, avail: a.avail, hold: a.hold, bid, worth, avg, cost, known, net, pl, plPct, partial: known > 0 && known < amt * 0.999, plan, realized: b ? b.realized : 0, closed: b ? b.closedSells : 0, buys: b ? b.buys : 0, first: b && b.first, buyFee, fr, lot: b ? b.lot : [], lotSold: b ? b.lotSold : 0 };
  }
  const positions = () => holdings().map(position).sort((x, y) => (isFinite(y.worth) ? y.worth : -1) - (isFinite(x.worth) ? x.worth : -1));
  const isDust = (p) => isFinite(p.worth) && p.worth < 0.5 && !p.plan.length;

  function totals(list) {
    const coins = list.reduce((n, p) => n + (isFinite(p.worth) ? p.worth : 0), 0);
    const open = list.filter((p) => isFinite(p.pl));
    const openPL = open.reduce((n, p) => n + p.pl, 0), openCost = open.reduce((n, p) => n + p.cost, 0);
    let realized = 0, closed = 0;
    for (const b of Object.values(S.book)) { realized += b.realized; closed += b.closedSells; }
    return { coins, cashNow: cash(), held: cashHeld(), openPL, openCost, openN: open.length, realized, closed, all: openPL + realized, partial: list.some((p) => p.partial || (!(p.known > 0) && !isDust(p))) };
  }

  /* ---------- Refreshing ---------- */
  let busy = false;
  async function refresh(all = true) {
    if (busy || !S.key) return;
    busy = true;
    try {
      if (all) {
        await loadAccounts();
        await Promise.all([loadOrders(), loadFills()]);
        memoOrders();
        checkFills(S.fills);
        if (Date.now() - S.histAt > 300000) await loadHistory();
        watchHoldings();
        loadSparks();
      }
      await loadPrices(S.stock ? [] : [S.coin + '-USD']);
      S.err = ''; S.loaded = true;
    } catch (e) {
      S.err = e.message;
    } finally {
      busy = false;
      paintData();
    }
  }
  async function refreshFills() {
    if (busy || !S.key) return;
    try { await loadFills(); if (checkFills(S.fills)) refresh(true); } catch {}
  }

  // keep the live feed on every coin you hold
  let unwatchHold = null, holdKey = '';
  function watchHoldings() {
    if (!window.TDStream) return;
    const ids = holdings().map((a) => a.cur + '-USD').sort();
    const k = ids.join(',');
    if (k === holdKey) return;
    holdKey = k;
    if (unwatchHold) unwatchHold();
    unwatchHold = TDStream.watch(ids);
  }
  // a day of hourly candles for each coin you hold (the small charts on Home)
  async function loadSparks() {
    if (Date.now() - S.sparkAt < 300000 || !window.TDWeb) return;
    S.sparkAt = Date.now();
    await Promise.all(holdings().slice(0, 12).map(async (a) => {
      try {
        const r = await TDWeb.callTool('Coinbase', 'coinbase_products_candles', { product_id: a.cur + '-USD', granularity: '1h', limit: 24 });
        S.spark[a.cur] = (r.candles || []).map((k) => ({ t: +k.start, o: +k.open, h: +k.high, l: +k.low, c: +k.close })).sort((x, y) => x.t - y.t);
      } catch {}
    }));
    cardsKey = ''; paintCards();
  }

  /* ---------- Fill alerts ---------- */
  const AL = { on: read_('td-alerts') === 'on', ctx: null, badge: 0, baseTitle: '' };
  function memoOrders() { for (const o of S.orders) S.memo[o.order_id] = { o, plan: planOf(o, NaN, 0) }; }
  const seenKey = () => 'td-seen-' + S.uid;
  function checkFills(list) {
    const idOf = (f) => f.trade_id || f.entry_id;
    const ids = list.map(idOf).filter(Boolean);
    const raw = read_(seenKey());
    if (raw == null) { store_(seenKey(), JSON.stringify(ids)); return false; }
    let seen; try { seen = new Set(JSON.parse(raw) || []); } catch { seen = new Set(); }
    const day = Date.now() - 864e5;
    const fresh = list.filter((f) => idOf(f) && !seen.has(idOf(f)) && Date.parse(f.trade_time) > day);
    store_(seenKey(), JSON.stringify([...new Set([...ids, ...seen])].slice(0, 300)));
    if (!fresh.length) return false;
    const groups = {};
    for (const f of fresh) (groups[f.order_id] || (groups[f.order_id] = [])).push(f);
    for (const g of Object.values(groups)) announce(g);
    S.histAt = 0; // results changed: read the history again
    return true;
  }
  function announce(g) {
    const f0 = g[0], coin = String(f0.product_id).split('-')[0], sell = f0.side === 'SELL';
    let coins = 0, value = 0;
    for (const f of g) { const s = num(f.size), p = num(f.price); coins += f.size_in_quote ? s / p : s; value += f.size_in_quote ? s : s * p; }
    const avgPx = value / coins;
    const m = S.memo[f0.order_id], pl = m && m.plan;
    let why = '';
    if (pl && pl.kind === 'bracket') why = avgPx >= pl.target * 0.98 ? ' Your target was hit.' : avgPx <= pl.stop * 1.02 ? ' Your stop was hit.' : '';
    else if (pl && pl.kind === 'limit') why = ' Your limit sell filled.';
    else if (pl && pl.kind === 'stop') why = ' Your stop was hit.';
    const body = `${sell ? 'Sold' : 'Bought'} ${qty(coins)} ${coin} at ${usd(avgPx)}, about ${usd(value, 2)} before fees.${why}`;
    toast(body, 9000, 'fill');
    if (AL.on) {
      chime();
      try { if ('Notification' in window && Notification.permission === 'granted') new Notification(`Trade Desk · ${coin} order filled`, { body, icon: 'img/icon-192.png', tag: f0.order_id }); } catch {}
    }
    if (document.hidden) {
      AL.badge++;
      if (!AL.baseTitle) AL.baseTitle = document.title.replace(/^\(\d+\)\s*/, '');
      document.title = `(${AL.badge}) ${AL.baseTitle}`;
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && AL.badge) { AL.badge = 0; document.title = AL.baseTitle || document.title.replace(/^\(\d+\)\s*/, ''); AL.baseTitle = ''; }
  });
  function unlockAudio() {
    try {
      AL.ctx = AL.ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (AL.ctx.state === 'suspended') AL.ctx.resume();
    } catch {}
  }
  function chime() {
    const c = AL.ctx; if (!c) return;
    const t = c.currentTime;
    for (const [f, d] of [[880, 0], [1318.5, 0.13]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.16, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.55);
      o.connect(g).connect(c.destination);
      o.start(t + d); o.stop(t + d + 0.6);
    }
  }
  // browsers only allow sound after a click: unlock it on the first click if alerts are on
  document.addEventListener('pointerdown', () => { if (AL.on) unlockAudio(); }, { once: true, capture: true });
  async function toggleAlerts() {
    if (AL.on) { AL.on = false; store_('td-alerts', 'off'); paintAlertBtn(); toast('Fill alerts off.'); return; }
    unlockAudio();
    if ('Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch {} }
    AL.on = true; store_('td-alerts', 'on'); paintAlertBtn(); chime();
    const ok = 'Notification' in window && Notification.permission === 'granted';
    toast(ok ? 'Fill alerts on. You’ll get a notification and a sound when an order fills, while Trade Desk is open.' : 'Fill alerts on. You’ll hear a sound and see a message here when an order fills. Your browser is blocking notifications for this site, so allow them in the address bar to get pop-ups too.', 7000);
  }
  function paintAlertBtn() {
    const b = $('#lvAlertB'); if (!b) return;
    b.setAttribute('aria-pressed', String(AL.on));
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>${AL.on ? '' : '<path d="M3 3l18 18"/>'}</svg>${AL.on ? 'Alerts on' : 'Turn on alerts'}`;
  }

  /* ---------- Home ---------- */
  const invite = document.createElement('section');
  invite.className = 'lv-invite ap-card';
  invite.hidden = true;
  (document.querySelector('#tab-home .hm-hero') || homeEl).insertAdjacentElement('afterend', invite);
  invite.innerHTML = `<div><p class="lv-k">Real trading</p><h2>Trade your own Coinbase account from here.</h2>
    <p>Log in, connect Coinbase with a trade-only key, and see what every trade is up or down in plain dollars. Each order is previewed before it goes through.</p></div>
    <button type="button" class="ap-btn" data-lv="login">Log in to connect</button>`;

  function paint() {
    invite.hidden = S.view !== 'out';
    if (S.view === 'out') homeEl.innerHTML = '';
    else if (S.view === 'connect') paintConnect();
    else if (S.view === 'loading') homeEl.innerHTML = `<section class="ap-card lv-loading"><p class="lv-wait">Loading your Coinbase…</p></section>`;
    else paintDesk();
    paintSide();
    paintTradePos();
  }

  function paintConnect(msg = '', good = false) {
    homeEl.innerHTML = `<section class="ap-card lv-connect" aria-labelledby="lvT">
      <div class="ap-card-hd"><div><p class="lv-k"><span class="lv-dot off" aria-hidden="true"></span>Real trading · not connected</p><h2 id="lvT">Connect your Coinbase</h2>
        <p class="ap-sub">Trade your real Coinbase account right here. You make a key on Coinbase that can look and trade, but can never move money out.</p></div></div>
      <div class="lv-cols">
        <ol class="lv-steps">
          <li>Open <a href="https://portal.cdp.coinbase.com/api-keys/secret" target="_blank" rel="noopener noreferrer">Coinbase’s API key page</a> and sign in with your Coinbase account.</li>
          <li>Click <b>Create API key</b> and give it a name like “Trade Desk”.</li>
          <li>Under <b>API restrictions</b>, switch on <b>View</b> and <b>Trade</b>. Leave <b>Transfer</b> off. Trade Desk refuses keys that can transfer.</li>
          <li class="lv-must">Open <b>Advanced settings</b> and change the signature algorithm to <b>ECDSA</b>. Coinbase picks Ed25519 by default, and that won’t work here. Leave the <b>IP allowlist</b> empty.</li>
          <li>Click <b>Create</b>, then copy the <b>API key name</b> and the <b>Private key</b> into the boxes here. Coinbase only shows the private key once.</li>
          <li class="lv-guide"><a href="setup.html" target="_blank" rel="noopener">Open the step-by-step guide with pictures →</a></li>
        </ol>
        <form class="lv-form" id="lvKeyF" autocomplete="off">
          <label class="ac-f"><span>API key name</span><input name="kname" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" placeholder="organizations/…/apiKeys/…"></label>
          <label class="ac-f"><span>Private key</span><textarea name="ksecret" rows="5" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" placeholder="-----BEGIN EC PRIVATE KEY-----"></textarea></label>
          <label class="lv-keyfile"><input type="file" name="kfile" accept=".json,.pem,.txt,application/json,text/plain" hidden><span>Or choose the key file Coinbase downloaded</span></label>
          ${msg ? `<p class="ac-msg${good ? ' good' : ''}" role="status">${esc(msg)}</p>` : ''}
          <ul class="lv-checks" id="lvChecks" hidden aria-live="polite"></ul>
          <div class="lv-kbtns"><button class="ap-btn ghost" type="button" data-lv="testkey">Test my key</button><button class="ac-go" type="submit">Connect Coinbase</button></div>
          <p class="lv-fine">Your private key is locked inside this browser the moment you press Connect: it can sign orders but can’t be read back, and it’s never sent to Trade Desk or anyone else. Log out or press Disconnect to remove it. On a shared computer, disconnect when you’re done.</p>
        </form>
      </div></section>`;
  }

  function paintDesk() {
    homeEl.innerHTML = `
      <section class="ap-card lv-ov" aria-labelledby="lvT">
        <div class="lv-ov-hd">
          <div><p class="lv-k"><span class="lv-dot" aria-hidden="true"></span>Coinbase connected · <span id="lvUpd">loading</span></p><h2 id="lvT">Your portfolio</h2></div>
          <div class="lv-hd-r">
            <button type="button" class="ap-btn ghost sm lv-bell" id="lvAlertB" data-lv="alerts" aria-pressed="false"></button>
            <button type="button" class="ap-btn ghost sm" data-lv="refresh">Refresh</button>
            <button type="button" class="ap-btn ghost sm danger" data-lv="disconnect">Disconnect</button>
          </div>
        </div>
        <p class="ac-msg" id="lvErr" hidden></p>
        <p class="lv-note" id="lvPerm" hidden></p>
        <div class="lv-kpis" id="lvSum"><p class="lv-wait">Loading your Coinbase…</p></div>
      </section>
      <section class="ap-card cl-fees" aria-labelledby="lvFeeT">
        <div class="ap-card-hd"><div><h2 id="lvFeeT">Fee tracker</h2><p class="ap-sub">Every fee Coinbase charged on your trades, added up from your trade history.</p></div></div>
        <div id="lvFees"><p class="lv-wait">Adding up your fees…</p></div>
      </section>
      <section class="ap-card" aria-labelledby="lvPosT">
        <div class="ap-card-hd"><div><h2 id="lvPosT">Your trades</h2><p class="ap-sub">Each coin you hold: what you paid, what it’s worth, and what you’d be up or down if you sold it now, after Coinbase’s estimated fee.</p></div>
          <div class="hm-card-r"><button type="button" class="ap-link" data-goto="tab-trade">Open Trade →</button></div></div>
        <div class="lv-pos" id="lvPos"></div>
        <p class="lv-dust" id="lvDust" hidden></p>
      </section>
      <section class="ap-card" aria-labelledby="lvOrdT">
        <div class="ap-card-hd"><div><h2 id="lvOrdT">Open orders</h2><p class="ap-sub">Orders waiting on Coinbase. “If it fills” compares the sale, after the estimated fee, with what you paid.</p></div></div>
        <div id="lvOrd"></div>
      </section>
      <section class="ap-card" aria-labelledby="lvFillT">
        <div class="ap-card-hd"><div><h2 id="lvFillT">Recent fills</h2><p class="ap-sub">Your latest trades on Coinbase. “Result” is the gain or loss on a sale, from your average cost.</p></div></div>
        <div class="hm-scroll"><table class="ap-table lv-fills"><thead><tr><th>When</th><th>Coin</th><th>Side</th><th class="num">Amount</th><th class="num">Price</th><th class="num">Value</th><th class="num">Fee</th><th class="num">Result</th></tr></thead><tbody id="lvFill"></tbody></table></div>
      </section>`;
    cardsKey = '';
    paintAlertBtn();
    paintData();
  }

  /* ---------- Data parts (repainted every refresh without touching the order form) ---------- */
  function paintData() {
    if (S.view !== 'desk') return;
    const err = $('#lvErr');
    if (err) { err.hidden = !S.err; err.textContent = S.err; }
    const perm = $('#lvPerm');
    if (perm) { const v = S.perms && !S.perms.can_trade; perm.hidden = !v; perm.textContent = v ? 'This key is view only: you can see your account, but orders will be refused. Make a new key with Trade switched on to place orders.' : ''; }
    const upd = $('#lvUpd'); if (upd) upd.textContent = S.loaded ? 'updated ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }) : 'loading';
    paintDatalist();
    paintTradePos();
    syncTicket(false);
    updateLines();
    if (!S.loaded || !$('#lvSum')) return;
    paintSummary();
    paintCards();
    paintOrders();
    paintFills();
    paintFees();
  }

  /* ---------- Fee tracker: what trading has cost in fees ---------- */
  function feeStats() {
    const now = new Date();
    const wk = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).getTime();
    const mo = new Date(now.getFullYear(), now.getMonth(), 1).getTime(), yr = new Date(now.getFullYear(), 0, 1).getTime();
    const P = { week: { fee: 0, n: 0, vol: 0 }, month: { fee: 0, n: 0, vol: 0 }, year: { fee: 0, n: 0, vol: 0 }, all: { fee: 0, n: 0, vol: 0 } };
    const coins = {};
    for (const f of S.hist) {
      const fee = num(f.commission) || 0, size = num(f.size), price = num(f.price), t = Date.parse(f.trade_time);
      if (!(size > 0) || !(price > 0) || !isFinite(t)) continue;
      const vol = f.size_in_quote ? size : size * price, coin = String(f.product_id).split('-')[0];
      for (const [k, from] of [['week', wk], ['month', mo], ['year', yr], ['all', 0]]) if (t >= from) { P[k].fee += fee; P[k].n++; P[k].vol += vol; }
      const c = coins[coin] || (coins[coin] = { fee: 0, n: 0 }); c.fee += fee; c.n++;
    }
    let realized = 0, closedFees = 0;
    for (const b of Object.values(S.book)) { realized += b.realized || 0; closedFees += b.closedFees || 0; }
    return { P, coins: Object.entries(coins).sort((a, b) => b[1].fee - a[1].fee), realized, closedFees };
  }
  let feesKey = '';
  function paintFees() {
    const el = $('#lvFees'); if (!el) return;
    if (!S.hist.length) { const h = `<p class="lv-mute">${S.histErr ? 'Couldn’t load your trade history for fees: ' + esc(S.histErr) : S.histAt ? 'No trades yet, so no fees.' : 'Adding up your fees…'}</p>`; if (el.innerHTML !== h) el.innerHTML = h; return; }
    const F = feeStats(), P = F.P, fr = feeRate(), mk = num(S.fee && S.fee.maker_fee_rate);
    const before = F.realized + F.closedFees;
    const share = before > 0
      ? `Fees took <b>${usd(F.closedFees, 2)}</b> of the <b>${usd(before, 2)}</b> your closed trades made before fees: <b>${Math.round(F.closedFees / before * 100)}%</b>. You kept <b class="${tone(F.realized)}">${signed(F.realized, 2)}</b>.`
      : F.closedFees > 0 ? `Your closed trades were ${before < 0 ? `down ${usd(-before, 2)}` : 'even'} before fees, and fees added <b>${usd(F.closedFees, 2)}</b>, for a result of <b class="${tone(F.realized)}">${signed(F.realized, 2)}</b>.` : 'No closed trades yet, so no fees have come out of a result.';
    const tile = (k, label) => `<div class="cl-fee-t"><span>${label}</span><b>${usd(P[k].fee, 2)}</b><em>${P[k].n} ${P[k].n === 1 ? 'trade' : 'trades'}${P[k].vol > 0 ? ` · ${(P[k].fee / P[k].vol * 100).toFixed(2)}% of ${usd(P[k].vol, 0)}` : ''}</em></div>`;
    const h = `<div class="cl-fee-tiles">${tile('week', 'This week')}${tile('month', 'This month')}${tile('year', 'This year')}${tile('all', 'All time')}</div>
      <p class="cl-fee-share">${share}</p>
      <div class="cl-fee-cols">
        <div><h3>By coin</h3><ul class="cl-fee-list">${F.coins.slice(0, 6).map(([c, v]) => `<li><button type="button" class="lv-coin" data-open="${esc(c)}"${kindAttr(c)}>${icon(c)}<b>${esc(c)}</b></button><span>${v.n} ${v.n === 1 ? 'trade' : 'trades'}</span><b>${usd(v.fee, 2)}</b></li>`).join('')}</ul></div>
        <div><h3>Your next $100 trade</h3><ul class="cl-fee-list"><li><span>Market order, fills right away (${(fr * 100).toFixed(2)}%)</span><b>${usd(100 * fr, 2)}</b></li>${mk >= 0 && mk < 0.1 ? `<li><span>Limit order that waits (${(mk * 100).toFixed(2)}%)</span><b>${usd(100 * mk, 2)}</b></li>` : ''}<li><span>Buy and later sell at market</span><b>${usd(200 * fr, 2)}</b></li></ul></div>
      </div>`;
    if (h !== feesKey) { feesKey = h; el.innerHTML = h; }
  }

  function paintSummary() {
    const el = $('#lvSum'); if (!el) return;
    const list = positions(), T = totals(list);
    const total = T.coins + T.cashNow + T.held;
    const histNote = S.histErr ? 'Couldn’t read your trade history.' : '';
    el.innerHTML = `
      <div class="lv-kpi lv-kpi-big"><span>Total value</span><b>${usd(total, 2)}</b><em>${usd(T.coins, 2)} in coins · ${usd(T.cashNow + T.held, 2)} cash</em></div>
      <div class="lv-kpi ${tone(T.openPL)}"><span>Open trades</span><b>${T.openN ? signed(T.openPL, 2) : '—'}</b><em>${T.openN ? `${pctS(T.openCost > 0 ? (T.openPL / T.openCost) * 100 : NaN)} if you sold now, after fees` : histNote || 'No open trades with a known cost'}</em></div>
      <div class="lv-kpi ${tone(T.realized)}"><span>Closed trades</span><b>${T.closed ? signed(T.realized, 2) : '—'}</b><em>${T.closed ? `from ${T.closed} ${T.closed === 1 ? 'sale' : 'sales'} in your history` : 'No sales yet'}</em></div>
      <div class="lv-kpi ${tone(T.all)}"><span>All trades</span><b>${T.openN || T.closed ? signed(T.all, 2) : '—'}</b><em>open + closed${T.partial ? ' · some costs unknown' : ''}</em></div>
      <div class="lv-kpi"><span>Cash to trade</span><b>${usd(T.cashNow, 2)}</b><em>${T.held > 0 ? `${usd(T.held, 2)} held for open orders` : cash('USDC') > 0 ? `${usd(cash('USD'), 2)} USD · ${usd(cash('USDC'), 2)} USDC` : 'Available now'}</em></div>`;
  }

  // position cards: built when the set of coins changes, numbers updated in place on every price tick
  let cardsKey = '';
  function paintCards() {
    const box = $('#lvPos'); if (!box || !S.loaded) return;
    const all = positions(), list = all.filter((p) => !isDust(p)), dust = all.filter(isDust);
    const k = list.map((p) => p.c + ':' + qty(p.amt) + ':' + p.plan.map((x) => x.id).join('.') + ':' + (isFinite(p.avg) ? p.avg.toPrecision(6) : '') + ':' + (S.spark[p.c] ? S.spark[p.c].length : 0)).join('|');
    if (k !== cardsKey) {
      cardsKey = k;
      box.innerHTML = list.length ? list.map(cardHTML).join('') : `<div class="lv-empty"><p>You don’t hold any coins right now.</p><button type="button" class="ap-btn" data-goto="tab-trade">Buy a coin</button></div>`;
    }
    for (const p of list) updateCard(p);
    const d = $('#lvDust');
    if (d) { d.hidden = !dust.length; d.textContent = dust.length ? `Small balances: ${dust.map((p) => `${qty(p.amt)} ${p.c} (${usd(p.worth)})`).join(', ')}.` : ''; }
  }
  function cardHTML(p) {
    const sp = S.spark[p.c] || [];
    const up = sp.length > 1 ? sp[sp.length - 1].c >= sp[0].o : true;
    const br = p.plan.find((x) => x.kind === 'bracket');
    return `<article class="lv-pc" data-c="${esc(p.c)}">
      <header class="lv-pc-hd">
        <div class="lv-pc-coin">${icon(p.c)}<div><b>${esc(p.c)}</b><span>${esc(p.name)}</span></div></div>
        <div class="lv-pc-px"><b data-f="px"></b><span data-f="ch"></span></div>
      </header>
      <div class="lv-pc-mid">
        <div class="lv-pc-pl"><span>If you sold now</span><b data-f="pl"></b><em data-f="plp"></em></div>
        <div class="lv-pc-sp" title="Last 24 hours, one candle per hour">${window.TDSpark && sp.length > 1 ? TDSpark(sp, up, 120, 40, 'lv-sp') : ''}</div>
      </div>
      <dl class="lv-pc-dl">
        <div><dt>Amount</dt><dd>${qty(p.amt)} ${esc(p.c)}</dd></div>
        <div><dt>Avg buy price</dt><dd>${usd(p.avg)}</dd></div>
        <div><dt>You paid</dt><dd>${usd(p.cost, 2)}</dd></div>
        <div><dt>Worth now</dt><dd data-f="worth"></dd></div>
      </dl>
      ${p.known > 0 ? `<div class="lv-fee-strip"><span class="lv-fee-tag">Fees</span><span data-f="fees"></span></div>` : ''}
      ${br ? `<div class="lv-rng" aria-label="Where the price is between your stop and your target">
          <div class="lv-rng-bar"><i data-f="rng"></i></div>
          <div class="lv-rng-lb"><span class="dn">Stop ${usd(br.stop)}<b>${signed(br.atS, 2)}</b></span><span class="up">Target ${usd(br.target)}<b>${signed(br.atT, 2)}</b></span></div>
        </div>` : ''}
      ${p.plan.filter((x) => x.kind !== 'bracket').map((x) => `<p class="lv-pc-plan">${x.kind === 'limit' ? `Limit sell at ${usd(x.target)}: <b class="${tone(x.atT)}">${signed(x.atT, 2)}</b>` : `Stop at ${usd(x.stop)}: <b class="${tone(x.atS)}">${signed(x.atS, 2)}</b>`}</p>`).join('')}
      ${p.partial ? `<p class="lv-pc-note">Cost known for ${qty(p.known)} of ${qty(p.amt)} ${esc(p.c)}; the rest came from outside your trade history.</p>` : !(p.known > 0) ? `<p class="lv-pc-note">No buy for this coin in your trade history, so its cost is unknown.</p>` : ''}
      <details class="lv-pc-more" data-more="${esc(p.c)}"${S.moreOpen.has(p.c) ? ' open' : ''}><summary>All details &amp; fees</summary><div data-f="more"></div></details>
      <footer class="lv-pc-ft"><button type="button" class="ap-btn sm" data-open="${esc(p.c)}">Chart &amp; trade</button><button type="button" class="ap-btn ghost sm" data-lv="buy" data-c="${esc(p.c)}">Buy</button><button type="button" class="ap-btn ghost sm lv-sell" data-lv="sell" data-c="${esc(p.c)}">Sell</button></footer>
    </article>`;
  }
  function updateCard(p) {
    const el = $(`.lv-pc[data-c="${CSS.escape(p.c)}"]`); if (!el) return;
    const f = (n) => el.querySelector(`[data-f="${n}"]`);
    const set = (n, text, cls) => { const x = f(n); if (!x) return; if (x.textContent !== text) x.textContent = text; if (cls !== undefined) x.className = cls; };
    const ch = chOf(p.c);
    set('px', usd(p.bid));
    set('ch', pctS(ch) || '', tone(ch));
    set('pl', isFinite(p.pl) ? signed(p.pl, 2) : '—', tone(p.pl));
    set('plp', isFinite(p.plPct) ? pctS(p.plPct) : 'cost unknown', tone(p.pl));
    set('worth', usd(p.worth, 2));
    if (p.known > 0 && isFinite(p.bid)) { const sf = p.known * p.bid * p.fr; set('fees', `${usd(p.buyFee, 2)} paid · about ${usd(sf, 2)} to sell · ${usd(p.buyFee + sf, 2)} total`); }
    el.dataset.tone = tone(p.pl);
    const mo = f('more');
    if (mo) { const h = moreHTML(p); if (mo.dataset.h !== h) { mo.dataset.h = h; mo.innerHTML = h; } }
    const br = p.plan.find((x) => x.kind === 'bracket'), r = f('rng');
    if (br && r && isFinite(p.bid)) {
      const t = Math.max(0, Math.min(1, (p.bid - br.stop) / (br.target - br.stop)));
      r.style.left = (t * 100).toFixed(1) + '%';
      r.title = `Now ${usd(p.bid)}`;
    }
  }

  // every number behind a trade card: what you paid, the fees, what you'd get now and at your sell points
  function moreHTML(p) {
    const fr = p.fr, rate = (fr * 100).toFixed(2) + '%', maker = num(S.fee && S.fee.maker_fee_rate);
    const row = (k, v, cls = '') => `<div><dt>${k}</dt><dd${cls ? ` class="${cls}"` : ''}>${v}</dd></div>`;
    const sec = (title, rows) => `<section><h4>${title}</h4><dl>${rows.join('')}</dl></section>`;
    if (!(p.known > 0)) return `<p class="lv-more-fine">No buy for this coin in your trade history, so its cost and buy fee are unknown. Selling all ${qty(p.amt)} ${esc(p.c)} now: worth ${usd(p.worth, 2)}, est. fee ${usd(p.worth * fr, 2)} (${rate}), you’d get about ${usd(p.worth * (1 - fr), 2)}.</p>`;
    const gross = p.known * p.bid, sellFee = gross * fr, be = p.cost / (p.known * (1 - fr));
    const out = [];
    out.push(sec('Your buy', [
      row('Bought', p.lot.length ? (p.lot.length === 1 ? esc(when(p.lot[0].t)) : `${p.lot.length} buys, first ${esc(when(p.lot[0].t))}`) : '—'),
      row('Coins', `${qty(p.known)} ${esc(p.c)}`),
      row('Avg buy price', usd(p.avg)),
      row('Coins cost', usd(p.cost - p.buyFee, 2)),
      row('Buy fee', usd(p.buyFee, 2)),
      row('Total paid', `<b>${usd(p.cost, 2)}</b>`),
    ]));
    out.push(sec('If you sold now', [
      row('Sell price', usd(p.bid)),
      row('Worth', usd(gross, 2)),
      row(`Sell fee (est. ${rate})`, '−' + usd(sellFee, 2)),
      row('You’d get', usd(gross - sellFee, 2)),
      row('Result', `<b>${signed(p.pl, 2)}</b>${isFinite(p.plPct) ? ` <em>${pctS(p.plPct)}</em>` : ''}`, tone(p.pl)),
      row('Break-even price', usd(be)),
    ]));
    for (const x of p.plan) {
      const pts = x.kind === 'bracket' ? [['Target', x.target, x.atT], ['Stop', x.stop, x.atS]] : x.kind === 'limit' ? [['Limit sell', x.target, x.atT]] : [['Stop', x.stop, x.atS]];
      out.push(sec(x.kind === 'bracket' ? 'Your sell points' : 'Your sell order', pts.map(([k, px, res]) => {
        const g = x.base * px, fe = g * fr;
        return row(`${k} at ${usd(px)}`, `${usd(g - fe, 2)} back <em>after ${usd(fe, 2)} fee</em> · <b class="${tone(res)}">${signed(res, 2)}</b>`);
      })));
    }
    out.push(sec('Fees', [
      row('Paid to buy', usd(p.buyFee, 2)),
      row('To sell now (est.)', usd(sellFee, 2)),
      row('Round trip', `<b>${usd(p.buyFee + sellFee, 2)}</b>`),
      row('Your fee rate', isFinite(maker) && maker >= 0 && maker < 0.1 ? `${rate} taker · ${(maker * 100).toFixed(2)}% maker` : rate),
    ]));
    if (p.lot.length) out.push(`<section><h4>Your buys</h4><div class="lv-more-buys">${p.lot.map((l) => `<p><span>${esc(when(l.t))}</span><span>${qty(l.coins)} ${esc(p.c)} at ${usd(l.price)}</span><span>${usd(l.value, 2)} + ${usd(l.fee, 2)} fee</span></p>`).join('')}</div>${p.lotSold > 0 ? `<p class="lv-more-fine">You’ve sold ${qty(p.lotSold)} ${esc(p.c)} since; the buy fee above is for the coins you still hold.</p>` : ''}</section>`);
    out.push(`<p class="lv-more-fine">Buy fees are what Coinbase charged. Sell fees are estimates at your current rate; Coinbase shows the exact fee when it sells.</p>`);
    return out.join('');
  }

  function describe(o) {
    const cfg = o.order_configuration || {};
    const k = Object.keys(cfg)[0] || '';
    const c = cfg[k] || {};
    const coin = String(o.product_id || '').split('-')[0];
    const amt = c.base_size ? qty(c.base_size) + ' ' + coin : c.quote_size ? usd(c.quote_size, 2) : '—';
    if (k.startsWith('trigger_bracket')) return { type: 'Target + stop', amt, price: `${usd(c.limit_price)} / ${usd(c.stop_trigger_price)}` };
    if (k.startsWith('stop_limit')) return { type: 'Stop', amt, price: `stop ${usd(c.stop_price)}` };
    if (k.startsWith('limit')) {
      const a = o.attached_order_configuration && o.attached_order_configuration.trigger_bracket_gtc;
      const until = c.end_time ? ` · until ${when(c.end_time)}` : '';
      return { type: (a ? 'Limit + sell points' : 'Limit') + until, amt, price: usd(c.limit_price) + (a ? ` → ${usd(a.limit_price)} / ${usd(a.stop_trigger_price)}` : '') };
    }
    if (k.startsWith('market')) return { type: 'Market', amt, price: 'market' };
    return { type: k.replace(/_/g, ' ') || 'Order', amt, price: '—' };
  }
  function ifFills(o) {
    const coin = String(o.product_id).split('-')[0], b = S.book[coin];
    const avg = b && b.qty > 0 ? b.cost / b.qty : NaN;
    const p = planOf(o, avg, feeRate());
    if (!p) return '—';
    if (p.kind === 'bracket') return `<span class="up">${signed(p.atT, 2)}</span> / <span class="dn">${signed(p.atS, 2)}</span>`;
    if (p.kind === 'limit') return `<span class="${tone(p.atT)}">${signed(p.atT, 2)}</span>`;
    return `<span class="${tone(p.atS)}">${signed(p.atS, 2)}</span>`;
  }
  // the Trade tab's orders for one coin, as tidy rows that fit any screen
  function orderList(list, c, all) {
    if (!list.length) return `<p class="td-ord-none">${all ? 'No open orders. Limit orders and sell points you place show up here.' : `No open ${esc(c)} orders. Orders you place here show up in this list.`}</p>`;
    return `<ul class="td-ords">${list.map((o) => {
      const d = describe(o), coin = String(o.product_id).split('-')[0];
      return `<li class="td-ord">
        <div class="td-ord-main">${all ? `<button type="button" class="lv-coin" data-open="${esc(coin)}"${kindAttr(coin)}>${icon(coin)}<b>${esc(coin)}</b></button>` : ''}<span class="lv-side ${o.side === 'SELL' ? 'dn' : 'up'}">${o.side === 'SELL' ? 'Sell' : 'Buy'}</span><b>${esc(d.type)}</b><span class="td-ord-when">${esc(when(o.created_time))}</span></div>
        <dl class="td-ord-dl"><div><dt>Amount</dt><dd>${esc(d.amt)}</dd></div><div><dt>Price</dt><dd>${esc(d.price)}</dd></div><div><dt>If it fills</dt><dd>${ifFills(o)}</dd></div></dl>
        <button type="button" class="ap-btn ghost sm lv-x" data-lv="cancel" data-id="${esc(o.order_id)}">Cancel</button>
      </li>`;
    }).join('')}</ul>`;
  }
  function paintOrders() { const el = $('#lvOrd'); if (el) { const h = orderList(S.orders, '', true); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } } }
  function paintFills() {
    const el = $('#lvFill'); if (!el) return;
    el.innerHTML = S.fills.length ? S.fills.slice(0, 15).map((f) => {
      const size = num(f.size), price = num(f.price), coin = String(f.product_id).split('-')[0];
      const val = f.size_in_quote ? size : size * price, coins = f.size_in_quote ? size / price : size;
      const r = S.fillPL[f.trade_id || f.entry_id];
      return `<tr><td class="lv-f-when">${esc(when(f.trade_time))}</td><td class="lv-f-coin"><button type="button" class="lv-coin" data-open="${esc(coin)}"${kindAttr(coin)}>${icon(coin)}<b>${esc(f.product_id)}</b></button></td>
        <td class="lv-f-side"><span class="lv-side ${f.side === 'SELL' ? 'dn' : 'up'}">${f.side === 'SELL' ? 'Sold' : 'Bought'}</span></td>
        <td class="num" data-l="Amount">${qty(coins)}</td><td class="num" data-l="Price">${usd(price)}</td><td class="num" data-l="Value">${usd(val, 2)}</td><td class="num" data-l="Fee">${usd(num(f.commission), 2)}</td>
        <td class="num" data-l="Result">${f.side === 'SELL' && r !== undefined ? `<b class="${tone(r)}">${signed(r, 2)}</b>` : '<span class="lv-mute">—</span>'}</td></tr>`;
    }).join('') : `<tr><td colspan="8" class="hm-wait">No fills yet.</td></tr>`;
  }

  /* ---------- Trade tab: coin header, candle chart, your position, order form ---------- */
  tradeEl.innerHTML = `<div class="td">
    <button type="button" class="cl-back" id="tdBack"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>Crypto</span></button>
    <section class="ap-card td-head" aria-label="Coin">
      <div class="td-pick">
        <span class="td-ic" id="tdIc"></span>
        <div class="td-coin">
          <label for="tdCoin" class="tr-sr">Coin to trade</label>
          <input id="tdCoin" list="tdCoins" spellcheck="false" autocapitalize="characters" autocomplete="off" maxlength="15">
          <datalist id="tdCoins"></datalist>
          <span class="td-name" id="tdName"></span>
        </div>
      </div>
      <div class="td-px"><b id="tdPx">—</b><span id="tdCh"></span></div>
      <span class="td-acts"><button type="button" class="td-act td-act-alert" data-al="new" title="Get a notification when the price or your result reaches a level"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg><span class="td-act-t">Set alert<small>Notify me at a price</small></span></button>
      <button type="button" class="td-act td-act-dip td-dip" data-lv="dip" title="Place a buy that waits for the price to drop"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l6 6 4-4 8 8"/><path d="M21 10v6h-6"/></svg><span class="td-act-t">Wait for a dip<small>Auto-buy lower</small></span></button></span>
      <dl class="td-stats">
        <div><dt>24h high</dt><dd id="tdHi">—</dd></div>
        <div><dt>24h low</dt><dd id="tdLo">—</dd></div>
        <div><dt>24h traded</dt><dd id="tdVol">—</dd></div>
        <div><dt>Sell / buy price</dt><dd id="tdBa">—</dd></div>
      </dl>
    </section>
    <div class="td-grid">
      <div class="td-left">
        <section class="ap-card td-chartc" aria-label="Candle chart">
          <div class="td-tools">
            <div class="ap-seg" id="tdTf" role="group" aria-label="Candle size">${Object.keys(GRAN).map((k) => `<button type="button" data-tf="${k}" aria-pressed="${k === S.tf}">${k}</button>`).join('')}</div>
            <div class="td-legend" id="tdLegend"></div>
          </div>
          <div class="td-chart" id="tdChart"></div>
          <p class="td-hint">Each candle is <span id="tdTfName">${TF_NAME[S.tf]}</span>. Scroll to zoom, drag to look back, double-click to reset. Grab a <b>⇕</b> line to move a target, stop or limit.</p>
        </section>
        <section class="ap-card td-pos" id="tdPos" aria-label="Your position"></section>
      </div>
      <aside class="td-side" id="tdSide" aria-label="Place an order"></aside>
    </div>
  </div>`;
  const chart = window.TDChart ? window.TDChart($('#tdChart'), { onDrop: (L, price) => lineDropped(L, price) }) : null;

  function chartLines() {
    const lines = [];
    const h = holdings().find((a) => a.cur === S.coin);
    if (h && S.loaded) {
      const p = position(h);
      if (isFinite(p.avg)) lines.push({ price: p.avg, label: 'Your buy', kind: 'entry' });
    }
    for (const o of S.orders.filter((x) => String(x.product_id).split('-')[0] === S.coin)) {
      const cfg = o.order_configuration || {}, k = Object.keys(cfg)[0] || '', c = cfg[k] || {};
      if (k.startsWith('trigger_bracket')) {
        lines.push({ price: num(c.limit_price), label: 'Target', kind: 'target', drag: true, id: o.order_id + ':limit_price' }, { price: num(c.stop_trigger_price), label: 'Stop', kind: 'stop', drag: true, id: o.order_id + ':stop_trigger_price' });
      } else if (k.startsWith('stop_limit')) lines.push({ price: num(c.stop_price), label: 'Stop', kind: 'stop' });
      else if (k.startsWith('limit')) lines.push({ price: num(c.limit_price), label: `Limit ${o.side === 'SELL' ? 'sell' : 'buy'}`, kind: o.side === 'SELL' ? 'target' : 'limit', drag: true, id: o.order_id + ':limit_price' });
    }
    // your price alerts (drag to move them)
    if (window.TDAlerts) lines.push(...TDAlerts.linesFor(S.coin));
    // what the order form would place, as lines you can drag to set the price
    const f = form();
    if (f && S.view === 'desk') {
      const t = f.elements.type.value;
      if (t === 'bracket' && S.side === 'SELL') {
        const b = bracketPlan();
        if (!b.err) lines.push({ price: b.target, label: 'New target', kind: 'target', drag: true, draft: true, id: 'tk:up' }, { price: b.stop, label: 'New stop', kind: 'stop', drag: true, draft: true, id: 'tk:dn' });
      } else if (t === 'limit') {
        const lp = num(f.elements.limit.value);
        if (lp > 0) lines.push({ price: lp, label: S.side === 'SELL' ? 'Your limit sell' : 'Your limit buy', kind: 'limit', drag: true, draft: true, id: 'tk:limit' });
      }
    }
    return lines.filter((l) => l.price > 0);
  }
  let linesKey = '';
  function updateLines() {
    if (!chart) return;
    const ls = chartLines(), k = JSON.stringify(ls);
    if (k === linesKey) return;
    linesKey = k;
    chart.set({ lines: ls });
    const lg = $('#tdLegend');
    const kinds = [...new Set(ls.map((l) => l.kind))];
    const NAME = { entry: 'Your buy', target: 'Target', stop: 'Stop', limit: 'Limit', alert: 'Alert' };
    if (lg) lg.innerHTML = kinds.map((k2) => `<span class="td-lg ${k2}">${NAME[k2]}</span>`).join('');
  }

  let candleReq = 0, candleAt = 0;
  async function loadCandles(quiet) {
    if (!chart || !window.TDWeb) return;
    const id = ++candleReq, c = S.coin, tf = S.tf;
    const isS = S.stock;
    if (!quiet) chart.set({ candles: [], gran: GRAN[tf], msg: `Loading the ${c} chart…` });
    try {
      let cs;
      if (isS) cs = await TDStocks.chart(c, tf);
      else {
        const r = await TDWeb.callTool('Coinbase', 'coinbase_products_candles', { product_id: c + '-USD', granularity: tf, limit: 300 });
        cs = (r.candles || []).map((k) => ({ t: +k.start * 1000, o: +k.open, h: +k.high, l: +k.low, c: +k.close, v: +k.volume }));
      }
      if (id !== candleReq) return;
      cs = cs.filter((k) => k.t > 0 && k.c > 0).sort((a, b) => a.t - b.t);
      candleAt = Date.now();
      const day = cs.filter((k) => k.t >= Date.now() - 86400e3);
      if (day.length && GRAN[tf] <= 3600 && !isS) S.hl[c] = { hi: Math.max(...day.map((k) => k.h)), lo: Math.min(...day.map((k) => k.l)) };
      linesKey = '';
      chart.set({ candles: cs, gran: GRAN[tf], lines: chartLines(), msg: cs.length ? '' : isS ? `No ${c} chart for this candle size yet.` : `Coinbase has no ${c}-USD chart.` });
      updateLines();
      if (c === S.coin) paintHead();
    } catch (e) {
      if (id === candleReq && !quiet) chart.set({ candles: [], msg: isS ? `Couldn’t load the ${c} chart. ${e.message}` : `Couldn’t load the ${c} chart. Check the coin name and your internet connection.` });
    }
  }
  async function loadInfo(c) {
    if (stk(c)) {
      try {
        const q = (await TDStocks.quote([c]))[c];
        if (!q) throw new Error();
        S.info[c] = { name: q.name, price: q.price, ch: q.change, vol: q.volume * q.price };
        S.names[c] = q.name; TDStocks.remember(c, q.name);
        paintHead(); syncTicket(false);
      } catch (e) { if (c === S.coin) { const n = $('#tdName'); if (n) n.textContent = e.message || 'Stock not found'; } }
      return;
    }
    if (!window.TDWeb) return;
    try {
      const p = await TDWeb.callTool('Coinbase', 'coinbase_products_get', { product_id: c + '-USD' });
      S.info[c] = { name: p.base_name || c, price: num(p.price), ch: num(p.price_percentage_change_24h), vol: num(p.volume_24h) * num(p.price) };
      if (p.base_name) S.names[c] = p.base_name;
      paintHead();
    } catch { if (c === S.coin) { const n = $('#tdName'); if (n) n.textContent = 'Not found on Coinbase'; } }
  }
  function paintHead() {
    const c = S.coin, t = window.TDStream && TDStream.get(c + '-USD', 300000), i = S.info[c] || {};
    const px = t ? t.price : i.price, ch = chOf(c);
    const set = (id, v, cls) => { const el = $('#' + id); if (!el) return; if (el.textContent !== v) el.textContent = v; if (cls !== undefined) el.className = cls; };
    set('tdName', (stk(c) ? 'Stock · ' : '') + (S.names[c] || i.name || (stk(c) ? TDStocks.name(c) : '')));
    set('tdPx', usd(px));
    set('tdCh', ch === ch && isFinite(ch) ? pctS(ch) + ' today' : '', tone(ch));
    const isS = stk(c), hd = $('.td-head');
    if (hd && hd.dataset.kind !== (isS ? 's' : 'c')) {
      hd.dataset.kind = isS ? 's' : 'c';
      const L = isS ? ['Day high', 'Day low', 'Traded today', 'Market'] : ['24h high', '24h low', '24h traded', 'Sell / buy price'];
      hd.querySelectorAll('.td-stats dt').forEach((dt, i) => { dt.textContent = L[i]; });
      hd.querySelectorAll('[data-al="new"], [data-lv="dip"]').forEach((b) => { b.hidden = isS; });
    }
    if (isS) {
      const q = stkQ(c);
      if (q) { set('tdHi', usd(q.high)); set('tdLo', usd(q.low)); set('tdVol', usd(q.volume * q.price, 0)); set('tdBa', TDStocks.hours(q).replace(' · ', ', ')); }
    } else if (t) {
      set('tdHi', usd(t.high24)); set('tdLo', usd(t.low24));
      set('tdVol', usd(t.vol24 * t.price, 0));
      set('tdBa', `${usd(t.bid)} / ${usd(t.ask)}`);
    } else {
      if (isFinite(i.vol)) set('tdVol', usd(i.vol, 0));
      const hl = S.hl[c]; if (hl) { set('tdHi', usd(hl.hi)); set('tdLo', usd(hl.lo)); }
      const b = bidOf(c), a = askOf(c);
      if (isFinite(b)) set('tdBa', `${usd(b)} / ${usd(a)}`);
    }
    const bk = $('#tdBack span'); if (bk) { const t = isS ? 'Stocks' : 'Crypto'; if (bk.textContent !== t) bk.textContent = t; }
    const ic = $('#tdIc'); if (ic && ic.dataset.c !== c) { ic.dataset.c = c; ic.innerHTML = icon(c); }
    const inp = $('#tdCoin'); if (inp && document.activeElement !== inp && inp.value !== c) inp.value = c;
  }

  let unwatchCoin = null;
  function setCoin(raw, { side, focus, stock } = {}) {
    const c = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
    if (!c || CASH.has(c)) return;
    if (side) { S.side = side; }
    // a stock when asked for one, or a typed symbol that's a known stock and not a coin
    const isS = !!window.TDStocks && (stock !== undefined ? !!stock : c === S.coin && (candleAt || S.stock) ? S.stock : TDStocks.isStock(c) && !topCoins.includes(c));
    const changed = c !== S.coin || isS !== S.stock || !candleAt;
    S.coin = c; S.stock = isS; store_('td-coin', c); store_('td-kind', isS ? 'stock' : 'coin');
    if (changed) {
      S.sellAll = false; S.unlock = false;
      const f = form(); if (f) f.elements.amt.value = '';
      if (unwatchCoin) unwatchCoin();
      unwatchCoin = isS ? TDStocks.watch([c]) : window.TDStream ? TDStream.watch([c + '-USD']) : null;
      ['tdHi', 'tdLo', 'tdVol', 'tdBa', 'tdPx'].forEach((id) => { const el = $('#' + id); if (el) el.textContent = '—'; });
      linesKey = '';
      loadCandles(); loadInfo(c);
      if (S.view === 'desk') refresh(false);
    }
    paintHead(); paintSide(true); paintTradePos(); syncTicket();
    if (focus) { const f = form(); if (f) setTimeout(() => f.elements.amt.focus({ preventScroll: true }), 60); }
  }
  // a fresh stock price: move the chart's last candle and the numbers
  if (window.TDStocks) TDStocks.on((sym, q) => {
    if (!stk(sym)) return;
    if (chart && candleAt && q.open) chart.tick(q.price, Math.min(Date.now(), (q.time || 0) * 1000 || Date.now()));
    paintHead(); syncTicket(false);
    if (S.view === 'desk' && S.loaded && root.dataset.tab === 'tab-trade') paintTradePosLive();
  });

  function paintTradePos() {
    const el = $('#tdPos'); if (!el) return;
    const c = S.coin;
    if (S.view !== 'desk') {
      el.innerHTML = `<div class="td-pos-empty"><h3>Your ${esc(c)} position</h3><p>${S.view === 'out' ? 'Log in and connect Coinbase to see what you hold, what you paid and what you’re up or down on this coin.' : S.view === 'connect' ? 'Connect your Coinbase on Home to see what you hold and what you’re up or down on this coin.' : 'Loading…'}</p></div>`;
      return;
    }
    if (!S.loaded) { el.innerHTML = '<p class="lv-wait">Loading your Coinbase…</p>'; return; }
    const h = holdings().find((a) => a.cur === c), b = S.book[c];
    const ords = S.orders.filter((o) => String(o.product_id).split('-')[0] === c);
    let top;
    if (h) {
      const p = position(h), br = p.plan.find((x) => x.kind === 'bracket');
      top = `<div class="td-pos-hd"><div><h3>Your ${esc(c)} position</h3><p class="td-pos-sub">${p.closed ? `Closed ${esc(c)} trades: <b class="${tone(p.realized)}">${signed(p.realized, 2)}</b> from ${p.closed} ${p.closed === 1 ? 'sale' : 'sales'}` : `No closed ${esc(c)} trades yet`}</p></div><span class="lv-chip ${tone(p.pl)}">${isFinite(p.pl) ? `${signed(p.pl, 2)} · ${pctS(p.plPct)}` : 'cost unknown'}</span></div>
        <div class="td-pos-grid">
          <div><span>Amount</span><b>${qty(p.amt)} ${esc(c)}</b>${p.hold > 0 ? `<em>${qty(p.hold)} in orders</em>` : ''}</div>
          <div><span>Avg buy price</span><b>${usd(p.avg)}</b></div>
          <div><span>You paid</span><b>${usd(p.cost, 2)}</b></div>
          <div><span>Worth now</span><b>${usd(p.worth, 2)}</b></div>
          <div><span>If you sold now</span><b class="${tone(p.pl)}">${signed(p.pl, 2)}</b><em>after ${(feeRate() * 100).toFixed(2)}% est. fee</em></div>
          ${p.known > 0 && isFinite(p.bid) ? `<div class="td-pos-fee"><span>Fees</span><b>${usd(p.buyFee + p.known * p.bid * p.fr, 2)}</b><em>${usd(p.buyFee, 2)} paid · about ${usd(p.known * p.bid * p.fr, 2)} to sell</em></div>` : ''}
          ${br ? `<div><span>At target ${usd(br.target)}</span><b class="up">${signed(br.atT, 2)}</b></div><div><span>At stop ${usd(br.stop)}</span><b class="dn">${signed(br.atS, 2)}</b></div>` : ''}
        </div>
        ${p.partial ? `<p class="lv-pc-note">Cost known for ${qty(p.known)} of ${qty(p.amt)} ${esc(c)}; the rest came from outside your trade history.</p>` : ''}`;
    } else {
      top = `<div class="td-pos-hd"><h3>Your ${esc(c)} position</h3>${b && b.closedSells ? `<span class="lv-chip ${tone(b.realized)}">closed ${signed(b.realized, 2)}</span>` : ''}</div><p class="lv-mute">You don’t hold any ${esc(c)} right now.</p>`;
    }
    el.innerHTML = top + `<h4>Open ${esc(c)} orders</h4>${orderList(ords, c)}`;
  }

  function paintSide(keep) {
    const el = $('#tdSide'); if (!el) return;
    const c = esc(S.coin);
    if (S.view === 'desk') {
      if (keep && form()) { syncTicket(); return; }
      el.innerHTML = ticketHTML();
      syncTicket();
      return;
    }
    const head = `<h3>Trade ${c}</h3>`;
    if (S.view === 'out') el.innerHTML = `<div class="ap-card td-gate">${head}<p>Log in and connect your Coinbase to buy and sell ${c} for real, with a preview of every order first.</p><button type="button" class="ap-btn" data-lv="login">Log in</button><div class="td-or"><span>or</span></div><p>Try it with fake money first.</p><button type="button" class="ap-btn ghost" data-practice="${c}">Practice ${c}</button></div>`;
    else if (S.view === 'connect') el.innerHTML = `<div class="ap-card td-gate">${head}<p>Connect your Coinbase to buy and sell ${c} for real. It takes about two minutes, with a trade-only key.</p><button type="button" class="ap-btn" data-goto="tab-home">Connect Coinbase</button><div class="td-or"><span>or</span></div><button type="button" class="ap-btn ghost" data-practice="${c}">Practice ${c}</button></div>`;
    else el.innerHTML = `<div class="ap-card td-gate"><p class="lv-wait">Loading your Coinbase…</p></div>`;
  }

  /* ---------- Order form ---------- */
  function ticketHTML() {
    return `<form class="ap-card lv-tk" id="lvTk" autocomplete="off">
      <div class="lv-seg" role="group" aria-label="Buy or sell">
        <button type="button" data-side="BUY" aria-pressed="true">Buy</button><button type="button" data-side="SELL" aria-pressed="false">Sell</button>
      </div>
      <div class="lv-quote" id="lvQuote">&nbsp;</div>
      <label class="ac-f"><span>Order type</span><select name="type">
        <option value="market">Market: right now at the best price</option>
        <option value="limit">Limit: only at my price or better</option>
        <option value="bracket" data-sell>Target + stop: sell when up or down</option>
      </select></label>
      <p class="lv-note lv-hours" id="lvHours" hidden></p>
      <label class="ac-f" data-show="limit"><span id="lvLimL">Limit price ($ per coin)</span><input name="limit" inputmode="decimal" placeholder="0.00"></label>
      <label class="ac-f"><span id="lvAmtL">Amount in dollars</span><input name="amt" inputmode="decimal" placeholder="10.00"></label>
      <div class="lv-pcts" role="group" aria-label="Quick amounts">${[25, 50, 75, 100].map((p) => `<button type="button" data-lv="pct" data-p="${p}">${p === 100 ? 'Max' : p + '%'}</button>`).join('')}</div>
      <p class="lv-avail" id="lvAvail"></p>
      <p class="lv-feeline" id="lvFeeL" hidden></p>
      <div class="lv-sbox" id="lvSellBox" hidden aria-live="off"></div>
      <div class="lv-two" data-show="bracket">
        <label class="ac-f"><span>Sell when up $</span><input name="up" inputmode="decimal" placeholder="10"></label>
        <label class="ac-f"><span>Sell when down $</span><input name="dn" inputmode="decimal" placeholder="10"></label>
      </div>
      <p class="lv-note" id="lvBrk" data-show="bracket"></p>
      <p class="ac-msg" id="lvTkErr" hidden></p>
      <button class="ac-go" type="submit" id="lvGo">Preview order</button>
      <p class="lv-fine" id="lvFine">You’ll see Coinbase’s price and fee estimate first. Nothing is placed until you press Confirm.</p>
    </form>`;
  }

  let topCoins = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE'];
  (async () => {
    try {
      const r = await window.TDWeb.callTool('Coinbase', 'coinbase_products_list', { product_type: 'SPOT', limit: 1000 });
      const list = (r.products || []).filter((p) => p.quote_currency_id === 'USD' && !p.trading_disabled);
      for (const p of list) if (p.base_name) S.names[p.base_currency_id] = p.base_name;
      topCoins = list.sort((a, b) => num(b.approximate_quote_24h_volume) - num(a.approximate_quote_24h_volume) || num(b.volume_24h) * num(b.price) - num(a.volume_24h) * num(a.price))
        .map((p) => p.base_currency_id).filter((c) => !CASH.has(c)).slice(0, 200);
      paintDatalist(); paintHead();
    } catch {}
  })();
  let dlKey = '';
  function paintDatalist() {
    const dl = $('#tdCoins'); if (!dl) return;
    const list = [...new Set([...holdings().map((a) => a.cur), ...topCoins])];
    const k = list.join(','); if (k === dlKey) return; dlKey = k;
    dl.innerHTML = list.map((c) => `<option value="${esc(c)}">${esc(S.names[c] || '')}</option>`).join('')
      + (window.TDStocks ? TDStocks.popular().filter((x) => !list.includes(x.s)).map((x) => `<option value="${esc(x.s)}">Stock: ${esc(x.name)}</option>`).join('') : '');
  }

  const form = () => $('#lvTk');
  const coinOf = () => S.coin;
  // pay with USD, or USDC when that's where the money is
  function quoteFor(side, amt) {
    if (side === 'SELL' || stk(S.coin)) return 'USD';
    return cash('USD') >= (amt || 0) || cash('USDC') < (amt || 0) ? 'USD' : 'USDC';
  }
  const holding = (c) => S.accounts.find((a) => a.cur === c);

  function syncTicket(full = true) {
    const f = form(); if (!f) return;
    for (const b of f.querySelectorAll('[data-side]')) b.setAttribute('aria-pressed', String(b.dataset.side === S.side));
    f.dataset.side = S.side;
    const type = f.elements.type;
    const brOpt = type.querySelector('[data-sell]');
    const isS = stk(S.coin);
    brOpt.disabled = S.side !== 'SELL' || isS; brOpt.hidden = brOpt.disabled;
    if (brOpt.disabled && type.value === 'bracket') type.value = 'market';
    const hrs = $('#lvHours');
    if (hrs) {
      const q = stkQ(S.coin);
      const txt = !isS ? '' : q && q.open === false
        ? `${TDStocks.hours(q)}. Stock orders fill while the US market is open (9:30 am to 4 pm New York time, weekdays). A limit order placed now waits for the next session.`
        : 'Stocks: buy from $1, in part shares. Coinbase fills stock orders while the US market is open.';
      hrs.hidden = !txt; if (hrs.textContent !== txt) hrs.textContent = txt;
      const fine = $('#lvFine'), ft = isS ? 'You’ll see an estimate from the last stock price first. Nothing is placed until you press Confirm.' : 'You’ll see Coinbase’s price and fee estimate first. Nothing is placed until you press Confirm.';
      if (fine && fine.textContent !== ft) fine.textContent = ft;
      const ll = $('#lvLimL'); if (ll) ll.textContent = isS ? 'Limit price ($ per share)' : 'Limit price ($ per coin)';
    }
    for (const el of f.querySelectorAll('[data-show]')) el.hidden = el.dataset.show !== type.value;
    const c = coinOf(), bid = bidOf(c), ask = askOf(c), h = holding(c);
    const q = $('#lvQuote');
    const sq = stkQ(c);
    const qh = sq ? `<span><em>Last price</em><b>${usd(sq.price)}</b></span><span><em>Market</em><b>${sq.open ? 'Open' : 'Closed'}</b></span>`
      : isFinite(bid) ? `<span><em>Sell price</em><b>${usd(bid)}</b></span><span><em>Buy price</em><b>${usd(isFinite(ask) ? ask : bid)}</b></span>` : `<span><em>${esc(c)}</em><b>Getting the price…</b></span>`;
    if (q.innerHTML !== qh) q.innerHTML = qh;
    $('#lvAmtL').textContent = S.side === 'SELL' && S.sellAll ? 'Amount in dollars (selling all)' : 'Amount in dollars';
    $('#lvAvail').textContent = S.side === 'BUY'
      ? `Cash to trade: ${usd(cash(), 2)}${cash('USDC') > 0 && cash('USD') > 0 ? ` (${usd(cash('USD'), 2)} USD, ${usd(cash('USDC'), 2)} USDC)` : ''}`
      : h ? `You have ${qty(h.avail)} ${c}${isFinite(bid) ? `, worth ${usd(h.avail * bid, 2)}` : ''}${h.hold > 0 ? ` (${qty(h.hold)} more in open orders)` : ''}` : `You don’t hold any ${c}.`;
    const fl = $('#lvFeeL');
    if (fl) {
      const fr = feeRate(), amt = num(f.elements.amt.value), t = type.value;
      let txt = '';
      if (stk(c)) txt = amt > 0 ? 'Fee: Coinbase shows any stock fee in the preview' : '';
      else if (t === 'bracket') txt = `Fee: about ${(fr * 100).toFixed(2)}% of the sale, charged when it sells`;
      else if (amt > 0 && S.side === 'BUY') txt = t === 'market' ? `Fee: about ${usd(amt * fr / (1 + fr), 2)} (${(fr * 100).toFixed(2)}%), included in your ${usd(amt, 2)}` : `Fee: about ${usd(amt * fr, 2)} (${(fr * 100).toFixed(2)}%), on top of ${usd(amt, 2)}`;
      else if (amt > 0) txt = `Fee: about ${usd(amt * fr, 2)} (${(fr * 100).toFixed(2)}%) · you get about ${usd(amt * (1 - fr), 2)}`;
      fl.hidden = !txt; if (fl.textContent !== txt) fl.textContent = txt;
    }
    const brk = $('#lvBrk');
    if (type.value === 'bracket' && brk) {
      const b = bracketPlan();
      brk.textContent = b.err || `Sells ${qty(b.base)} ${c} (worth ${usd(b.value, 2)} now) when the price reaches ${usd(b.target)} (up about ${usd(b.upD, 2)}) or falls to ${usd(b.stop)} (down about ${usd(b.dnD, 2)}). Before fees.`;
    }
    if (type.value !== 'market' && S.unlock) { S.unlock = false; S.sellAll = false; }
    // selling all: keep the dollar box at today's value as the price moves
    const amtIn = f.elements.amt;
    if (S.side === 'SELL' && (S.sellAll || S.unlock) && h && isFinite(bid) && document.activeElement !== amtIn) amtIn.value = (sellBase(c, bid) * bid).toFixed(2);
    paintSellBox(c, h, bid, type.value);
    const go = $('#lvGo');
    if (go && !go.disabled) go.textContent = S.unlock ? `Preview: cancel order and sell all ${c}` : `Preview ${S.side === 'BUY' ? 'buy' : 'sell'} ${c}`;
    if (full) { const e = $('#lvTkErr'); if (e) e.hidden = true; }
    updateLines();
  }

  const lockedOrders = (c) => S.orders.filter((o) => o.side === 'SELL' && String(o.product_id).split('-')[0] === c);
  // the live "what you have / what you'd get" box under the amount, on the Sell side
  function paintSellBox(c, h, bid, type) {
    const box = $('#lvSellBox'); if (!box) return;
    const show = S.side === 'SELL' && !!h && type !== 'bracket';
    box.hidden = !show;
    if (!show) return;
    const all = h.avail + h.hold, p = position(h), fr = feeRate();
    const px = type === 'limit' ? num(form().elements.limit.value) : bid;
    const base = sellBase(c, px);
    const get = base * px * (1 - fr);
    const kn = Math.min(base, p.known), res = isFinite(p.avg) && kn > 0 ? kn * px * (1 - fr) - p.avg * kn : NaN;
    const locked = lockedOrders(c);
    const lk = locked[0] ? describe(locked[0]) : null;
    let html = `<div class="lv-sbox-hd"><span>Your ${esc(c)}</span><b>${usd(all * bid, 2)}</b></div>
      <dl>
        <div><dt>You hold</dt><dd>${qty(all)} ${esc(c)}${h.hold > 0 ? ` <em>(${qty(h.hold)} in orders)</em>` : ''}</dd></div>
        <div><dt>If you sold it all now</dt><dd class="${tone(p.pl)}">${isFinite(p.pl) ? `${signed(p.pl, 2)} · ${pctS(p.plPct)}` : 'cost unknown'}</dd></div>
        ${base > 0 && isFinite(px) ? `<div><dt>Selling</dt><dd>${qty(base)} ${esc(c)}</dd></div>
        <div><dt>You’d get about</dt><dd>${usd(get, 2)} <em>after fee</em></dd></div>
        <div><dt>Result vs. what you paid</dt><dd class="${tone(res)}"><b>${signed(res, 2)}</b></dd></div>` : ''}
      </dl>`;
    if (S.unlock) {
      html += `<p class="lv-sbox-note">Selling all ${qty(all)} ${esc(c)}: your ${lk ? esc(lk.type.toLowerCase()) + ' order' : 'open order'} is cancelled first, then it sells at market. You’ll see both steps before anything happens. <button type="button" class="ac-link" data-lv="unlock-off">Keep my order</button></p>`;
    } else if (h.hold > 0 && locked.length && type === 'market') {
      html += `<p class="lv-sbox-note">${h.avail > 1e-9 ? `${qty(h.hold)} ${esc(c)} is` : `All your ${esc(c)} is`} held by your open ${lk ? esc(lk.type.toLowerCase()) : ''} order${lk ? ` (${esc(lk.price)})` : ''}, so Coinbase can’t sell ${h.avail > 1e-9 ? 'that part' : 'it'} until the order is cancelled.</p>
        <button type="button" class="ap-btn ghost lv-unlock" data-lv="unlock">Cancel that order and sell all</button>`;
    }
    if (box.innerHTML !== html) box.innerHTML = html;
  }

  function sellBase(c, px) {
    const h = holding(c);
    if (!h) return 0;
    if (S.unlock) return h.avail + h.hold;
    if (S.sellAll) return h.avail;
    const amt = num(form().elements.amt.value);
    return isFinite(amt) && px > 0 ? Math.min(amt / px, h.avail) : 0;
  }
  function bracketPlan() {
    const f = form(), c = coinOf(), bid = bidOf(c);
    const up = num(f.elements.up.value), dn = num(f.elements.dn.value);
    if (!isFinite(bid)) return { err: 'Getting the price…' };
    const base = sellBase(c, bid);
    if (!(base > 0)) return { err: holding(c) ? 'Enter how much to sell, or press Max.' : `You don’t hold any ${c}.` };
    if (!(up > 0) || !(dn > 0)) return { err: 'Enter how many dollars up and down to sell at.' };
    const value = base * bid;
    if (dn >= value) return { err: `The down amount must be less than what it’s worth now (${usd(value, 2)}).` };
    return { base, value, target: (value + up) / base, stop: (value - dn) / base, upD: up, dnD: dn };
  }

  async function buildOrder() {
    const f = form(), c = coinOf();
    if (!c) throw new Error('Pick a coin first.');
    const type = f.elements.type.value, side = S.side;
    const amt = num(f.elements.amt.value);
    const quote = quoteFor(side, amt);
    const pid = c + '-' + quote;
    let prod;
    try { prod = await product(pid); } catch (e) { if (/not allowed|doesn.t trade|not found|invalid/i.test(e.message)) throw new Error(`Coinbase doesn’t trade ${pid}.`); throw e; }
    const isS = stk(c);
    if (prod.trading_disabled || prod.is_disabled || (!isS && prod.status && prod.status !== 'online')) throw new Error(`Trading in ${c} is paused on Coinbase right now.`);
    const bInc = prod.base_increment, qInc = prod.quote_increment, pInc = prod.price_increment || prod.quote_increment;
    if (isS) await TDStocks.quote([c]).catch(() => {}); else await loadPrices([c + '-USD']).catch(() => {});
    const p = { bid: bidOf(c), ask: askOf(c) };
    const cfg = {};
    let base, limit;
    if (type === 'limit') {
      limit = num(f.elements.limit.value);
      if (!(limit > 0)) throw new Error('Enter your limit price.');
    }
    if (side === 'BUY') {
      if (!(amt > 0)) throw new Error('Enter how many dollars to spend.');
      if (isS && amt < 1) throw new Error('The smallest stock order on Coinbase is $1.');
      if (amt > cash(quote) + 1e-9) throw new Error(`That’s more than your ${usd(cash(quote), 2)} ${quote} available.`);
      if (type === 'market') cfg.market_market_ioc = { quote_size: step(amt, qInc) };
      else { base = step(amt / limit, bInc); cfg.limit_limit_gtc = { base_size: base, limit_price: step(limit, pInc, 'near'), post_only: false }; }
    } else {
      const h = holding(c);
      if (S.unlock && type === 'market') {
        const locked = lockedOrders(c);
        if (!h || !locked.length) { S.unlock = false; throw new Error('That order is no longer open. Check your orders and try again.'); }
        base = step(h.avail + h.hold, bInc);
        cfg.market_market_ioc = { base_size: base };
        return { product_id: pid, side, order_configuration: cfg, coin: c, quote, type, px: p, bInc, unlock: { ids: locked.map((o) => o.order_id), what: locked.map((o) => { const d = describe(o); return `${d.type.toLowerCase()} order (${d.price})`; }).join(', ') } };
      }
      if (isS && !(h && h.avail > 0)) throw new Error(`Trade Desk can’t see any ${c} shares in your Coinbase. If you own ${c}, you can sell it in the Coinbase app.`);
      if (!h || !(h.avail > 0)) throw new Error(h && h.hold > 0 ? `All your ${c} is held by an open order. Press “Cancel that order and sell all”, or cancel the order first.` : `You don’t have any ${c} available to sell.`);
      if (type === 'bracket') {
        const b = bracketPlan();
        if (b.err) throw new Error(b.err);
        base = step(b.base, bInc);
        cfg.trigger_bracket_gtc = { base_size: base, limit_price: step(b.target, pInc, 'up'), stop_trigger_price: step(b.stop, pInc, 'down') };
      } else {
        const px = type === 'limit' ? limit : p.bid;
        if (!S.sellAll && !(amt > 0)) throw new Error('Enter how many dollars to sell, or press Max.');
        base = step(sellBase(c, px), bInc);
        if (type === 'market') cfg.market_market_ioc = { base_size: base };
        else cfg.limit_limit_gtc = { base_size: base, limit_price: step(limit, pInc, 'near'), post_only: false };
      }
    }
    const size = cfg[Object.keys(cfg)[0]].base_size;
    if (size !== undefined && !(num(size) > 0)) throw new Error(isS ? 'That amount is too small for this stock.' : 'That amount is too small for this coin.');
    if (size !== undefined && num(prod.base_min_size) > 0 && num(size) < num(prod.base_min_size)) throw new Error(`That’s below Coinbase’s minimum of ${prod.base_min_size} ${c}.`);
    return { product_id: pid, side, order_configuration: cfg, coin: c, quote, type, px: p, stock: isS };
  }

  /* ---------- Preview, then Confirm ---------- */
  const dlg = document.createElement('dialog');
  dlg.className = 'ac-dlg lv-dlg';
  root.appendChild(dlg);

  async function preview() {
    const f = form(), errEl = $('#lvTkErr'), go = $('#lvGo');
    errEl.hidden = true; go.disabled = true; go.textContent = 'Checking with Coinbase…';
    try {
      const o = await buildOrder();
      let pv;
      try { pv = await cb('POST', '/orders/preview', { body: { product_id: o.product_id, side: o.side, order_configuration: o.order_configuration } }); }
      catch (e) { if (!o.stock || e.auth) throw e; pv = { own: true }; }
      showPreview(o, pv);
    } catch (e) {
      errEl.textContent = e.message; errEl.hidden = false;
    } finally { go.disabled = false; syncTicket(false); void f; }
  }

  function showPreview(o, pv) {
    const k = Object.keys(o.order_configuration)[0], c = o.order_configuration[k];
    // when the coins are still held by the order we're about to cancel, Coinbase's preview says "not enough": expected here
    const errs = (pv.errs || []).filter((e) => !(o.unlock && /INSUFFICIENT/.test(e))).map(plainReason).filter(Boolean);
    const warn = (pv.warning || []).filter((w) => w && w !== 'UNKNOWN').map((w) => ({ BIG_ORDER: 'This is a large order compared to normal trading in this coin.', SMALL_ORDER: 'This is a very small order.' }[w] || plainReason(w)));
    const estPx = num(pv.est_average_filled_price) || (o.side === 'BUY' ? o.px.ask : o.px.bid);
    let fee = num(pv.commission_total), total = num(pv.order_total), qs = num(pv.quote_size), bs = num(pv.base_size);
    if (pv.own) {
      // no estimate from Coinbase (stocks): work it out from the last price; the fee shows after it fills
      qs = c.quote_size ? num(c.quote_size) : num(c.base_size) * (o.type === 'limit' ? num(c.limit_price) : estPx);
      bs = c.base_size ? num(c.base_size) : qs / estPx;
      total = qs;
    }
    const U = o.stock ? ['share', 'shares'] : ['coin', 'coins'];
    if (o.unlock) { bs = num(c.base_size); if (!(qs > 0)) qs = bs * estPx; if (!(fee >= 0)) fee = qs * feeRate(); }
    const kind = o.dip ? 'Wait for a dip' : { market: 'Market (right now)', limit: 'Limit', bracket: 'Target + stop' }[o.type];
    const rows = [['Order', `${o.side === 'BUY' ? 'Buy' : 'Sell'} ${o.coin} · ${kind}`]];
    if (o.dip) rows.push(['Buys when', `the price drops ${o.dip.pct}% from ${usd(o.dip.ref)} to ${usd(num(c.limit_price))}`]);
    if (o.dip && o.dip.sp) rows.push(['Then sells', `at ${usd(o.dip.sp.target)} (about +${usd(o.dip.sp.up, 2)}) or ${usd(o.dip.sp.stop)} (about −${usd(o.dip.sp.dn, 2)}), after fees, once the buy fills`]);
    if (o.unlock) rows.push(['Step 1', `Cancels your ${o.unlock.what}`], ['Step 2', `Sells all ${qty(num(c.base_size))} ${o.coin} at market right away`]);
    if (o.type === 'bracket') {
      const base = num(c.base_size), tgt = num(c.limit_price), stp = num(c.stop_trigger_price), now = base * (o.px.bid || 0);
      rows.push(['Selling', `${qty(base)} ${o.coin}`], ['Worth now', usd(now, 2)],
        ['Sells at target', `${usd(tgt)} per coin, about ${usd(base * tgt, 2)} (${signed(base * tgt - now)})`],
        ['Sells at stop', `${usd(stp)} per coin, about ${usd(base * stp, 2)} (${signed(base * stp - now)})`],
        ['Fee', isFinite(fee) && fee > 0 ? `about ${usd(fee, 2)}` : 'charged when it sells'],
        ['Stays open', 'until one side fills or you cancel it']);
    } else if (o.side === 'BUY') {
      rows.push([o.type === 'limit' ? 'Your price' : 'Est. price', usd(o.type === 'limit' ? num(c.limit_price) : estPx)],
        ['You get about', o.stock ? `${qty(bs)} ${o.coin} ${bs === 1 ? U[0] : U[1]}` : `${qty(bs)} ${o.coin}`], ['Fee', pv.own ? 'shown by Coinbase after it fills' : usd(fee, 2)], [pv.own ? 'You pay' : 'You pay (incl. fee)', usd(isFinite(total) ? total : qs, 2)], ['Paid from', o.quote]);
    } else {
      const gross = isFinite(qs) ? qs : bs * estPx;
      rows.push(['Selling', `${qty(bs || num(c.base_size))} ${o.coin}`], [o.type === 'limit' ? 'Your price' : 'Est. price', usd(o.type === 'limit' ? num(c.limit_price) : estPx)],
        ['Worth about', usd(gross, 2)], ['Fee', pv.own ? 'shown by Coinbase after it fills' : usd(fee, 2)], [pv.own ? 'You get about (before any fee)' : 'You get about', usd(gross - (fee || 0), 2)]);
      const b = S.book[o.coin];
      if (b && b.qty > 0) {
        const sold = bs || num(c.base_size), res = gross - (fee || 0) - (b.cost / b.qty) * Math.min(sold, b.qty);
        rows.push(['Result vs. what you paid', `${signed(res, 2)} (from your average buy price of ${usd(b.cost / b.qty)})`]);
      }
    }
    if (o.stock) {
      const q = TDStocks.get(o.coin);
      rows.push(['Market', q ? TDStocks.hours(q) : 'US stock market hours']);
      if (o.type === 'limit') rows.push(['Stays open', 'for the trading day, until it fills at your price or you cancel it']);
    } else if (o.type === 'limit') rows.push(['Stays open', o.dip ? `on Coinbase, even with Trade Desk closed, until the price drops that far${o.dip.exp ? `, you cancel it, or ${new Date(c.end_time).toLocaleDateString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} (then it cancels itself)` : ' or you cancel it'}. If it never drops that far, nothing is bought.` : 'until it fills at your price or you cancel it']);
    dlg.innerHTML = `<form method="dialog" class="ac-box">
      <button class="ac-x" value="no" aria-label="Close">×</button>
      <h2>Check your order</h2>
      <p class="ac-sub">This is a real order on your Coinbase account. ${pv.own ? 'Coinbase doesn’t give estimates for stock orders, so these numbers come from the last stock price; the final price can differ.' : 'Estimates come from Coinbase; the final price can differ a little.'}</p>
      <dl class="lv-pv">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
      ${warn.length ? `<p class="lv-note">${warn.map(esc).join(' ')}</p>` : ''}
      ${o.unlock ? `<p class="lv-note">Your automatic sell points for ${esc(o.coin)} go away when the order is cancelled. If the sale then fails, your ${esc(o.coin)} stays in your account without them.</p>` : ''}
      ${errs.length ? `<p class="ac-msg">${errs.map(esc).join(' ')}</p>` : ''}
      <p class="ac-msg" id="lvPvErr" hidden></p>
      <div class="lv-pv-btns"><button class="ac-btn ghost" value="no">Cancel</button><button type="button" class="ac-go ${o.side === 'SELL' ? 'sell' : ''}" id="lvConfirm" ${errs.length ? 'disabled' : ''}>${o.unlock ? 'Confirm: cancel and sell' : `Confirm ${o.side === 'BUY' ? 'buy' : 'sell'}`}</button></div>
    </form>`;
    dlg.showModal();
    dlg.querySelector('#lvConfirm').addEventListener('click', async (ev) => {
      const b = ev.currentTarget, er = dlg.querySelector('#lvPvErr');
      b.disabled = true; b.textContent = 'Placing…'; er.hidden = true;
      let cancelled = false;
      try {
        const body = { client_order_id: crypto.randomUUID(), product_id: o.product_id, side: o.side, order_configuration: o.order_configuration };
        if (o.attached_order_configuration) body.attached_order_configuration = o.attached_order_configuration;
        if (o.unlock) {
          b.textContent = 'Cancelling your order…';
          const cr = await cb('POST', '/orders/batch_cancel', { body: { order_ids: o.unlock.ids } });
          const bad = (cr.results || []).find((x) => x.success === false);
          if (bad) throw new Error('Coinbase couldn’t cancel your order, so nothing was sold. ' + (plainReason(bad.failure_reason) || ''));
          cancelled = true;
          b.textContent = 'Selling…';
          // the coins come back to "available" a moment after the cancel
          const want = num(o.order_configuration.market_market_ioc.base_size);
          let avail = 0;
          for (let i = 0; i < 10; i++) {
            await new Promise((r) => setTimeout(r, i ? 700 : 300));
            await loadAccounts();
            const hh = holding(o.coin); avail = hh ? hh.avail : 0;
            if (avail >= want * 0.999) break;
          }
          const size = step(Math.min(want, avail), o.bInc);
          if (!(num(size) > 0)) throw new Error('Coinbase hasn’t released the coins yet.');
          body.order_configuration = { market_market_ioc: { base_size: size } };
        } else if (pv.preview_id) body.preview_id = pv.preview_id;
        const r = await cb('POST', '/orders', { body });
        if (!r.success) throw new Error(coinbaseMessage(r));
        dlg.close();
        toast(`Order placed: ${o.side === 'BUY' ? 'buy' : 'sell'} ${o.coin}.`);
        const f = form(); if (f) f.elements.amt.value = '';
        S.sellAll = false; S.unlock = false; S.histAt = 0;
        setTimeout(() => refresh(true), 800);
        setTimeout(() => refresh(true), 4000);
      } catch (e) {
        if (cancelled) {
          er.textContent = `Your order was cancelled, but the sale didn’t go through: ${e.message} Your ${o.coin} is still in your account, now without automatic sell points.`;
          er.hidden = false; b.disabled = true; b.textContent = 'Not sold';
          S.unlock = false; S.sellAll = false; refresh(true);
          return;
        }
        er.textContent = e.message; er.hidden = false; b.disabled = false; b.textContent = 'Try again';
      }
    });
  }

  /* ---------- Wait for a dip: a limit buy a set % below the price now ---------- */
  const dipDlg = document.createElement('dialog');
  dipDlg.className = 'ac-dlg lv-dlg';
  root.appendChild(dipDlg);
  function dipPlan() {
    const c = coinOf(), ref = askOf(c), pct = num(dipDlg.querySelector('[name=dpct]').value), amt = num(dipDlg.querySelector('[name=damt]').value);
    const fr = feeRate(), price = ref * (1 - pct / 100);
    const quote = quoteFor('BUY', amt);
    if (!isFinite(ref)) return { err: 'Getting the price…' };
    if (!(pct > 0)) return { err: 'Enter how far the price should drop, in %.' };
    if (pct >= 90) return { err: 'Pick a drop under 90%.' };
    if (!(amt > 0)) return { err: 'Enter how many dollars to spend.' };
    if (amt > cash(quote) + 1e-9) return { err: `That’s more than your ${usd(cash(quote), 2)} available.` };
    const coins = amt / (price * (1 + fr)), out = { c, ref, pct, amt, price, quote, fr, coins, fee: amt - amt / (1 + fr) };
    const v = (n) => dipDlg.querySelector(`[name=${n}]`);
    out.exp = num(v('dexp').value) || 0;
    if (v('dsp').checked) {
      const up = num(v('dup').value), dn = num(v('ddn').value);
      if (!(up > 0) || !(dn > 0)) return { err: 'Enter how many dollars up and down to sell at, or switch off sell points.' };
      if (dn >= amt) return { err: `The down amount must be less than the ${usd(amt, 2)} you spend.` };
      // sell prices that give back what you spent, plus or minus your amounts, after the sell fee
      out.sp = { up, dn, target: (amt + up) / (coins * (1 - fr)), stop: (amt - dn) / (coins * (1 - fr)) };
      if (!(out.sp.stop < price)) return { err: 'That down amount is too small: the stop would be above the dip price. Try a bigger number.' };
    }
    return out;
  }
  function paintDip() {
    const d = dipPlan(), out = dipDlg.querySelector('#dpOut'), go = dipDlg.querySelector('#dpGo'), c = coinOf();
    const now = dipDlg.querySelector('#dpNow'), ref = askOf(c);
    if (now) now.textContent = isFinite(ref) ? usd(ref) : '…';
    for (const x of dipDlg.querySelectorAll('[data-dp]')) x.setAttribute('aria-pressed', String(num(x.dataset.dp) === num(dipDlg.querySelector('[name=dpct]').value)));
    if (d.err) { out.innerHTML = `<p class="lv-mute">${esc(d.err)}</p>`; go.disabled = true; return; }
    go.disabled = false;
    out.innerHTML = `<dl class="lv-pv">
      <div><dt>Buys at</dt><dd><b>${usd(d.price)}</b> per coin</dd></div>
      <div><dt>That’s</dt><dd>${d.pct}% below ${usd(d.ref)} now</dd></div>
      <div><dt>You’d get about</dt><dd>${qty(d.coins)} ${esc(d.c)}</dd></div>
      <div><dt>Fee (est. ${(d.fr * 100).toFixed(2)}%)</dt><dd>${usd(d.fee, 2)}</dd></div>
      <div><dt>You pay (incl. fee)</dt><dd>${usd(d.amt, 2)}</dd></div>
      ${d.sp ? `<div><dt>Then sells at</dt><dd><span class="up">${usd(d.sp.target)} (+${usd(d.sp.up, 2)})</span> or <span class="dn">${usd(d.sp.stop)} (−${usd(d.sp.dn, 2)})</span></dd></div>` : ''}
      <div><dt>Cancels itself</dt><dd>${d.exp ? `if not bought by ${esc(new Date(Date.now() + d.exp * 864e5).toLocaleDateString([], { month: 'short', day: 'numeric' }))}` : 'never (you cancel it)'}</dd></div>
    </dl>`;
    paintLows();
  }
  // recent lows, as plain facts, to compare the dip with
  const LOWS = {};
  async function loadLows(c) {
    if (LOWS[c] && Date.now() - LOWS[c].at < 300000) return;
    try {
      const r = await TDWeb.callTool('Coinbase', 'coinbase_products_candles', { product_id: c + '-USD', granularity: '1h', limit: 168 });
      const cs = (r.candles || []).map((k) => ({ t: +k.start * 1000, l: +k.low })).filter((k) => k.t > 0 && k.l > 0);
      if (!cs.length) return;
      const now = Date.now(), low = (ms) => Math.min(...cs.filter((k) => k.t >= now - ms).map((k) => k.l));
      LOWS[c] = { at: now, d1: low(864e5), d7: low(7 * 864e5), days: Math.round((now - Math.min(...cs.map((k) => k.t))) / 864e5) };
    } catch {}
  }
  function paintLows() {
    const el = dipDlg.querySelector('#dpLows'); if (!el) return;
    const c = coinOf(), L = LOWS[c], ref = askOf(c), d = dipPlan();
    if (!L || !isFinite(ref)) { el.innerHTML = '<span class="lv-mute">Getting recent lows…</span>'; return; }
    const pc = (x) => { const v = (x / ref - 1) * 100; return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`; };
    const reached = (x) => (d && !d.err ? (x <= d.price ? ' · your dip price was reached' : ' · didn’t reach your dip price') : '');
    el.innerHTML = `<span>Lowest last 24h: <b>${usd(L.d1)}</b> (${pc(L.d1)})${reached(L.d1)}</span><span>Lowest last ${L.days >= 6 ? '7 days' : L.days + ' days'}: <b>${usd(L.d7)}</b> (${pc(L.d7)})${reached(L.d7)}</span>`;
  }
  function openDip() {
    const c = coinOf();
    if (S.view !== 'desk') { toast('Connect your Coinbase on Home first.'); return; }
    if (!c) { toast('Pick a coin first.'); return; }
    dipDlg.innerHTML = `<form method="dialog" class="ac-box" id="dpF">
      <button class="ac-x" value="no" aria-label="Close">×</button>
      <h2>Wait for a dip: ${esc(c)}</h2>
      <p class="ac-sub">Pick how far the price should drop and how much to spend. Coinbase buys it automatically if the price gets there.</p>
      <p class="lv-dp-now">Buy price now <b id="dpNow">…</b></p>
      <label class="ac-f"><span>Buy when it drops (%)</span><input name="dpct" inputmode="decimal" placeholder="5" value="5"></label>
      <div class="lv-pcts" role="group" aria-label="Quick drops">${[2, 5, 10, 15, 20].map((p) => `<button type="button" data-dp="${p}">${p}%</button>`).join('')}</div>
      <label class="ac-f"><span>Amount in dollars (incl. fee)</span><input name="damt" inputmode="decimal" placeholder="10.00"></label>
      <p class="lv-avail">Cash to trade: ${usd(cash(), 2)}</p>
      <p class="lv-dp-lows" id="dpLows"></p>
      <label class="lv-dp-chk"><input type="checkbox" name="dsp" checked> Then sell automatically when up or down</label>
      <div class="lv-two" id="dpSp">
        <label class="ac-f"><span>Sell when up $</span><input name="dup" inputmode="decimal" value="10"></label>
        <label class="ac-f"><span>Sell when down $</span><input name="ddn" inputmode="decimal" value="10"></label>
      </div>
      <label class="ac-f"><span>Cancel it if not bought within</span><select name="dexp"><option value="1">1 day</option><option value="7" selected>1 week</option><option value="30">30 days</option><option value="0">Never (I’ll cancel it)</option></select></label>
      <div id="dpOut"></div>
      <p class="ac-msg" id="dpErr" hidden></p>
      <p class="lv-fine">This places a limit buy on Coinbase. It waits there, even with Trade Desk closed, until the price drops that far or you cancel it. Your dollars are set aside while it waits. If the price never drops that far, nothing is bought.</p>
      <div class="lv-pv-btns"><button class="ac-btn ghost" value="no">Cancel</button><button type="submit" class="ac-go" id="dpGo">Preview dip buy</button></div>
    </form>`;
    dipDlg.showModal();
    loadPrices([c + '-USD']).then(paintDip).catch(() => {});
    loadLows(c).then(paintLows);
    paintDip();
    dipDlg.querySelector('[name=damt]').focus();
  }
  dipDlg.addEventListener('input', () => { const sp = dipDlg.querySelector('#dpSp'); if (sp) sp.hidden = !dipDlg.querySelector('[name=dsp]').checked; paintDip(); });
  dipDlg.addEventListener('change', paintDip);
  dipDlg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dp]'); if (!b) return;
    dipDlg.querySelector('[name=dpct]').value = b.dataset.dp; paintDip();
  });
  dipDlg.addEventListener('submit', async (e) => {
    if (e.submitter && e.submitter.value === 'no') return;
    e.preventDefault();
    const go = dipDlg.querySelector('#dpGo'), er = dipDlg.querySelector('#dpErr');
    er.hidden = true; go.disabled = true; go.textContent = 'Checking with Coinbase…';
    try {
      await loadPrices([coinOf() + '-USD']).catch(() => {});
      const d = dipPlan();
      if (d.err) throw new Error(d.err);
      const pid = d.c + '-' + d.quote;
      let prod;
      try { prod = await product(pid); } catch (x) { throw new Error(`Coinbase doesn’t trade ${pid}.`); }
      if (prod.trading_disabled || prod.is_disabled || (prod.status && prod.status !== 'online')) throw new Error(`Trading in ${d.c} is paused on Coinbase right now.`);
      const pInc = prod.price_increment || prod.quote_increment;
      const limit = step(d.price, pInc, 'down'), base = step(d.amt / (num(limit) * (1 + d.fr)), prod.base_increment);
      if (!(num(base) > 0) || (num(prod.base_min_size) > 0 && num(base) < num(prod.base_min_size))) throw new Error(`That amount is below Coinbase’s minimum for ${d.c}.`);
      const cfg = d.exp
        ? { limit_limit_gtd: { base_size: base, limit_price: limit, end_time: new Date(Date.now() + d.exp * 864e5).toISOString().replace(/\.\d+Z$/, 'Z'), post_only: false } }
        : { limit_limit_gtc: { base_size: base, limit_price: limit, post_only: false } };
      const o = { product_id: pid, side: 'BUY', order_configuration: cfg, coin: d.c, quote: d.quote, type: 'limit', px: { bid: bidOf(d.c), ask: d.ref }, dip: { pct: d.pct, ref: d.ref, exp: d.exp } };
      if (d.sp) {
        // re-work the sell prices from the rounded order, so up/down stay true to the dollars
        const coins = num(base), spent = coins * num(limit) * (1 + d.fr);
        const t = step((spent + d.sp.up) / (coins * (1 - d.fr)), pInc, 'up'), sl = step((spent - d.sp.dn) / (coins * (1 - d.fr)), pInc, 'down');
        if (!(num(sl) > 0) || !(num(sl) < num(limit))) throw new Error('That down amount puts the stop at or above the dip price. Try a bigger number.');
        o.attached_order_configuration = { trigger_bracket_gtc: { limit_price: t, stop_trigger_price: sl } };
        o.dip.sp = { up: d.sp.up, dn: d.sp.dn, target: num(t), stop: num(sl), spent };
      }
      const pvBody = { product_id: o.product_id, side: o.side, order_configuration: o.order_configuration };
      if (o.attached_order_configuration) pvBody.attached_order_configuration = o.attached_order_configuration;
      const pv = await cb('POST', '/orders/preview', { body: pvBody });
      dipDlg.close();
      showPreview(o, pv);
    } catch (x) {
      er.textContent = x.message; er.hidden = false;
    } finally { go.disabled = false; go.textContent = 'Preview dip buy'; }
  });

  /* ---------- Dragging lines on the chart ---------- */
  const priceText = (p) => (window.TDFmt ? TDFmt.px(p) : String(p)).replace(/,/g, '');
  const resetLines = () => { linesKey = ''; updateLines(); };
  function lineDropped(L, price) {
    const f = form();
    if (String(L.id).startsWith('al:')) {
      if (window.TDAlerts) TDAlerts.move(String(L.id).slice(3), price, bidOf(S.coin)).catch((e) => toast(e.message, 4000)).finally(resetLines);
      return;
    }
    if (String(L.id).startsWith('tk:')) {
      if (!f) return resetLines();
      if (L.id === 'tk:limit') f.elements.limit.value = priceText(price);
      else {
        const b = bracketPlan();
        if (b.err) { resetLines(); return; }
        if (L.id === 'tk:up') {
          const up = price * b.base - b.value;
          if (!(up > 0.004)) { toast('The target has to be above the current price.'); resetLines(); return; }
          f.elements.up.value = up.toFixed(2);
        } else {
          const dn = b.value - price * b.base;
          if (!(dn > 0.004) || !(price > 0)) { toast('The stop has to be below the current price.'); resetLines(); return; }
          f.elements.dn.value = dn.toFixed(2);
        }
      }
      linesKey = ''; syncTicket(false);
      return;
    }
    const [id, field] = String(L.id).split(':');
    const o = S.orders.find((x) => x.order_id === id);
    if (!o) { resetLines(); return; }
    moveOrder(o, field, price).catch((e) => { toast(e.message, 5000); resetLines(); });
  }

  // Coinbase can't edit a target + stop order in place, so moving one cancels it and places it again
  // with the new price. Shown as a preview first; nothing changes until Confirm.
  async function moveOrder(o, field, price) {
    const cfg = o.order_configuration || {}, k = Object.keys(cfg)[0], c = cfg[k] || {};
    const coin = String(o.product_id).split('-')[0];
    const prod = await product(o.product_id);
    const pInc = prod.price_increment || prod.quote_increment;
    await loadPrices([coin + '-USD']).catch(() => {});
    const bid = bidOf(coin), ask = askOf(coin);
    const np = step(price, pInc, 'near');
    const nc = { ...c, [field]: np };
    const isBr = k.startsWith('trigger_bracket');
    if (isBr) {
      if (!(num(nc.limit_price) > bid)) throw new Error('The target has to stay above the current price.');
      if (!(num(nc.stop_trigger_price) < bid)) throw new Error('The stop has to stay below the current price.');
    }
    if (num(np) === num(c[field])) { resetLines(); return; }
    const neu = { ...o, order_configuration: { [k]: nc } };
    const b = S.book[coin], avg = b && b.qty > 0 ? b.cost / b.qty : NaN, fr = feeRate();
    const before = planOf(o, avg, fr), after = planOf(neu, avg, fr);
    const base = num(c.base_size), d = describe(o);
    const what = isBr ? (field === 'limit_price' ? 'target' : 'stop') : 'limit price';
    const rows = [['Order', `Move your ${coin} ${what}`],
      ['Change', `${usd(num(c[field]))} → ${usd(num(np))} per coin`],
      ['Step 1', `Cancels your current ${d.type.toLowerCase()} order (${d.price})`],
      ['Step 2', `Places it again with ${isBr ? `target ${usd(num(nc.limit_price))} / stop ${usd(num(nc.stop_trigger_price))}` : `limit ${usd(num(np))}`}`],
      ['Amount', `${qty(base)} ${coin}`]];
    if (o.side === 'SELL' && after) {
      if (isBr) {
        rows.push(['If the target hits', isFinite(after.atT) ? `${signed(after.atT, 2)} vs. what you paid` : `about ${usd(base * num(nc.limit_price), 2)}`],
          ['If the stop hits', isFinite(after.atS) ? `${signed(after.atS, 2)} vs. what you paid` : `about ${usd(base * num(nc.stop_trigger_price), 2)}`]);
        if (before && isFinite(before.atT)) rows.push(['Before the move', `${signed(before.atT, 2)} / ${signed(before.atS, 2)}`]);
      } else rows.push(['If it fills', isFinite(after.atT) ? `${signed(after.atT, 2)} vs. what you paid` : `about ${usd(base * num(np), 2)}`]);
    } else if (o.side === 'BUY') rows.push(['You’d pay about', `${usd(base * num(np), 2)} plus fee`]);
    const warn = [];
    if (!isBr && o.side === 'SELL' && num(np) <= bid) warn.push('That price is at or below the current price, so it would probably sell right away.');
    if (!isBr && o.side === 'BUY' && num(np) >= ask) warn.push('That price is at or above the current price, so it would probably buy right away.');
    dlg.innerHTML = `<form method="dialog" class="ac-box">
      <button class="ac-x" value="no" aria-label="Close">×</button>
      <h2>Move your ${esc(what)}?</h2>
      <p class="ac-sub">Coinbase can’t change this order in place, so Trade Desk cancels it and places it again at the new price.</p>
      <dl class="lv-pv">${rows.map(([a, v]) => `<div><dt>${esc(a)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${warn.length ? `<p class="lv-note">${warn.map(esc).join(' ')}</p>` : ''}
      <p class="lv-note">For a moment between the two steps your ${esc(coin)} has no automatic sell points. If placing the new order fails, it stays that way until you set them again.</p>
      <p class="ac-msg" id="lvPvErr" hidden></p>
      <div class="lv-pv-btns"><button class="ac-btn ghost" value="no">Keep it as it was</button><button type="button" class="ac-go" id="lvConfirm">Confirm move</button></div>
    </form>`;
    let moved = false;
    dlg.addEventListener('close', () => { if (!moved) resetLines(); }, { once: true });
    dlg.showModal();
    dlg.querySelector('#lvConfirm').addEventListener('click', async (ev) => {
      const btn = ev.currentTarget, er = dlg.querySelector('#lvPvErr');
      btn.disabled = true; er.hidden = true; btn.textContent = 'Cancelling the old order…';
      let cancelled = false;
      try {
        const cr = await cb('POST', '/orders/batch_cancel', { body: { order_ids: [o.order_id] } });
        const bad = (cr.results || []).find((x) => x.success === false);
        if (bad) throw new Error('Coinbase couldn’t cancel the old order, so nothing changed. ' + (plainReason(bad.failure_reason) || ''));
        cancelled = true;
        btn.textContent = 'Placing the new order…';
        // the coins (or cash) come back a moment after the cancel; retry while Coinbase catches up
        let r, lastErr;
        for (let i = 0; i < 8; i++) {
          await new Promise((res) => setTimeout(res, i ? 800 : 400));
          try {
            r = await cb('POST', '/orders', { body: { client_order_id: crypto.randomUUID(), product_id: o.product_id, side: o.side, order_configuration: { [k]: nc } } });
            if (r.success) break;
            lastErr = new Error(coinbaseMessage(r));
            if (!/INSUFFICIENT|insufficient|not enough|hold/i.test(JSON.stringify(r))) break;
          } catch (e) { lastErr = e; if (!/insufficient|not enough/i.test(e.message)) break; }
        }
        if (!r || !r.success) throw lastErr || new Error('Coinbase didn’t accept the new order.');
        moved = true;
        dlg.close();
        toast(`Moved: ${coin} ${what} is now ${usd(num(np))}.`);
        S.histAt = 0;
        setTimeout(() => refresh(true), 600);
        setTimeout(() => refresh(true), 3000);
      } catch (e) {
        if (cancelled) {
          moved = true;
          er.textContent = `Your old order was cancelled, but the new one wasn’t placed: ${e.message} Your ${coin} is in your account without automatic sell points. Set them again from the Trade ticket.`;
          er.hidden = false; btn.textContent = 'Not placed';
          refresh(true);
          return;
        }
        er.textContent = e.message; er.hidden = false; btn.disabled = false; btn.textContent = 'Try again';
      }
    });
  }

  async function cancelOrder(id, btn) {
    const o = S.orders.find((x) => x.order_id === id);
    const d = o ? describe(o) : null;
    if (!confirm(`Cancel this order?\n\n${o ? `${o.side === 'SELL' ? 'Sell' : 'Buy'} ${o.product_id} · ${d.type} · ${d.amt} · ${d.price}` : id}`)) return;
    btn.disabled = true; btn.textContent = 'Cancelling…';
    try {
      const r = await cb('POST', '/orders/batch_cancel', { body: { order_ids: [id] } });
      const res = (r.results || [])[0];
      if (res && res.success === false) throw new Error(plainReason(res.failure_reason) || 'Coinbase couldn’t cancel it.');
      toast('Order cancelled.');
      setTimeout(() => refresh(true), 600);
    } catch (e) { btn.disabled = false; btn.textContent = 'Cancel'; alert(e.message); }
  }

  function toast(text, ms = 3200, kind = '') {
    let stack = root.querySelector('.lv-stack');
    if (!stack) { stack = document.createElement('div'); stack.className = 'lv-stack'; stack.setAttribute('aria-live', 'polite'); root.appendChild(stack); }
    const t = document.createElement('div');
    t.className = 'lv-toast' + (kind ? ' ' + kind : ''); t.setAttribute('role', 'status'); t.textContent = text;
    stack.appendChild(t);
    while (stack.children.length > 4) stack.firstElementChild.remove();
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 500);
  }

  /* ---------- Connect and disconnect ---------- */
  // Checks a pasted key step by step and shows each result, so a problem says exactly what to fix.
  // save=false is "Test my key": nothing is stored.
  async function checkKey(f, save) {
    const list = $('#lvChecks'), btns = f.querySelectorAll('button');
    const items = [];
    const draw = () => { list.hidden = false; list.innerHTML = items.map(([st, t, d]) => `<li class="${st}"><span class="lv-ck" aria-hidden="true">${st === 'ok' ? '✓' : st === 'bad' ? '✕' : st === 'warn' ? '!' : '…'}</span><div><b>${esc(t)}</b>${d ? `<small>${esc(d)}</small>` : ''}</div></li>`).join(''); };
    const addCheck = (t) => { items.push(['run', t, '']); draw(); return items.length - 1; };
    const done = (i, st, d = '') => { items[i][0] = st; items[i][2] = d; draw(); };
    const old = $('.lv-connect .ac-msg'); if (old) old.remove();
    btns.forEach((b) => { b.disabled = true; });
    const prevKey = S.key;
    let k, ok = false;
    try {
      let i = addCheck('Key looks right');
      try { k = await readKey(f.elements.kname.value, f.elements.ksecret.value); done(i, 'ok', k.alg === 'ES256' ? 'ECDSA key' : 'Ed25519 key'); }
      catch (e) { done(i, 'bad', e.message); return; }
      i = addCheck('Coinbase accepts the key');
      let perms;
      S.key = k;
      try { perms = await cb('GET', '/key_permissions'); done(i, 'ok'); }
      catch (e) { done(i, 'bad', e.message); return; }
      i = addCheck('Can see your account (View)');
      if (!perms.can_view) { done(i, 'bad', 'Switch on View for this key on Coinbase.'); return; }
      done(i, 'ok');
      i = addCheck('Can place orders (Trade)');
      done(i, perms.can_trade ? 'ok' : 'warn', perms.can_trade ? '' : 'Trade is off: you’ll see your account but can’t place orders. Make a new key with Trade on to trade here.');
      i = addCheck('Can’t move money out (Transfer off)');
      if (perms.can_transfer) { done(i, 'bad', 'This key can transfer money out of your Coinbase, so Trade Desk won’t use it. Delete it on Coinbase and make one with only View and Trade.'); return; }
      done(i, 'ok');
      i = addCheck('Portfolio');
      done(i, 'ok', perms.portfolio_type ? `Uses your ${String(perms.portfolio_type).toLowerCase() === 'default' ? 'main (Default)' : String(perms.portfolio_type).toLowerCase()} portfolio` : 'Found');
      ok = true;
      if (!save) { items.push(['ok', 'Your key is ready', 'Press Connect Coinbase to start using it.']); draw(); return; }
      f.elements.ksecret.value = '';
      S.perms = perms;
      await saveKey(S.uid, { name: k.name, alg: k.alg, key: k.key, added: Date.now() });
      S.view = 'desk'; S.loaded = false;
      paint(); loadFee(); refresh(true);
      toast('Coinbase connected.');
    } finally {
      if (!(ok && save)) { S.key = prevKey && S.view === 'desk' ? prevKey : null; btns.forEach((b) => { b.disabled = false; }); }
    }
  }
  const connect = (f) => checkKey(f, true);
  async function disconnect() {
    if (!confirm('Disconnect Coinbase from Trade Desk on this device? Your Coinbase account and orders aren’t changed. You can also delete the key on Coinbase’s API key page.')) return;
    try { await dropKey(S.uid); } catch {}
    S.key = null; S.perms = null; S.accounts = []; S.orders = []; S.fills = []; S.hist = []; S.book = {}; S.loaded = false;
    if (unwatchHold) { unwatchHold(); unwatchHold = null; holdKey = ''; }
    S.view = 'connect'; paint();
  }

  /* ---------- Clicks and typing ---------- */
  const ours = (el) => homeEl.contains(el) || tradeEl.contains(el) || invite.contains(el);
  root.addEventListener('toggle', (e) => {
    const d = e.target; if (!d.matches || !d.matches('.lv-pc-more')) return;
    if (d.open) S.moreOpen.add(d.dataset.more); else S.moreOpen.delete(d.dataset.more);
  }, true);
  $('#tdBack').addEventListener('click', () => { if (window.trShowTab) trShowTab(S.stock ? 'tab-stocks' : 'tab-markets', true); });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lv],button[data-side],[data-tf]');
    if (!b || !ours(b)) return;
    if (b.dataset.tf) {
      S.tf = b.dataset.tf; store_('td-tf', S.tf);
      for (const x of root.querySelectorAll('#tdTf [data-tf]')) x.setAttribute('aria-pressed', String(x.dataset.tf === S.tf));
      const n = $('#tdTfName'); if (n) n.textContent = TF_NAME[S.tf];
      loadCandles();
      return;
    }
    if (b.dataset.side) { S.side = b.dataset.side; S.sellAll = false; S.unlock = false; syncTicket(); return; }
    const f = form();
    switch (b.dataset.lv) {
      case 'login': { const lb = [...document.querySelectorAll('.ac-slot button')].find((x) => /log in/i.test(x.textContent)); if (lb) lb.click(); break; }
      case 'refresh': S.histAt = 0; refresh(true); break;
      case 'testkey': { const kf = $('#lvKeyF'); if (kf) checkKey(kf, false); break; }
      case 'alerts': toggleAlerts(); break;
      case 'disconnect': disconnect(); break;
      case 'cancel': cancelOrder(b.dataset.id, b); break;
      case 'buy': case 'sell': open(b.dataset.c, b.dataset.lv.toUpperCase()); break;
      case 'dip': openDip(); break;
      case 'unlock': {
        if (!f) break;
        S.side = 'SELL'; S.unlock = true; S.sellAll = true; f.elements.type.value = 'market';
        syncTicket();
        break;
      }
      case 'unlock-off': { if (f) f.elements.amt.value = ''; S.unlock = false; S.sellAll = false; syncTicket(); break; }
      case 'pct': {
        if (!f) break;
        const p = +b.dataset.p / 100, c = coinOf();
        if (S.side === 'BUY') { f.elements.amt.value = (Math.floor(Math.max(cash('USD'), cash('USDC')) * p * 100) / 100).toFixed(2); S.sellAll = false; }
        else {
          const h = holding(c), bid = bidOf(c);
          if (h) { S.sellAll = p === 1; f.elements.amt.value = isFinite(bid) ? (Math.floor(h.avail * bid * p * 100) / 100).toFixed(2) : ''; }
        }
        syncTicket();
        break;
      }
    }
  });
  root.addEventListener('input', (e) => {
    if (!ours(e.target)) return;
    if (e.target.name === 'amt') { S.sellAll = false; S.unlock = false; }
    if (e.target.closest('#lvTk')) syncTicket();
  });
  const coinIn = $('#tdCoin');
  coinIn.addEventListener('change', () => setCoin(coinIn.value));
  coinIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); setCoin(coinIn.value); coinIn.blur(); } if (e.key === 'Escape') { coinIn.value = S.coin; coinIn.blur(); } });
  coinIn.addEventListener('focus', () => coinIn.select());
  coinIn.addEventListener('blur', () => { if (!coinIn.value.trim()) coinIn.value = S.coin; });
  // the key file Coinbase downloads (cdp_api_key.json): fill both boxes from it, then test it
  root.addEventListener('change', async (e) => {
    if (e.target.name !== 'kfile' || !e.target.files || !e.target.files[0]) return;
    const f = e.target.form, file = e.target.files[0];
    e.target.value = '';
    if (file.size > 20000) { toast('That file is too big to be a Coinbase key.'); return; }
    const t = tidy(await file.text()).trim();
    try { const j = JSON.parse(t); f.elements.kname.value = String(j.name || j.id || ''); f.elements.ksecret.value = String(j.privateKey || ''); }
    catch { if (/PRIVATE KEY/.test(t)) f.elements.ksecret.value = t; else { toast('That file isn’t a Coinbase key file.'); return; } }
    checkKey(f, false);
  });
  root.addEventListener('submit', (e) => {
    if (!ours(e.target)) return;
    e.preventDefault();
    if (e.target.id === 'lvKeyF') connect(e.target);
    if (e.target.id === 'lvTk') preview();
  });

  // live prices: move the chart and the numbers with every tick
  let liveT = null, headT = null;
  if (window.TDStream) TDStream.on((id, t) => {
    const c = id.split('-')[0];
    if (id === S.coin + '-USD') {
      if (chart && candleAt) chart.tick(t.price, t.t, t.size);
      if (!headT) headT = setTimeout(() => { headT = null; paintHead(); syncTicket(false); }, 250);
    }
    if (S.view === 'desk' && S.loaded && (c === S.coin || holding(c)) && !liveT) {
      liveT = setTimeout(() => {
        liveT = null;
        if (document.hidden) return;
        if (root.dataset.tab === 'tab-home') { paintSummary(); for (const p of positions()) updateCard(p); }
        if (root.dataset.tab === 'tab-trade' && c === S.coin) paintTradePosLive();
      }, 500);
    }
  });
  // the position box on Trade has no buttons except Cancel, so a light repaint is fine
  let posAt = 0;
  function paintTradePosLive() { if (Date.now() - posAt > 2000) { posAt = Date.now(); paintTradePos(); } }

  /* ---------- Start ---------- */
  function open(sym, side, opts = {}) {
    setCoin(sym, { side: side || undefined, focus: !!side && S.view === 'desk', stock: opts.stock === undefined ? false : !!opts.stock });
    if (window.trShowTab) window.trShowTab('tab-trade', true);
  }
  window.TDLive = {
    forgetAll: () => dropAll().catch(() => {}), open,
    coin: () => S.coin, isStock: () => S.stock,
    price: (c) => bidOf(c),
    // what you hold of a coin and what it cost (for "I'm up / down $X" alerts); null when unknown
    pos: (c) => { const h = holding(c); if (!h || !S.loaded) return null; const p = position(h); return p.known > 0 && isFinite(p.cost) ? { qty: p.known, cost: p.cost, fee: feeRate(), bid: p.bid, pl: p.pl } : null; },
    lines: () => resetLines(),
    toast: (t, ms, k) => toast(t, ms, k),
    lineY: (id) => { const l = chartLines().find((x) => x.id === id); return l && chart ? chart.yOf(l.price) : NaN; } };
  document.addEventListener('td:tab', (e) => {
    if (e.detail === 'tab-trade') { if (!candleAt) loadCandles(); else if (Date.now() - candleAt > 300000) loadCandles(true); if (chart) requestAnimationFrame(() => chart.redraw()); }
    if (S.view === 'desk' && (e.detail === 'tab-home' || e.detail === 'tab-trade')) refresh(true);
  });
  setCoin(S.coin);

  (A && A.ready ? A.ready : Promise.resolve(null)).then(async (user) => {
    if (!user || !sb) { S.view = 'out'; paint(); return; }
    S.uid = user.id;
    let saved = null;
    try { saved = await loadKey(S.uid); } catch {}
    if (!saved || !saved.key) { S.view = 'connect'; paint(); return; }
    S.key = { name: saved.name, alg: saved.alg, key: saved.key };
    S.view = 'desk'; paint();
    try { S.perms = await cb('GET', '/key_permissions'); if (S.perms.can_transfer) { await dropKey(S.uid); S.key = null; S.view = 'connect'; paint(); paintConnect('Your saved key can transfer money, so it was removed. Make a new key with only View and Trade.'); return; } } catch (e) { S.err = e.message; }
    loadFee(); refresh(true);
  });

  // full refresh every 20 s on Home and Trade; elsewhere, or with the page in the background, just watch for fills
  let beat = 0;
  const onDesk = () => !document.hidden && (root.dataset.tab === 'tab-home' || root.dataset.tab === 'tab-trade');
  setInterval(() => {
    if (S.view !== 'desk' || dlg.open) return;
    beat++;
    if (onDesk()) refresh(true);
    else if (document.hidden ? beat % 3 === 0 : beat % 2 === 0) refreshFills();
  }, 20000);
  // without the live feed, check prices every 5 s
  setInterval(() => { if (S.view === 'desk' && onDesk() && !dlg.open && !(window.TDStream && TDStream.live())) refresh(false); }, 5000);
  // keep the chart honest: reload its candles every 5 minutes while it's on screen
  setInterval(() => { if (root.dataset.tab === 'tab-trade' && !document.hidden && Date.now() - candleAt > 300000) loadCandles(true); }, 60000);
  document.addEventListener('visibilitychange', () => { if (S.view === 'desk' && onDesk()) refresh(true); });
})();
