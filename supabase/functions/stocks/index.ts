// Trade Desk stock data: prices, charts and search for stocks (like SpaceX, Tesla or Apple).
//
// Why it exists: Coinbase's free public market data only covers crypto, and stock price services
// don't let websites read them directly. This small function fetches public stock data on the
// server and hands it to Trade Desk. It needs no login and no keys, and it only reads public data.
//
// Where the data comes from: Yahoo Finance's free chart and search data. It isn't an official,
// paid feed, so it can be delayed, change or stop working; trading itself still goes to Coinbase.
//
// What it answers (GET, all read-only):
//   ?q=quote&s=SPCX,TSLA      price, day change, day high/low, volume and market hours (up to 25)
//   ?q=chart&s=SPCX&tf=1h     candles: tf is 1m, 5m, 15m, 1h, 6h or 1d
//   ?q=search&text=space      matching US stocks and ETFs
//
// Deploy: Supabase → Edge Functions → Deploy a new function → Via editor → name it "stocks",
// paste this whole file, Deploy. Then open the function's settings and turn OFF "Verify JWT"
// (anyone may read stock prices, just like crypto prices).

const SITE_ORIGINS = [
  'https://jaydonatenow.github.io',
  // local testing
  'http://localhost:8765',
  'http://127.0.0.1:8765',
];
const Y = 'https://query1.finance.yahoo.com';
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; TradeDesk/1.0)', Accept: 'application/json' };
const SYM = /^[A-Z][A-Z0-9]{0,6}([.-][A-Z]{1,2})?$/;
// candle size → Yahoo interval and how far back to look (6h candles are built from 1h ones)
const TF: Record<string, { interval: string; range: string; group?: number }> = {
  '1m': { interval: '1m', range: '1d' },
  '5m': { interval: '5m', range: '5d' },
  '15m': { interval: '15m', range: '1mo' },
  '1h': { interval: '60m', range: '3mo' },
  '6h': { interval: '60m', range: '1y', group: 6 },
  '1d': { interval: '1d', range: '2y' },
};

function cors(origin: string | null): Record<string, string> {
  const ok = origin && SITE_ORIGINS.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin! : SITE_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}
function reply(status: number, body: unknown, origin: string | null, maxAge = 0): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json', 'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store' },
  });
}

// short memory of recent answers, so many visitors don't mean many requests upstream
const memo = new Map<string, { until: number; data: unknown }>();
async function cached<T>(key: string, ms: number, get: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && hit.until > Date.now()) return hit.data as T;
  const data = await get();
  if (memo.size > 2000) memo.clear();
  memo.set(key, { until: Date.now() + ms, data });
  return data;
}
async function yget(path: string): Promise<any> {
  const r = await fetch(Y + path, { headers: UA });
  if (!r.ok) throw new Error('upstream ' + r.status);
  return r.json();
}

type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };
function candlesOf(res: any): Candle[] {
  const ts: number[] = res?.timestamp || [], q = res?.indicators?.quote?.[0] || {};
  const out: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
    const v = q.volume?.[i] || 0;
    // skip the flat, no-volume "closing print" bar Yahoo adds at the close
    if (!v && o === c && h === l) continue;
    if ([o, h, l, c].every((x) => typeof x === 'number' && x > 0)) out.push({ t: ts[i], o, h, l, c, v });
  }
  return out;
}
function group(cs: Candle[], n: number): Candle[] {
  const out: Candle[] = [];
  const size = n * 3600;
  for (const k of cs) {
    const start = Math.floor(k.t / size) * size, last = out[out.length - 1];
    if (last && last.t === start) { last.h = Math.max(last.h, k.h); last.l = Math.min(last.l, k.l); last.c = k.c; last.v += k.v; }
    else out.push({ ...k, t: start });
  }
  return out;
}

async function quote(sym: string) {
  return cached('q:' + sym, 15_000, async () => {
    const d = await yget(`/v8/finance/chart/${encodeURIComponent(sym)}?interval=5m&range=1d&includePrePost=false`);
    const res = d?.chart?.result?.[0];
    if (!res) return { symbol: sym, error: 'not found' };
    const m = res.meta || {}, price = +m.regularMarketPrice, prev = +(m.chartPreviousClose ?? m.previousClose);
    const reg = m.currentTradingPeriod?.regular || {};
    const now = Date.now() / 1000;
    return {
      symbol: sym, name: m.longName || m.shortName || sym, type: m.instrumentType || 'EQUITY', exchange: m.fullExchangeName || m.exchangeName || '',
      price: price > 0 ? price : null, prevClose: prev > 0 ? prev : null, change: price > 0 && prev > 0 ? (price / prev - 1) * 100 : null,
      high: +m.regularMarketDayHigh || null, low: +m.regularMarketDayLow || null, volume: +m.regularMarketVolume || 0,
      high52: +m.fiftyTwoWeekHigh || null, low52: +m.fiftyTwoWeekLow || null,
      open: reg.start && reg.end ? now >= reg.start && now < reg.end : null, opens: reg.start || null, closes: reg.end || null,
      time: +m.regularMarketTime || null,
    };
  });
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'GET') return reply(405, { error: 'GET only' }, origin);
  if (origin && !SITE_ORIGINS.includes(origin)) return reply(403, { error: 'This only serves Trade Desk.' }, origin);
  const u = new URL(req.url), q = u.searchParams.get('q');
  try {
    if (q === 'quote') {
      const syms = [...new Set(String(u.searchParams.get('s') || '').toUpperCase().split(',').map((x) => x.trim()).filter((x) => SYM.test(x)))].slice(0, 25);
      if (!syms.length) return reply(400, { error: 'Pick a stock.' }, origin);
      const quotes = await Promise.all(syms.map((s) => quote(s).catch(() => ({ symbol: s, error: 'unavailable' }))));
      return reply(200, { quotes }, origin, 10);
    }
    if (q === 'chart') {
      const sym = String(u.searchParams.get('s') || '').toUpperCase(), tf = String(u.searchParams.get('tf') || '1h');
      if (!SYM.test(sym) || !TF[tf]) return reply(400, { error: 'Pick a stock and a candle size.' }, origin);
      const f = TF[tf];
      const candles = await cached(`c:${sym}:${tf}`, tf === '1m' ? 20_000 : 60_000, async () => {
        const d = await yget(`/v8/finance/chart/${encodeURIComponent(sym)}?interval=${f.interval}&range=${f.range}&includePrePost=false`);
        const cs = candlesOf(d?.chart?.result?.[0]);
        return (f.group ? group(cs, f.group) : cs).slice(-300);
      });
      return reply(200, { symbol: sym, tf, candles }, origin, 15);
    }
    if (q === 'search') {
      const text = String(u.searchParams.get('text') || '').trim().slice(0, 40);
      if (!text) return reply(200, { results: [] }, origin);
      const results = await cached('s:' + text.toLowerCase(), 3_600_000, async () => {
        const d = await yget(`/v1/finance/search?q=${encodeURIComponent(text)}&quotesCount=12&newsCount=0&listsCount=0`);
        return (d?.quotes || [])
          .filter((x: any) => (x.quoteType === 'EQUITY' || x.quoteType === 'ETF') && SYM.test(String(x.symbol || '')) && !String(x.symbol).includes('.'))
          .map((x: any) => ({ symbol: x.symbol, name: x.longname || x.shortname || x.symbol, type: x.quoteType, exchange: x.exchDisp || x.exchange || '' }))
          .slice(0, 8);
      });
      return reply(200, { results }, origin, 300);
    }
    return reply(400, { error: 'Unknown question.' }, origin);
  } catch {
    return reply(502, { error: 'Stock data is unavailable right now.' }, origin);
  }
});
