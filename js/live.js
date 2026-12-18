/* Trade Desk: real trading on your own Coinbase account (Home tab).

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

   Needs accounts switched on (js/config.js) and the relay deployed. */
(() => {
  const A = window.TDAuth, C = window.TD_CONFIG || {};
  if (!A || !A.client) return;
  const sb = A.client;
  const root = document.querySelector('.tr');
  const home = document.getElementById('tab-home');
  const RELAY = C.supabaseUrl.replace(/\/$/, '') + '/functions/v1/coinbase';
  const BR = '/api/v3/brokerage';
  const CASH = new Set(['USD', 'USDC']);
  const $ = (s, el = sec) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => { const n = parseFloat(String(v ?? '').replace(/[$,\s]/g, '')); return isFinite(n) ? n : NaN; };
  const usd = (v, d) => {
    const n = Number(v);
    if (!isFinite(n)) return '—';
    const a = Math.abs(n);
    const dec = d ?? (a === 0 || a >= 1 ? 2 : a >= 0.01 ? 4 : 6);
    return (n < 0 ? '−$' : '$') + a.toLocaleString('en-US', { minimumFractionDigits: Math.min(dec, 2), maximumFractionDigits: dec });
  };
  const signed = (v) => (v > 0 ? '+' : '') + usd(v);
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
  const pemBody = (p) => p.replace(/-----[^-]+-----/g, '');

  async function readKey(nameIn, secretIn) {
    let name = String(nameIn || '').trim(), secret = String(secretIn || '').trim();
    // the whole downloaded key file pasted into either box
    for (const t of [name, secret]) {
      if (t.startsWith('{')) { try { const j = JSON.parse(t); if (j.name || j.id) name = String(j.name || j.id); if (j.privateKey) secret = String(j.privateKey); } catch {} }
    }
    if (/PRIVATE KEY/.test(name) && !/PRIVATE KEY/.test(secret)) [name, secret] = [secret, name];
    secret = secret.replace(/\\n/g, '\n').trim();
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
  const S = { uid: null, key: null, perms: null, accounts: [], prices: {}, products: {}, orders: [], fills: [], fee: null, err: '', loaded: false, side: 'BUY', sellAll: false, view: 'loading' };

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
    const d = await cb('GET', '/orders/historical/fills', { query: 'limit=10' });
    S.fills = d.fills || [];
  }
  async function loadFee() {
    try { const d = await cb('GET', '/transaction_summary'); S.fee = d.fee_tier || null; } catch {}
  }

  let busy = false;
  async function refresh(all = true) {
    if (busy || !S.key) return;
    busy = true;
    try {
      if (all) { await loadAccounts(); await Promise.all([loadOrders(), loadFills()]); }
      await loadPrices(tkProduct() ? [tkProduct()] : []);
      S.err = ''; S.loaded = true;
    } catch (e) {
      S.err = e.message;
    } finally {
      busy = false;
      paintData();
    }
  }

  /* ---------- The Home section ---------- */
  const sec = document.createElement('section');
  sec.className = 'lv';
  sec.setAttribute('aria-labelledby', 'lvT');
  home.insertBefore(sec, home.querySelector('.hm-card'));

  function paint() {
    if (S.view === 'out') {
      sec.innerHTML = `<div class="lv-invite"><div><p class="lv-k">Real trading</p><h2 id="lvT">Trade your own Coinbase account from here.</h2>
        <p>Log in, connect Coinbase with a trade-only key, and buy or sell with a preview of every order before it goes through.</p></div>
        <button type="button" class="ac-btn" data-lv="login">Log in to connect</button></div>`;
      return;
    }
    if (S.view === 'connect') { paintConnect(); return; }
    if (S.view === 'loading') { sec.innerHTML = `<div class="lv-card"><p class="lv-wait">Loading your Coinbase…</p></div>`; return; }
    paintDesk();
  }

  function paintConnect(msg = '', good = false) {
    sec.innerHTML = `<div class="lv-card lv-connect">
      <div class="lv-hd"><div><p class="lv-k"><span class="lv-dot off" aria-hidden="true"></span>Real trading · not connected</p><h2 id="lvT">Connect your Coinbase</h2>
        <p class="lv-sub">Trade your real Coinbase account right here. You make a key on Coinbase that can look and trade, but can never move money out.</p></div></div>
      <div class="lv-cols">
        <ol class="lv-steps">
          <li>Open <a href="https://portal.cdp.coinbase.com/api-keys/secret" target="_blank" rel="noopener noreferrer">Coinbase’s API key page</a> and sign in with your Coinbase account.</li>
          <li>Click <b>Create API key</b> and give it a name like “Trade Desk”.</li>
          <li>Under <b>API restrictions</b>, switch on <b>View</b> and <b>Trade</b>. Leave <b>Transfer</b> off. Trade Desk refuses keys that can transfer.</li>
          <li>Under <b>Advanced settings</b>, choose <b>ECDSA</b> as the signature algorithm.</li>
          <li>Click <b>Create</b>, then copy the <b>API key name</b> and the <b>Private key</b> into the boxes here. Coinbase only shows the private key once.</li>
        </ol>
        <form class="lv-form" id="lvKeyF" autocomplete="off">
          <label class="ac-f"><span>API key name</span><input name="kname" spellcheck="false" placeholder="organizations/…/apiKeys/…"></label>
          <label class="ac-f"><span>Private key</span><textarea name="ksecret" rows="5" spellcheck="false" placeholder="-----BEGIN EC PRIVATE KEY-----"></textarea></label>
          ${msg ? `<p class="ac-msg${good ? ' good' : ''}" role="status">${esc(msg)}</p>` : ''}
          <button class="ac-go" type="submit">Connect Coinbase</button>
          <p class="lv-fine">Your private key is locked inside this browser the moment you press Connect: it can sign orders but can’t be read back, and it’s never sent to Trade Desk or anyone else. Log out or press Disconnect to remove it. On a shared computer, disconnect when you’re done.</p>
        </form>
      </div></div>`;
  }

  function paintDesk() {
    sec.innerHTML = `<div class="lv-card">
      <div class="lv-hd">
        <div><p class="lv-k"><span class="lv-dot" aria-hidden="true"></span>Real trading · Coinbase connected</p><h2 id="lvT">Your Coinbase</h2></div>
        <div class="lv-hd-r"><span class="lv-upd" id="lvUpd"></span><button type="button" class="ac-link" data-lv="refresh">Refresh</button><button type="button" class="ac-link danger" data-lv="disconnect">Disconnect</button></div>
      </div>
      <p class="ac-msg" id="lvErr" hidden></p>
      <p class="lv-note" id="lvPerm" hidden></p>
      <div class="lv-sum" id="lvSum"></div>
      <div class="lv-grid">
        <div class="lv-main">
          <h3>Holdings</h3>
          <div class="hm-scroll"><table class="hm-table lv-table"><thead><tr><th>Coin</th><th class="num">Amount</th><th class="num lv-hide-sm">Price</th><th class="num">Value</th><th class="hm-go"><span class="tr-sr">Trade</span></th></tr></thead><tbody id="lvHold"></tbody></table></div>
          <h3>Open orders</h3>
          <div class="hm-scroll"><table class="hm-table lv-table"><thead><tr><th>Coin</th><th>Order</th><th class="num">Amount</th><th class="num">Price</th><th class="lv-hide-sm">Placed</th><th class="hm-go"><span class="tr-sr">Cancel</span></th></tr></thead><tbody id="lvOrd"></tbody></table></div>
          <h3>Recent fills</h3>
          <div class="hm-scroll"><table class="hm-table lv-table"><thead><tr><th>When</th><th>Coin</th><th>Side</th><th class="num">Value</th><th class="num">Price</th><th class="num lv-hide-sm">Fee</th></tr></thead><tbody id="lvFill"></tbody></table></div>
        </div>
        <form class="lv-tk" id="lvTk" autocomplete="off">
          <h3>Place an order</h3>
          <div class="lv-seg" role="group" aria-label="Buy or sell">
            <button type="button" data-side="BUY" aria-pressed="true">Buy</button><button type="button" data-side="SELL" aria-pressed="false">Sell</button>
          </div>
          <label class="ac-f"><span>Coin</span><input name="coin" list="lvCoins" spellcheck="false" autocapitalize="characters" placeholder="BTC" value="BTC"><datalist id="lvCoins"></datalist></label>
          <p class="lv-quote" id="lvQuote">&nbsp;</p>
          <label class="ac-f"><span>Order type</span><select name="type">
            <option value="market">Market: right now at the best price</option>
            <option value="limit">Limit: only at my price or better</option>
            <option value="bracket" data-sell>Target + stop: sell when up or down</option>
          </select></label>
          <label class="ac-f" data-show="limit"><span>Limit price ($ per coin)</span><input name="limit" inputmode="decimal" placeholder="0.00"></label>
          <label class="ac-f"><span id="lvAmtL">Amount in dollars</span><input name="amt" inputmode="decimal" placeholder="10.00"></label>
          <div class="lv-row"><p class="lv-avail" id="lvAvail"></p><button type="button" class="ac-link" data-lv="max">Use max</button></div>
          <div class="lv-two" data-show="bracket">
            <label class="ac-f"><span>Sell when up $</span><input name="up" inputmode="decimal" placeholder="10"></label>
            <label class="ac-f"><span>Sell when down $</span><input name="dn" inputmode="decimal" placeholder="10"></label>
          </div>
          <p class="lv-note" id="lvBrk" data-show="bracket"></p>
          <p class="ac-msg" id="lvTkErr" hidden></p>
          <button class="ac-go" type="submit">Preview order</button>
          <p class="lv-fine">You’ll see Coinbase’s price and fee estimate first. Nothing is placed until you press Confirm.</p>
        </form>
      </div></div>`;
    syncTicket();
    paintData();
  }

  /* ---------- Data parts (repainted every refresh without touching the order form) ---------- */
  function paintData() {
    if (S.view !== 'desk') return;
    const err = $('#lvErr');
    if (err) { err.hidden = !S.err; err.textContent = S.err; }
    const perm = $('#lvPerm');
    if (perm) { const v = S.perms && !S.perms.can_trade; perm.hidden = !v; perm.textContent = v ? 'This key is view only: you can see your account, but orders will be refused. Make a new key with Trade switched on to place orders.' : ''; }
    const upd = $('#lvUpd'); if (upd) upd.textContent = S.loaded ? 'Updated ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }) : '';
    if (!S.loaded) { const s = $('#lvSum'); if (s && !S.err) s.innerHTML = '<p class="lv-wait">Loading your Coinbase…</p>'; return; }

    const rows = holdings().map((a) => {
      const p = S.prices[a.cur + '-USD'];
      const px = p && isFinite(p.bid) ? p.bid : NaN;
      return { ...a, px, val: (a.avail + a.hold) * px };
    }).sort((x, y) => (isFinite(y.val) ? y.val : -1) - (isFinite(x.val) ? x.val : -1));
    const coinVal = rows.reduce((n, r) => n + (isFinite(r.val) ? r.val : 0), 0);
    const cashNow = cash(), held = cashHeld();
    $('#lvSum').innerHTML = `
      <div class="hm-me-k"><span>Total value</span><b>${usd(coinVal + cashNow + held, 2)}</b></div>
      <div class="hm-me-k"><span>Cash to trade</span><b>${usd(cashNow, 2)}</b>${held > 0 ? `<em>${usd(held, 2)} held for open orders</em>` : ''}</div>
      <div class="hm-me-k"><span>In coins</span><b>${usd(coinVal, 2)}</b><em>${rows.length} ${rows.length === 1 ? 'coin' : 'coins'}</em></div>`;

    $('#lvHold').innerHTML = rows.length ? rows.map((r) => `<tr>
        <td><div class="hm-coin"><b>${esc(r.cur)}</b><span>${esc(r.name || '')}</span></div></td>
        <td class="num">${qty(r.avail + r.hold)}${r.hold > 0 ? `<small class="lv-held">${qty(r.hold)} in orders</small>` : ''}</td>
        <td class="num lv-hide-sm">${usd(r.px)}</td><td class="num"><b>${usd(r.val, 2)}</b></td>
        <td class="hm-go"><span class="lv-acts"><button type="button" class="hm-btn" data-lv="buy" data-c="${esc(r.cur)}">Buy</button><button type="button" class="hm-btn lv-sell" data-lv="sell" data-c="${esc(r.cur)}">Sell</button></span></td></tr>`).join('')
      : `<tr><td colspan="5" class="hm-wait">No coins yet. Use the order form to buy one.</td></tr>`;

    $('#lvOrd').innerHTML = S.orders.length ? S.orders.map((o) => {
      const d = describe(o);
      return `<tr><td><b>${esc(o.product_id)}</b></td><td><span class="lv-side ${o.side === 'SELL' ? 'dn' : 'up'}">${o.side === 'SELL' ? 'Sell' : 'Buy'}</span> ${esc(d.type)}</td>
        <td class="num">${esc(d.amt)}</td><td class="num">${esc(d.price)}</td><td class="lv-hide-sm">${esc(when(o.created_time))}</td>
        <td class="hm-go"><button type="button" class="hm-btn lv-x" data-lv="cancel" data-id="${esc(o.order_id)}">Cancel</button></td></tr>`;
    }).join('') : `<tr><td colspan="6" class="hm-wait">No open orders.</td></tr>`;

    $('#lvFill').innerHTML = S.fills.length ? S.fills.map((f) => {
      const size = num(f.size), price = num(f.price);
      const val = f.size_in_quote ? size : size * price;
      return `<tr><td>${esc(when(f.trade_time))}</td><td><b>${esc(f.product_id)}</b></td><td><span class="lv-side ${f.side === 'SELL' ? 'dn' : 'up'}">${f.side === 'SELL' ? 'Sold' : 'Bought'}</span></td>
        <td class="num">${usd(val, 2)}</td><td class="num">${usd(price)}</td><td class="num lv-hide-sm">${usd(num(f.commission), 2)}</td></tr>`;
    }).join('') : `<tr><td colspan="6" class="hm-wait">No fills yet.</td></tr>`;

    const dl = $('#lvCoins');
    if (dl) dl.innerHTML = [...new Set([...rows.map((r) => r.cur), ...topCoins])].map((c) => `<option value="${esc(c)}">`).join('');
    syncTicket(false);
  }

  function describe(o) {
    const cfg = o.order_configuration || {};
    const k = Object.keys(cfg)[0] || '';
    const c = cfg[k] || {};
    const coin = String(o.product_id || '').split('-')[0];
    const amt = c.base_size ? qty(c.base_size) + ' ' + coin : c.quote_size ? usd(c.quote_size, 2) : '—';
    if (k.startsWith('trigger_bracket')) return { type: 'target + stop', amt, price: `${usd(c.limit_price)} / ${usd(c.stop_trigger_price)}` };
    if (k.startsWith('stop_limit')) return { type: 'stop', amt, price: `stop ${usd(c.stop_price)}` };
    if (k.startsWith('limit')) return { type: 'limit', amt, price: usd(c.limit_price) };
    if (k.startsWith('market')) return { type: 'market', amt, price: 'market' };
    return { type: k.replace(/_/g, ' ') || 'order', amt, price: '—' };
  }

  /* ---------- Order form ---------- */
  let topCoins = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE'];
  (async () => {
    try {
      const r = await window.TDWeb.callTool('Coinbase', 'coinbase_products_list', { product_type: 'SPOT', limit: 1000 });
      const list = JSON.parse(r.content[0].text).products || [];
      topCoins = list.filter((p) => p.quote_currency_id === 'USD' && !p.trading_disabled)
        .sort((a, b) => num(b.approximate_quote_24h_volume) - num(a.approximate_quote_24h_volume))
        .map((p) => p.base_currency_id).filter((c) => !CASH.has(c)).slice(0, 60);
    } catch {}
  })();

  const form = () => $('#lvTk');
  const coinOf = () => { const f = form(); return f ? f.elements.coin.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : ''; };
  // pay with USD, or USDC when that's where the money is
  function quoteFor(side, amt) {
    if (side === 'SELL') return 'USD';
    return cash('USD') >= (amt || 0) || cash('USDC') < (amt || 0) ? 'USD' : 'USDC';
  }
  const tkProduct = () => { const c = coinOf(); return c ? c + '-USD' : ''; };
  const holding = (c) => S.accounts.find((a) => a.cur === c);

  function syncTicket(full = true) {
    const f = form(); if (!f) return;
    for (const b of f.querySelectorAll('[data-side]')) b.setAttribute('aria-pressed', String(b.dataset.side === S.side));
    f.dataset.side = S.side;
    const type = f.elements.type;
    const brOpt = type.querySelector('[data-sell]');
    brOpt.disabled = S.side !== 'SELL'; brOpt.hidden = S.side !== 'SELL';
    if (S.side !== 'SELL' && type.value === 'bracket') type.value = 'market';
    for (const el of f.querySelectorAll('[data-show]')) el.hidden = el.dataset.show !== type.value;
    const c = coinOf(), p = S.prices[c + '-USD'], h = holding(c);
    $('#lvQuote').innerHTML = p && isFinite(p.bid) ? `<span>Sell price ${usd(p.bid)}</span><span>Buy price ${usd(p.ask)}</span>` : (c ? 'Getting the price…' : '&nbsp;');
    $('#lvAmtL').textContent = S.side === 'SELL' && S.sellAll ? 'Amount in dollars (selling all)' : 'Amount in dollars';
    $('#lvAvail').textContent = S.side === 'BUY'
      ? `Cash to trade: ${usd(cash(), 2)}${cash('USDC') > 0 && cash('USD') > 0 ? ` (${usd(cash('USD'), 2)} USD, ${usd(cash('USDC'), 2)} USDC)` : ''}`
      : h ? `You have ${qty(h.avail)} ${c}${p && isFinite(p.bid) ? `, worth ${usd(h.avail * p.bid, 2)}` : ''}${h.hold > 0 ? ` (${qty(h.hold)} more in open orders)` : ''}` : `You don’t hold any ${c || 'of this coin'}.`;
    const brk = $('#lvBrk');
    if (type.value === 'bracket' && brk) {
      const b = bracketPlan();
      brk.textContent = b.err || `Sells ${qty(b.base)} ${c} (worth ${usd(b.value, 2)} now) when the price reaches ${usd(b.target)} (up about ${usd(b.upD, 2)}) or falls to ${usd(b.stop)} (down about ${usd(b.dnD, 2)}). Before fees.`;
    }
    if (full) { const e = $('#lvTkErr'); if (e) e.hidden = true; }
  }

  function sellBase(c, px) {
    const h = holding(c);
    if (!h) return 0;
    if (S.sellAll) return h.avail;
    const amt = num(form().elements.amt.value);
    return isFinite(amt) && px > 0 ? Math.min(amt / px, h.avail) : 0;
  }
  function bracketPlan() {
    const f = form(), c = coinOf(), p = S.prices[c + '-USD'];
    const up = num(f.elements.up.value), dn = num(f.elements.dn.value);
    if (!p || !isFinite(p.bid)) return { err: 'Getting the price…' };
    const base = sellBase(c, p.bid);
    if (!(base > 0)) return { err: holding(c) ? 'Enter how much to sell, or press Use max.' : `You don’t hold any ${c}.` };
    if (!(up > 0) || !(dn > 0)) return { err: 'Enter how many dollars up and down to sell at.' };
    const value = base * p.bid;
    if (dn >= value) return { err: `The down amount must be less than what it’s worth now (${usd(value, 2)}).` };
    return { base, value, target: (value + up) / base, stop: (value - dn) / base, upD: up, dnD: dn };
  }

  async function buildOrder() {
    const f = form(), c = coinOf();
    if (!c) throw new Error('Type a coin, like BTC.');
    const type = f.elements.type.value, side = S.side;
    const amt = num(f.elements.amt.value);
    const quote = quoteFor(side, amt);
    const pid = c + '-' + quote;
    let prod;
    try { prod = await product(pid); } catch (e) { if (/not allowed|doesn.t trade|not found|invalid/i.test(e.message)) throw new Error(`Coinbase doesn’t trade ${pid}.`); throw e; }
    if (prod.trading_disabled || prod.is_disabled || (prod.status && prod.status !== 'online')) throw new Error(`Trading in ${c} is paused on Coinbase right now.`);
    const bInc = prod.base_increment, qInc = prod.quote_increment, pInc = prod.price_increment || prod.quote_increment;
    await loadPrices([c + '-USD']).catch(() => {});
    const p = S.prices[c + '-USD'] || {};
    const cfg = {};
    let base, limit;
    if (type === 'limit') {
      limit = num(f.elements.limit.value);
      if (!(limit > 0)) throw new Error('Enter your limit price.');
    }
    if (side === 'BUY') {
      if (!(amt > 0)) throw new Error('Enter how many dollars to spend.');
      if (amt > cash(quote) + 1e-9) throw new Error(`That’s more than your ${usd(cash(quote), 2)} ${quote} available.`);
      if (type === 'market') cfg.market_market_ioc = { quote_size: step(amt, qInc) };
      else { base = step(amt / limit, bInc); cfg.limit_limit_gtc = { base_size: base, limit_price: step(limit, pInc, 'near'), post_only: false }; }
    } else {
      const h = holding(c);
      if (!h || !(h.avail > 0)) throw new Error(`You don’t have any ${c} available to sell.`);
      if (type === 'bracket') {
        const b = bracketPlan();
        if (b.err) throw new Error(b.err);
        base = step(b.base, bInc);
        cfg.trigger_bracket_gtc = { base_size: base, limit_price: step(b.target, pInc, 'up'), stop_trigger_price: step(b.stop, pInc, 'down') };
      } else {
        const px = type === 'limit' ? limit : p.bid;
        if (!S.sellAll && !(amt > 0)) throw new Error('Enter how many dollars to sell, or press Use max.');
        base = step(sellBase(c, px), bInc);
        if (type === 'market') cfg.market_market_ioc = { base_size: base };
        else cfg.limit_limit_gtc = { base_size: base, limit_price: step(limit, pInc, 'near'), post_only: false };
      }
    }
    const size = cfg[Object.keys(cfg)[0]].base_size;
    if (size !== undefined && !(num(size) > 0)) throw new Error('That amount is too small for this coin.');
    if (size !== undefined && num(prod.base_min_size) > 0 && num(size) < num(prod.base_min_size)) throw new Error(`That’s below Coinbase’s minimum of ${prod.base_min_size} ${c}.`);
    return { product_id: pid, side, order_configuration: cfg, coin: c, quote, type, px: p };
  }

  /* ---------- Preview, then Confirm ---------- */
  const dlg = document.createElement('dialog');
  dlg.className = 'ac-dlg lv-dlg';
  root.appendChild(dlg);

  async function preview() {
    const f = form(), errEl = $('#lvTkErr'), go = f.querySelector('.ac-go');
    errEl.hidden = true; go.disabled = true; go.textContent = 'Checking with Coinbase…';
    try {
      const o = await buildOrder();
      const pv = await cb('POST', '/orders/preview', { body: { product_id: o.product_id, side: o.side, order_configuration: o.order_configuration } });
      showPreview(o, pv);
    } catch (e) {
      errEl.textContent = e.message; errEl.hidden = false;
    } finally { go.disabled = false; go.textContent = 'Preview order'; }
  }

  function showPreview(o, pv) {
    const k = Object.keys(o.order_configuration)[0], c = o.order_configuration[k];
    const errs = (pv.errs || []).map(plainReason).filter(Boolean);
    const warn = (pv.warning || []).filter((w) => w && w !== 'UNKNOWN').map((w) => ({ BIG_ORDER: 'This is a large order compared to normal trading in this coin.', SMALL_ORDER: 'This is a very small order.' }[w] || plainReason(w)));
    const fee = num(pv.commission_total), total = num(pv.order_total), qs = num(pv.quote_size), bs = num(pv.base_size);
    const estPx = num(pv.est_average_filled_price) || (o.side === 'BUY' ? o.px.ask : o.px.bid);
    const kind = { market: 'Market (right now)', limit: 'Limit', bracket: 'Target + stop' }[o.type];
    const rows = [['Order', `${o.side === 'BUY' ? 'Buy' : 'Sell'} ${o.coin} · ${kind}`]];
    if (o.type === 'bracket') {
      const base = num(c.base_size), tgt = num(c.limit_price), stp = num(c.stop_trigger_price), now = base * (o.px.bid || 0);
      rows.push(['Selling', `${qty(base)} ${o.coin}`], ['Worth now', usd(now, 2)],
        ['Sells at target', `${usd(tgt)} per coin, about ${usd(base * tgt, 2)} (${signed(base * tgt - now)})`],
        ['Sells at stop', `${usd(stp)} per coin, about ${usd(base * stp, 2)} (${signed(base * stp - now)})`],
        ['Fee', isFinite(fee) && fee > 0 ? `about ${usd(fee, 2)}` : 'charged when it sells'],
        ['Stays open', 'until one side fills or you cancel it']);
    } else if (o.side === 'BUY') {
      rows.push([o.type === 'limit' ? 'Your price' : 'Est. price', usd(o.type === 'limit' ? num(c.limit_price) : estPx)],
        ['You get about', `${qty(bs)} ${o.coin}`], ['Fee', usd(fee, 2)], ['You pay (incl. fee)', usd(isFinite(total) ? total : qs, 2)], ['Paid from', o.quote]);
    } else {
      const gross = isFinite(qs) ? qs : bs * estPx;
      rows.push(['Selling', `${qty(bs || num(c.base_size))} ${o.coin}`], [o.type === 'limit' ? 'Your price' : 'Est. price', usd(o.type === 'limit' ? num(c.limit_price) : estPx)],
        ['Worth about', usd(gross, 2)], ['Fee', usd(fee, 2)], ['You get about', usd(gross - (fee || 0), 2)]);
    }
    if (o.type === 'limit') rows.push(['Stays open', 'until it fills at your price or you cancel it']);
    dlg.innerHTML = `<form method="dialog" class="ac-box">
      <button class="ac-x" value="no" aria-label="Close">×</button>
      <h2>Check your order</h2>
      <p class="ac-sub">This is a real order on your Coinbase account. Estimates come from Coinbase; the final price can differ a little.</p>
      <dl class="lv-pv">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
      ${warn.length ? `<p class="lv-note">${warn.map(esc).join(' ')}</p>` : ''}
      ${errs.length ? `<p class="ac-msg">${errs.map(esc).join(' ')}</p>` : ''}
      <p class="ac-msg" id="lvPvErr" hidden></p>
      <div class="lv-pv-btns"><button class="ac-btn ghost" value="no">Cancel</button><button type="button" class="ac-go ${o.side === 'SELL' ? 'sell' : ''}" id="lvConfirm" ${errs.length ? 'disabled' : ''}>Confirm ${o.side === 'BUY' ? 'buy' : 'sell'}</button></div>
    </form>`;
    dlg.showModal();
    dlg.querySelector('#lvConfirm').addEventListener('click', async (ev) => {
      const b = ev.currentTarget, er = dlg.querySelector('#lvPvErr');
      b.disabled = true; b.textContent = 'Placing…'; er.hidden = true;
      try {
        const body = { client_order_id: crypto.randomUUID(), product_id: o.product_id, side: o.side, order_configuration: o.order_configuration };
        if (pv.preview_id) body.preview_id = pv.preview_id;
        const r = await cb('POST', '/orders', { body });
        if (!r.success) throw new Error(coinbaseMessage(r));
        dlg.close();
        toast(`Order placed: ${o.side === 'BUY' ? 'buy' : 'sell'} ${o.coin}.`);
        form().elements.amt.value = ''; S.sellAll = false;
        setTimeout(() => refresh(true), 800);
        setTimeout(() => refresh(true), 4000);
      } catch (e) {
        er.textContent = e.message; er.hidden = false; b.disabled = false; b.textContent = 'Try again';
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

  function toast(text) {
    const t = document.createElement('div');
    t.className = 'lv-toast'; t.setAttribute('role', 'status'); t.textContent = text;
    root.appendChild(t);
    setTimeout(() => t.classList.add('out'), 3200);
    setTimeout(() => t.remove(), 3800);
  }

  /* ---------- Connect and disconnect ---------- */
  async function connect(f) {
    const go = f.querySelector('.ac-go');
    go.disabled = true; go.textContent = 'Checking your key…';
    let k;
    try {
      k = await readKey(f.elements.kname.value, f.elements.ksecret.value);
      f.elements.ksecret.value = '';
      S.key = k;
      const perms = await cb('GET', '/key_permissions');
      if (perms.can_transfer) {
        S.key = null;
        paintConnect('This key can transfer money out of your Coinbase, so Trade Desk won’t use it. On Coinbase, delete that key and make a new one with only View and Trade switched on.');
        return;
      }
      if (!perms.can_view) throw new Error('This key needs View switched on.');
      S.perms = perms;
      await saveKey(S.uid, { name: k.name, alg: k.alg, key: k.key, added: Date.now() });
      S.view = 'desk'; S.loaded = false;
      paint(); loadFee(); refresh(true);
      toast('Coinbase connected.');
    } catch (e) {
      S.key = null;
      paintConnect(e.message);
      const ff = $('#lvKeyF'); if (ff && k) ff.elements.kname.value = k.name;
    }
  }
  async function disconnect() {
    if (!confirm('Disconnect Coinbase from Trade Desk on this device? Your Coinbase account and orders aren’t changed. You can also delete the key on Coinbase’s API key page.')) return;
    try { await dropKey(S.uid); } catch {}
    S.key = null; S.perms = null; S.accounts = []; S.orders = []; S.fills = []; S.loaded = false;
    S.view = 'connect'; paint();
  }

  /* ---------- Clicks and typing ---------- */
  sec.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lv],[data-side]');
    if (!b) return;
    if (b.dataset.side) { S.side = b.dataset.side; S.sellAll = false; syncTicket(); return; }
    const f = form();
    switch (b.dataset.lv) {
      case 'login': { const lb = [...document.querySelectorAll('.ac-slot button')].find((x) => /log in/i.test(x.textContent)); if (lb) lb.click(); break; }
      case 'refresh': refresh(true); break;
      case 'disconnect': disconnect(); break;
      case 'cancel': cancelOrder(b.dataset.id, b); break;
      case 'buy': case 'sell':
        S.side = b.dataset.lv.toUpperCase(); S.sellAll = false;
        f.elements.coin.value = b.dataset.c; f.elements.amt.value = '';
        syncTicket(); refresh(false);
        f.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); f.elements.amt.focus({ preventScroll: true });
        break;
      case 'max': {
        const c = coinOf();
        if (S.side === 'BUY') { f.elements.amt.value = (Math.floor(Math.max(cash('USD'), cash('USDC')) * 100) / 100).toFixed(2); S.sellAll = false; }
        else { const h = holding(c), p = S.prices[c + '-USD']; if (h) { S.sellAll = true; f.elements.amt.value = p && isFinite(p.bid) ? (h.avail * p.bid).toFixed(2) : ''; } }
        syncTicket();
        break;
      }
    }
  });
  sec.addEventListener('input', (e) => {
    if (e.target.name === 'amt') S.sellAll = false;
    if (e.target.closest('#lvTk')) syncTicket();
  });
  let coinT;
  sec.addEventListener('change', (e) => { if (e.target.name === 'coin') { clearTimeout(coinT); coinT = setTimeout(() => refresh(false), 150); } });
  sec.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'lvKeyF') connect(e.target);
    if (e.target.id === 'lvTk') preview();
  });

  /* ---------- Start ---------- */
  window.TDLive = { forgetAll: () => dropAll().catch(() => {}) };
  A.ready.then(async (user) => {
    if (!user) { S.view = 'out'; paint(); return; }
    S.uid = user.id;
    let saved = null;
    try { saved = await loadKey(S.uid); } catch {}
    if (!saved || !saved.key) { S.view = 'connect'; paint(); return; }
    S.key = { name: saved.name, alg: saved.alg, key: saved.key };
    S.view = 'desk'; paint();
    try { S.perms = await cb('GET', '/key_permissions'); if (S.perms.can_transfer) { await dropKey(S.uid); S.key = null; S.view = 'connect'; paintConnect('Your saved key can transfer money, so it was removed. Make a new key with only View and Trade.'); return; } } catch (e) { S.err = e.message; }
    loadFee(); refresh(true);
  });
  const visible = () => S.view === 'desk' && root.dataset.tab === 'tab-home' && !document.hidden && !dlg.open;
  setInterval(() => { if (visible()) refresh(true); }, 20000);
  setInterval(() => { if (visible()) refresh(false); }, 5000);
  document.addEventListener('visibilitychange', () => { if (visible()) refresh(true); });
})();
