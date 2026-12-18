/* Trade Desk: price and profit alerts.
   You set an alert ("STRK above $0.05", "I'm up $10 on STRK"); it's saved to your account, and the alerts
   service checks it every minute and sends a notification to every device where you turned them on,
   even when Trade Desk is closed. Needs supabase/alerts.sql and the "alerts" edge function. */
(() => {
  const C = window.TD_CONFIG || {};
  const A = window.TDAuth;
  const sb = A && A.client;
  if (!sb) return;
  const FN = C.supabaseUrl.replace(/\/$/, '') + '/functions/v1/alerts';
  const root = document.querySelector('.tr') || document.body;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const num = (v) => { const n = parseFloat(String(v ?? '').replace(/[$,\s]/g, '')); return isFinite(n) ? n : NaN; };
  const px = (p) => (window.TDFmt ? '$' + TDFmt.px(p) : '$' + p);
  const usd = (n) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const live = () => window.TDLive || {};
  const priceOf = (c) => { const p = live().price ? live().price(c) : NaN; if (p > 0) return p; const t = window.TDStream && TDStream.get(c + '-USD', 120000); return t ? t.price : NaN; };
  const when = (t) => { const d = new Date(t), s = (Date.now() - d) / 1000; return s < 90 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : d.toLocaleDateString([], { month: 'short', day: 'numeric' }); };
  const toast = (t, ms) => (live().toast ? live().toast(t, ms) : alert(t));

  const S = { list: [], loaded: false, err: '', setup: true, sub: null, perm: typeof Notification !== 'undefined' ? Notification.permission : 'unsupported' };
  const KIND = { above: 'Price goes above', below: 'Price goes below', up: 'I’m up (dollars)', down: 'I’m down (dollars)' };
  const describe = (a) => {
    const c = a.product_id.split('-')[0];
    return a.kind === 'above' ? `${c} above ${px(+a.value)}` : a.kind === 'below' ? `${c} below ${px(+a.value)}` : a.kind === 'up' ? `Up ${usd(+a.value)} on ${c}` : `Down ${usd(+a.value)} on ${c}`;
  };

  /* ---------- device support ---------- */
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const pushOK = 'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined';
  function deviceState() {
    if (!pushOK) return isIOS && !standalone ? 'ios-install' : 'unsupported';
    if (S.perm === 'denied') return 'blocked';
    return S.sub ? 'on' : 'off';
  }

  /* ---------- talking to the alerts service and the database ---------- */
  async function fn(action, extra = {}) {
    const { data } = await sb.auth.getSession();
    const tok = data && data.session && data.session.access_token;
    const r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.supabaseAnonKey, ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify({ action, ...extra }) }).catch(() => null);
    if (!r) throw new Error('Couldn’t reach the alerts service. Check your internet connection.');
    if (r.status === 404) throw new Error('The alerts service isn’t switched on yet.');
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `The alerts service answered ${r.status}.`);
    return j;
  }
  const missingTable = (e) => /alerts|relation|schema cache|PGRST205|42P01/i.test((e && (e.message || e.code)) || '') && /does not exist|schema cache|not find/i.test((e && e.message) || '');
  async function load() {
    if (!A.user) return;
    const since = new Date(Date.now() - 7 * 86400e3).toISOString();
    const { data, error } = await sb.from('alerts').select('id,product_id,kind,value,qty,cost,fee,note,active,fired_at,fired_price,created_at').or(`active.eq.true,fired_at.gte.${since}`).order('created_at', { ascending: false }).limit(100);
    if (error) { S.setup = !missingTable(error); S.err = S.setup ? 'Couldn’t load your alerts.' : ''; }
    else { S.list = data || []; S.err = ''; S.setup = true; }
    S.loaded = true;
    paint(); if (live().lines) live().lines();
  }
  async function readSub() {
    if (!pushOK) return;
    try { const reg = await navigator.serviceWorker.getRegistration(); S.sub = reg ? await reg.pushManager.getSubscription() : null; } catch { S.sub = null; }
  }
  const b64uToBytes = (s) => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); const p = atob(t + '==='.slice((t.length + 3) % 4)); return Uint8Array.from(p, (c) => c.charCodeAt(0)); };
  async function turnOn() {
    if (isIOS && !standalone) { alert('On iPhone and iPad, add Trade Desk to your Home Screen first: tap Share, then “Add to Home Screen”. Open it from there and turn on alerts.'); return; }
    if (!pushOK) { alert('This browser can’t show notifications from websites.'); return; }
    const perm = await Notification.requestPermission();
    S.perm = perm;
    if (perm !== 'granted') { paint(); return; }
    const { key } = await fn('vapid');
    if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register('sw.js');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) });
    await fn('subscribe', { sub: sub.toJSON() });
    S.sub = sub;
    paint();
    toast('Notifications are on for this device.');
  }
  async function turnOff() {
    const sub = S.sub;
    if (sub) { try { await fn('unsubscribe', { endpoint: sub.endpoint }); } catch {} try { await sub.unsubscribe(); } catch {} }
    S.sub = null; paint();
    toast('Notifications are off for this device.');
  }

  /* ---------- Home: your alerts ---------- */
  const card = document.createElement('section');
  card.className = 'ap-card al-card';
  card.setAttribute('aria-labelledby', 'alT');
  card.hidden = true;
  const home = $('#alHome') || $('#tab-home');
  home.appendChild(card);
  function deviceRow() {
    const st = deviceState();
    const msg = {
      on: ['good', 'Notifications are on for this device.', '<button type="button" class="ap-btn ghost sm" data-al="test">Send a test</button><button type="button" class="ap-btn ghost sm" data-al="off">Turn off</button>'],
      off: ['', 'Turn on notifications to get alerts even when Trade Desk is closed.', '<button type="button" class="ap-btn sm" data-al="on">Turn on notifications</button>'],
      blocked: ['bad', 'Notifications are blocked for this site. Allow them in your browser’s site settings, then reload.', ''],
      'ios-install': ['', 'On iPhone and iPad: tap Share, then “Add to Home Screen”. Open Trade Desk from there to turn on alerts.', ''],
      unsupported: ['bad', 'This browser can’t show notifications from websites. Your alerts still show here.', ''],
    }[st];
    return `<div class="al-dev ${msg[0]}"><span class="al-dot" aria-hidden="true"></span><p>${msg[1]}</p><div class="al-dev-b">${msg[2]}</div></div>`;
  }
  function paint() {
    card.hidden = !A.user;
    if (!A.user) return;
    if (!S.setup) {
      card.innerHTML = `<div class="ap-card-hd"><div><h2 id="alT">Alerts</h2><p class="ap-sub">Price and profit alerts are being set up. Check back soon.</p></div></div>`;
      lastHtml = '';
      return;
    }
    const active = S.list.filter((a) => a.active), fired = S.list.filter((a) => !a.active && a.fired_at);
    const row = (a) => {
      const c = a.product_id.split('-')[0];
      const now = priceOf(c);
      let state = '';
      if (a.active) {
        if ((a.kind === 'above' || a.kind === 'below') && now > 0) state = `now ${px(now)}`;
        else if (a.qty != null && now > 0) { const pl = +a.qty * now * (1 - (a.fee == null ? 0.012 : +a.fee)) - +a.cost; state = `now ${pl >= 0 ? '+' : ''}${usd(pl)}`; }
      } else state = `hit ${when(a.fired_at)}${a.fired_price ? ` at ${px(+a.fired_price)}` : ''}`;
      return `<li class="${a.active ? '' : 'done'}"><span class="al-ic" aria-hidden="true">${a.kind === 'above' || a.kind === 'up' ? '▲' : '▼'}</span>
        <div><b>${esc(describe(a))}</b><small>${esc(state)}${a.note ? ` · ${esc(a.note)}` : ''}</small></div>
        <div class="al-row-b">${a.active ? `<button type="button" class="ac-link" data-al="open" data-c="${esc(c)}">Chart</button>` : ''}<button type="button" class="ac-link danger" data-al="del" data-id="${a.id}" aria-label="Delete alert: ${esc(describe(a))}">${a.active ? 'Delete' : 'Clear'}</button></div></li>`;
    };
    const html = `<div class="ap-card-hd"><div><h2 id="alT">Alerts</h2><p class="ap-sub">Get a notification when a coin reaches a price, or when you’re up or down a dollar amount, even when Trade Desk is closed. Checked every minute.</p></div>
        <div class="hm-card-r"><button type="button" class="ap-btn sm" data-al="new">New alert</button></div></div>
      ${deviceRow()}
      ${S.err ? `<p class="ac-msg">${esc(S.err)}</p>` : ''}
      ${active.length ? `<ul class="al-list">${active.map(row).join('')}</ul>` : `<p class="al-empty">${S.loaded ? 'No alerts yet. Press <b>New alert</b>, or <b>Set alert</b> on the Trade tab.' : 'Loading your alerts…'}</p>`}
      ${fired.length ? `<h3 class="al-h3">Hit in the last 7 days</h3><ul class="al-list">${fired.map(row).join('')}</ul>` : ''}`;
    if (html !== lastHtml) { lastHtml = html; card.innerHTML = html; }
  }
  let lastHtml = '';

  /* ---------- New alert dialog ---------- */
  const dlg = document.createElement('dialog');
  dlg.className = 'ac-dlg lv-dlg al-dlg';
  root.append(dlg);
  function openNew(coin) {
    if (!A.user) { const lb = [...document.querySelectorAll('.ac-slot button')].find((x) => /log in/i.test(x.textContent)); if (lb) lb.click(); return; }
    if (!S.setup) { toast('Alerts are being set up. Check back soon.'); return; }
    const c = String(coin || (live().coin ? live().coin() : '') || 'BTC').toUpperCase();
    const pos = live().pos ? live().pos(c) : null;
    const now = priceOf(c);
    dlg.innerHTML = `<form class="ac-box" novalidate>
      <button type="button" class="ac-x" data-x="close" aria-label="Close">×</button>
      <h2>New alert</h2>
      <p class="ac-sub">You’ll get a notification on every device where alerts are on. Alerts are checked every minute and go off once.</p>
      <label class="ac-f"><span>Coin</span><input name="coin" value="${esc(c)}" maxlength="15" autocapitalize="characters" spellcheck="false" required></label>
      <label class="ac-f"><span>Alert me when</span><select name="kind">
        <option value="above">${KIND.above}</option><option value="below">${KIND.below}</option>
        <option value="up" ${pos ? '' : 'disabled'}>${KIND.up}${pos ? '' : ' (connect Coinbase and hold it)'}</option>
        <option value="down" ${pos ? '' : 'disabled'}>${KIND.down}${pos ? '' : ' (connect Coinbase and hold it)'}</option></select></label>
      <label class="ac-f"><span id="alValL">Price ($ per coin)</span><input name="value" inputmode="decimal" required></label>
      <p class="al-hint" id="alHint" aria-live="polite"></p>
      <label class="ac-f"><span>Note (optional)</span><input name="note" maxlength="80" placeholder="e.g. Trade 2"></label>
      <p class="ac-msg" role="alert" hidden></p>
      <button type="submit" class="ac-go">Save alert</button>
    </form>`;
    const f = dlg.querySelector('form');
    const sync = (fill) => {
      const cc = f.elements.coin.value.trim().toUpperCase(), k = f.elements.kind.value, p = priceOf(cc), ps = live().pos ? live().pos(cc) : null;
      const money = k === 'up' || k === 'down';
      $('#alValL', dlg).textContent = money ? 'Dollars (after the estimated fee)' : 'Price ($ per coin)';
      if (fill) f.elements.value.value = money ? '10' : p > 0 ? (window.TDFmt ? TDFmt.px(k === 'above' ? p * 1.05 : p * 0.95) : '').replace(/,/g, '') : '';
      const v = num(f.elements.value.value);
      let h = p > 0 ? `${cc} is ${px(p)} now.` : `Getting the ${cc} price…`;
      if (money && ps) h = `You hold ${(+ps.qty).toLocaleString('en-US', { maximumFractionDigits: 6 })} ${cc} that cost ${usd(ps.cost)}. If you sold now you’d be ${ps.pl >= 0 ? 'up' : 'down'} ${usd(Math.abs(ps.pl))} after the fee.`;
      else if (!money && p > 0 && v > 0) h += ` That’s ${Math.abs((v / p - 1) * 100).toFixed(1)}% ${v >= p ? 'higher' : 'lower'}.`;
      $('#alHint', dlg).textContent = h;
    };
    f.addEventListener('change', (e) => sync(e.target.name === 'kind' || e.target.name === 'coin'));
    f.addEventListener('input', (e) => { if (e.target.name === 'value') sync(false); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const m = dlg.querySelector('.ac-msg'), go = f.querySelector('.ac-go');
      const say = (t) => { m.hidden = !t; m.textContent = t || ''; };
      const cc = f.elements.coin.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''), k = f.elements.kind.value, v = num(f.elements.value.value), p = priceOf(cc);
      if (!cc) return say('Pick a coin.');
      if (!(v > 0)) return say(k === 'up' || k === 'down' ? 'Enter a dollar amount above $0.' : 'Enter a price above $0.');
      if (k === 'above' && p > 0 && v <= p) return say(`${cc} is already at ${px(p)}. Pick a price above that, or choose “Price goes below”.`);
      if (k === 'below' && p > 0 && v >= p) return say(`${cc} is already at ${px(p)}. Pick a price below that, or choose “Price goes above”.`);
      const row = { product_id: cc + '-USD', kind: k, value: v, note: f.elements.note.value.trim() || null };
      if (k === 'up' || k === 'down') {
        const ps = live().pos ? live().pos(cc) : null;
        if (!ps) return say(`Connect Coinbase and hold ${cc} to set a dollar alert.`);
        Object.assign(row, { qty: ps.qty, cost: Math.round(ps.cost * 100) / 100, fee: ps.fee });
      }
      go.disabled = true; say('');
      const { error } = await sb.from('alerts').insert(row);
      go.disabled = false;
      if (error) return say(missingTable(error) ? 'Alerts are being set up. Check back soon.' : /50 alerts/.test(error.message) ? 'You can have up to 50 alerts. Delete some first.' : 'Couldn’t save the alert. Try again.');
      dlg.close();
      toast(`Alert set: ${describe(row)}.`);
      await load();
      if (deviceState() === 'off') setTimeout(() => { if (confirm('Turn on notifications on this device, so you get this alert even when Trade Desk is closed?')) turnOn().catch((er) => toast(er.message, 5000)); }, 300);
    });
    dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-x=close]')) dlg.close(); });
    dlg.showModal();
    sync(true);
    setTimeout(() => f.elements.value.focus(), 30);
  }

  /* ---------- actions ---------- */
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-al]');
    if (!b) return;
    const a = b.dataset.al;
    try {
      if (a === 'new') openNew(b.closest('#lvTrade') && live().coin ? live().coin() : '');
      else if (a === 'on') { b.disabled = true; await turnOn(); }
      else if (a === 'off') await turnOff();
      else if (a === 'test') { b.disabled = true; const r = await fn('test'); toast(r.sent ? 'Test sent. It should pop up in a few seconds.' : 'No devices to send to. Turn notifications on first.'); b.disabled = false; }
      else if (a === 'open') { if (live().open) live().open(b.dataset.c); }
      else if (a === 'del') {
        const id = b.dataset.id;
        const { error } = await sb.from('alerts').delete().eq('id', id);
        if (error) throw new Error('Couldn’t delete it. Try again.');
        S.list = S.list.filter((x) => String(x.id) !== String(id)); paint(); if (live().lines) live().lines();
      }
    } catch (er) { toast(er.message, 5000); b.disabled = false; paint(); }
  });

  /* ---------- for the chart: your active price alerts on this coin, draggable ---------- */
  window.TDAlerts = {
    linesFor: (c) => S.list.filter((a) => a.active && (a.kind === 'above' || a.kind === 'below') && a.product_id === c + '-USD').map((a) => ({ price: +a.value, label: `Alert ${a.kind}`, kind: 'alert', drag: true, id: 'al:' + a.id })),
    async move(id, price, now) {
      const a = S.list.find((x) => String(x.id) === String(id));
      if (!a || !(price > 0)) return;
      const kind = now > 0 ? (price > now ? 'above' : 'below') : a.kind;
      const value = Number((window.TDFmt ? TDFmt.px(price) : String(price)).replace(/,/g, ''));
      const { error } = await sb.from('alerts').update({ value, kind }).eq('id', a.id);
      if (error) throw new Error('Couldn’t move the alert. Try again.');
      Object.assign(a, { value, kind });
      paint();
      toast(`Alert moved: ${describe(a)}.`);
    },
    reload: () => load(),
  };

  /* ---------- start ---------- */
  A.ready.then(async () => {
    if (!A.user) { paint(); return; }
    await readSub();
    paint();
    await load();
    // a device that's on stays linked to whoever is logged in now
    if (S.sub && S.perm === 'granted') fn('subscribe', { sub: S.sub.toJSON() }).catch(() => {});
  });
  setInterval(() => { if (A.user && !document.hidden) load(); }, 60000);
  setInterval(() => { if (A.user && !document.hidden && root.dataset.tab === 'tab-home') paint(); }, 5000);
})();
