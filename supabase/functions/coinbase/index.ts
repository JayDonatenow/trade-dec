// Trade Desk relay: passes signed requests from a logged-in Trade Desk user's browser to Coinbase.
//
// Why it exists: Coinbase's trading API doesn't accept calls made straight from a web page, so
// something on a server has to pass them along.
//
// What it never sees: anyone's Coinbase secret. Each browser signs every request itself with a
// short-lived token (2 minutes, valid for that one address only) and this relay only forwards it.
// Nothing is stored or logged here.
//
// What it allows: only the read, preview, place and cancel calls listed in ALLOW. Money can't be
// moved out through it: no transfer, withdraw, send or deposit address is on the list.
//
// Deploy: Supabase → Edge Functions → Deploy a new function → Via editor → name it "coinbase",
// paste this whole file, Deploy. Then open the function's settings and turn OFF "Verify JWT
// with legacy secret" (this file checks the login itself, so it works with the new keys too).

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SITE_ORIGINS = [
  'https://jaydonatenow.github.io',
  // local testing
  'http://localhost:8765',
  'http://127.0.0.1:8765',
];
const COINBASE = 'https://api.coinbase.com';
const B = '/api/v3/brokerage';
const ID = '[A-Za-z0-9-]{1,64}';
const ALLOW: Array<[string, RegExp]> = [
  ['GET', new RegExp(`^${B}/key_permissions$`)],
  ['GET', new RegExp(`^${B}/accounts$`)],
  ['GET', new RegExp(`^${B}/portfolios$`)],
  ['GET', new RegExp(`^${B}/best_bid_ask$`)],
  ['GET', new RegExp(`^${B}/products/${ID}$`)],
  ['GET', new RegExp(`^${B}/transaction_summary$`)],
  ['GET', new RegExp(`^${B}/orders/historical/batch$`)],
  ['GET', new RegExp(`^${B}/orders/historical/fills$`)],
  ['GET', new RegExp(`^${B}/orders/historical/${ID}$`)],
  ['POST', new RegExp(`^${B}/orders/preview$`)],
  ['POST', new RegExp(`^${B}/orders$`)],
  ['POST', new RegExp(`^${B}/orders/batch_cancel$`)],
];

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
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

// Logged-in check: ask Supabase who owns this session token. Answers are kept for a minute.
const seen = new Map<string, number>();
async function loggedIn(auth: string, apikey: string): Promise<boolean> {
  if (!/^Bearer [A-Za-z0-9._-]{20,}$/.test(auth) || !SUPABASE_URL) return false;
  const now = Date.now();
  const until = seen.get(auth);
  if (until && until > now) return true;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey } });
  if (!r.ok) return false;
  if (seen.size > 5000) seen.clear();
  seen.set(auth, now + 60_000);
  return true;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' }, origin);
  if (!origin || !SITE_ORIGINS.includes(origin)) return reply(403, { error: 'This relay only serves Trade Desk.' }, origin);

  const apikey = req.headers.get('apikey') ?? '';
  if (!(await loggedIn(req.headers.get('Authorization') ?? '', apikey))) {
    return reply(401, { error: 'Log in to Trade Desk first.' }, origin);
  }

  let job: { method?: string; path?: string; query?: string; body?: unknown; jwt?: string };
  try { job = await req.json(); } catch { return reply(400, { error: 'Bad request.' }, origin); }
  const method = String(job.method || '').toUpperCase();
  const path = String(job.path || '');
  const query = String(job.query || '');
  const jwt = String(job.jwt || '');

  if (!ALLOW.some(([m, re]) => m === method && re.test(path))) return reply(403, { error: 'That Coinbase call is not allowed here.' }, origin);
  if (query && !/^[A-Za-z0-9_=&.,:%+-]{1,2000}$/.test(query)) return reply(400, { error: 'Bad query.' }, origin);
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(jwt) || jwt.length > 4000) return reply(400, { error: 'Missing signature.' }, origin);

  const init: RequestInit = {
    method,
    headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json', Accept: 'application/json' },
  };
  if (method === 'POST') init.body = JSON.stringify(job.body ?? {});

  try {
    const r = await fetch(COINBASE + path + (query ? '?' + query : ''), init);
    const text = await r.text();
    let data: unknown;
    try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text.slice(0, 300) }; }
    return reply(200, { status: r.status, data }, origin);
  } catch {
    return reply(502, { error: 'Could not reach Coinbase.' }, origin);
  }
});
