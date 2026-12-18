// Trade Desk alerts: price and profit alerts that reach your phone or computer even when the site is closed.
//
// How it works:
//  - You set an alert on the site (it's saved in the "alerts" table, which only you can see).
//  - Once a minute Supabase's scheduler calls this function with {"action":"check"}. It reads every
//    active alert, gets live prices from Coinbase's free public market data, and sends a notification
//    through your browser's own push service (Google, Apple or Mozilla) for each alert that was hit.
//  - It never sees or needs anyone's Coinbase key. "I'm up $X" alerts use the amount and cost you
//    had when you set the alert, saved with the alert.
//
// It also handles a few account actions for a logged-in user: turning notifications on or off for a
// device, sending a test notification, and deleting the account.
//
// Deploy: Supabase → Edge Functions → Deploy a new function → Via editor → name it "alerts", paste
// this whole file, Deploy. Then open its settings and turn OFF "Verify JWT with legacy secret".
// It uses the service key Supabase gives every function automatically; you never paste a secret.
// Run supabase/alerts.sql once first (it makes the tables and the once-a-minute schedule).

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const SITE = 'https://jaydonatenow.github.io/trade-dec/';
const SITE_ORIGINS = [
  'https://jaydonatenow.github.io',
  // local testing
  'http://localhost:8765',
  'http://127.0.0.1:8765',
];
const PRICES = 'https://api.exchange.coinbase.com';
const MAX_PRODUCTS = 60;
const enc = new TextEncoder();

/* ---------- service access to the database (only this function holds it) ---------- */
function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const all = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    const first = all.default ?? Object.values(all)[0];
    if (typeof first === 'string') return first;
  } catch { /* fall through */ }
  return '';
}
function dbHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const k = serviceKey();
  const h: Record<string, string> = { apikey: k, 'Content-Type': 'application/json', ...extra };
  if (!k.startsWith('sb_')) h.Authorization = `Bearer ${k}`; // older JWT-style service key
  return h;
}
async function db(method: string, path: string, body?: unknown, prefer = ''): Promise<any> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: dbHeaders(prefer ? { Prefer: prefer } : {}),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`db ${method} ${path.split('?')[0]}: ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}

/* ---------- helpers ---------- */
const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uDec = (s: string) => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); const p = atob(t + '==='.slice((t.length + 3) % 4)); return Uint8Array.from(p, (c) => c.charCodeAt(0)); };
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

function cors(origin: string | null): Record<string, string> {
  const ok = origin && SITE_ORIGINS.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin! : SITE_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}
function reply(status: number, body: unknown, origin: string | null): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
async function whoIs(auth: string, apikey: string): Promise<string | null> {
  if (!/^Bearer [A-Za-z0-9._-]{20,}$/.test(auth)) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey } });
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  return u && typeof u.id === 'string' ? u.id : null;
}

/* ---------- VAPID keys: made once, kept in a table only this function can read ---------- */
type Vapid = { pub: string; jwk: JsonWebKey; key: CryptoKey };
let vapidCache: Vapid | null = null;
async function vapid(): Promise<Vapid> {
  if (vapidCache) return vapidCache;
  let rows = await db('GET', 'app_secrets?name=eq.vapid&select=value');
  if (!rows.length) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const pub = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
    await db('POST', 'app_secrets?on_conflict=name', { name: 'vapid', value: JSON.stringify({ pub, jwk }) }, 'resolution=ignore-duplicates,return=minimal');
    rows = await db('GET', 'app_secrets?name=eq.vapid&select=value'); // whichever copy won, if two started at once
  }
  const v = JSON.parse(rows[0].value);
  const key = await crypto.subtle.importKey('jwk', v.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  vapidCache = { pub: v.pub, jwk: v.jwk, key };
  return vapidCache;
}

/* ---------- Web Push: RFC 8291 (aes128gcm) payload encryption + RFC 8292 VAPID ---------- */
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bytes * 8));
}
export async function encryptPush(p256dh: string, auth: string, payload: Uint8Array, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<Uint8Array> {
  const uaPub = b64uDec(p256dh), secret = b64uDec(auth);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(secret, shared, cat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(payload, new Uint8Array([2]))));
  const head = new Uint8Array(21); head.set(salt, 0); new DataView(head.buffer).setUint32(16, 4096); head[20] = 65;
  return cat(head, asPub, ct);
}
async function vapidAuth(endpoint: string): Promise<string> {
  const v = await vapid();
  const aud = new URL(endpoint).origin;
  const h = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const p = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, enc.encode(`${h}.${p}`));
  return `vapid t=${h}.${p}.${b64u(sig)}, k=${v.pub}`;
}
type Sub = { id: number; endpoint: string; p256dh: string; auth: string };
// returns false when the push service says this device is gone (so it can be removed)
async function sendPush(s: Sub, msg: Record<string, unknown>): Promise<boolean> {
  const body = await encryptPush(s.p256dh, s.auth, enc.encode(JSON.stringify(msg)));
  const r = await fetch(s.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidAuth(s.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'high' },
    body,
  });
  await r.body?.cancel();
  return !(r.status === 404 || r.status === 410);
}
async function pushUser(userId: string, msg: Record<string, unknown>): Promise<number> {
  const subs: Sub[] = await db('GET', `push_subs?user_id=eq.${userId}&select=id,endpoint,p256dh,auth`);
  let sent = 0;
  for (const s of subs) {
    try {
      if (await sendPush(s, msg)) sent++;
      else await db('DELETE', `push_subs?id=eq.${s.id}`);
    } catch { /* one bad device doesn't stop the rest */ }
  }
  return sent;
}

/* ---------- the once-a-minute check ---------- */
const money = (n: number) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const priceText = (p: number) => '$' + p.toLocaleString('en-US', { maximumFractionDigits: p >= 1 ? 2 : p >= 0.01 ? 4 : 8 });
type Alert = { id: number; user_id: string; product_id: string; kind: string; value: number; qty: number | null; cost: number | null; fee: number | null; note: string | null };

async function bid(product: string): Promise<number> {
  const r = await fetch(`${PRICES}/products/${product}/ticker`, { headers: { Accept: 'application/json', 'User-Agent': 'trade-desk-alerts' } });
  if (!r.ok) { await r.body?.cancel(); return NaN; }
  const j = await r.json();
  return Number(j.bid) || Number(j.price);
}
export function evaluate(a: Alert, px: number): { hit: boolean; title: string; body: string } {
  const coin = a.product_id.split('-')[0];
  const v = Number(a.value);
  const net = Number(a.qty) * px * (1 - (a.fee == null ? 0.012 : Number(a.fee))) - Number(a.cost);
  let hit = false, title = '', body = '';
  if (a.kind === 'above') { hit = px >= v; title = `${coin} is above ${priceText(v)}`; body = `${coin} is at ${priceText(px)}.`; }
  else if (a.kind === 'below') { hit = px <= v; title = `${coin} is below ${priceText(v)}`; body = `${coin} is at ${priceText(px)}.`; }
  else if (a.kind === 'up') { hit = isFinite(net) && net >= v; title = `You’re up ${money(net)} on ${coin}`; body = `Your alert for up ${money(v)} was hit. That’s if you sold now, after the estimated fee.`; }
  else if (a.kind === 'down') { hit = isFinite(net) && -net >= v; title = `You’re down ${money(-net)} on ${coin}`; body = `Your alert for down ${money(v)} was hit. That’s if you sold now, after the estimated fee.`; }
  if (a.note) body += ` Note: ${a.note}`;
  return { hit, title, body };
}
async function check(): Promise<Record<string, number>> {
  // at most one check every 45 seconds, however often it's called
  const now = Date.now();
  const last = await db('GET', 'app_secrets?name=eq.last_check&select=value');
  if (last.length && now - Number(last[0].value) < 45_000) return { skipped: 1 };
  await db('POST', 'app_secrets?on_conflict=name', { name: 'last_check', value: String(now) }, 'resolution=merge-duplicates,return=minimal');

  const alerts: Alert[] = await db('GET', 'alerts?active=is.true&select=id,user_id,product_id,kind,value,qty,cost,fee,note&order=id&limit=5000');
  const products = [...new Set(alerts.map((a) => a.product_id))].slice(0, MAX_PRODUCTS);
  const px: Record<string, number> = {};
  await Promise.all(products.map(async (p) => { try { px[p] = await bid(p); } catch { px[p] = NaN; } }));
  let fired = 0, sent = 0;
  for (const a of alerts) {
    const p = px[a.product_id];
    if (!(p > 0)) continue;
    const e = evaluate(a, p);
    if (!e.hit) continue;
    // switch it off first, so a slow push can't make it fire twice
    const done = await db('PATCH', `alerts?id=eq.${a.id}&active=is.true`, { active: false, fired_at: new Date().toISOString(), fired_price: p }, 'return=representation');
    if (!done.length) continue;
    fired++;
    sent += await pushUser(a.user_id, { title: e.title, body: e.body, tag: `alert-${a.id}`, url: `${SITE}#tab-trade` });
  }
  return { alerts: alerts.length, products: products.length, fired, sent };
}

/* ---------- requests ---------- */
export async function handle(req: Request): Promise<Response> {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' }, origin);
  if (!SUPABASE_URL || !serviceKey()) return reply(500, { error: 'The alerts service isn’t set up yet.' }, origin);
  let job: Record<string, unknown>;
  try { job = await req.json(); } catch { return reply(400, { error: 'Bad request.' }, origin); }
  const action = String(job.action || '');

  try {
    if (action === 'check') return reply(200, await check(), origin);

    // everything else comes from the Trade Desk site, by a logged-in person
    if (!origin || !SITE_ORIGINS.includes(origin)) return reply(403, { error: 'Only Trade Desk can do that.' }, origin);
    if (action === 'vapid') return reply(200, { key: (await vapid()).pub }, origin);
    const uid = await whoIs(req.headers.get('Authorization') ?? '', req.headers.get('apikey') ?? '');
    if (!uid) return reply(401, { error: 'Log in to Trade Desk first.' }, origin);

    if (action === 'subscribe') {
      const s = (job.sub ?? {}) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      const endpoint = String(s.endpoint || ''), p256dh = String(s.keys?.p256dh || ''), auth = String(s.keys?.auth || '');
      if (!/^https:\/\/[^\s]{10,900}$/.test(endpoint) || !/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,30}$/.test(auth)) return reply(400, { error: 'That notification address doesn’t look right.' }, origin);
      // a device belongs to whoever turned notifications on last (so a shared computer moves to the new person)
      await db('POST', 'push_subs?on_conflict=endpoint', { user_id: uid, endpoint, p256dh, auth }, 'resolution=merge-duplicates,return=minimal');
      const mine = await db('GET', `push_subs?user_id=eq.${uid}&select=id`);
      if (mine.length > 10) await db('DELETE', `push_subs?id=in.(${mine.slice(0, mine.length - 10).map((r: { id: number }) => r.id).join(',')})`);
      return reply(200, { ok: true }, origin);
    }
    if (action === 'unsubscribe') {
      const endpoint = String(job.endpoint || '');
      if (endpoint) await db('DELETE', `push_subs?user_id=eq.${uid}&endpoint=eq.${encodeURIComponent(endpoint)}`);
      return reply(200, { ok: true }, origin);
    }
    if (action === 'test') {
      const sent = await pushUser(uid, { title: 'Trade Desk alerts are on', body: 'You’ll get a notification like this when one of your alerts is hit.', tag: 'test', url: SITE });
      return reply(200, { sent }, origin);
    }
    if (action === 'delete_account') {
      // removes the login; profiles, saved progress, alerts and devices go with it (on delete cascade)
      const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${uid}`, { method: 'DELETE', headers: dbHeaders() });
      if (!r.ok) return reply(500, { error: 'Couldn’t delete the account. Try again later.' }, origin);
      return reply(200, { ok: true }, origin);
    }
    return reply(400, { error: 'Unknown action.' }, origin);
  } catch (e) {
    console.error(e);
    return reply(500, { error: 'Something went wrong on the alerts service.' }, origin);
  }
}

if (typeof Deno !== 'undefined' && Deno.serve && !Deno.env.get('TD_TEST')) Deno.serve(handle);
