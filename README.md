# Trade Desk

Learn to trade with real prices and fake money.

- **Home**: once you connect your own Coinbase, your portfolio comes first: total value, what your open trades are up or down if sold now (after the estimated fee), what your closed trades made, and a card for each coin you hold. Below that, the 12 most traded coins with live prices.
- **Trade**: a live candle chart of any coin (1 minute to 1 day candles) with your buy price, target and stop drawn on it, your position in that coin, and the order form.
- **Markets**: every coin Coinbase trades in US dollars, live, with filter and sort.
- **Practice**: $100 of practice money. You can place market, limit and stop orders with real fees included, set automatic sell points, use Replay mode and search every Coinbase coin.
- **School**: 19 short lessons in plain English, each with a hands-on demo and a quick check.

Practice is free and never places real orders. Anyone can use it without signing up, and their progress is saved in that browser. People who create a free account get their practice money, lessons and goal on every device.

## How it works

It's a plain static website: HTML, CSS and JavaScript, with no build step and no server.
Live prices come straight from Coinbase's free public market data (`api.exchange.coinbase.com`). The site needs no API key and sends nothing anywhere else.

| File | What it does |
| --- | --- |
| `index.html` | The page: sidebar, search bar, Home, Trade, Markets, Practice and School |
| `js/stream.js` | Live prices tick by tick from Coinbase's public WebSocket feed |
| `js/chart.js` | Candle chart with volume, crosshair, zoom and labelled price lines |
| `js/live.js` | Real trading on your own Coinbase: portfolio, up/down per trade, Trade tab, order form, drag-to-move lines, fill alerts, key check |
| `js/alerts.js` | Price and profit alerts, and turning notifications on for a device |
| `terms.html`, `privacy.html`, `risk.html`, `setup.html`, `css/doc.css` | Terms of Service, Privacy Policy, Risk notice, and the step-by-step Coinbase key guide |
| `js/runtime.js` | Live price engine. Answers every price question from Coinbase public data |
| `js/practice.js` | Practice Desk (paper trading) |
| `js/school.js` | Trading School |
| `js/shell.js` | Navigation, coin search, price tape, Home markets list, Markets tab |
| `js/auth.js` | Accounts: sign up, log in, password reset, syncing, name and goal |
| `js/config.js` | Supabase settings (accounts stay off until these are filled in) |
| `js/vendor/supabase.js` | Supabase's browser library (MIT license) |
| `supabase/schema.sql` | The database tables and privacy rules, to run once in Supabase |
| `supabase/alerts.sql` | Alerts tables and the once-a-minute check, to run once in Supabase |
| `supabase/functions/coinbase/` | The relay that passes your browser's signed requests to Coinbase |
| `supabase/functions/alerts/` | Checks alerts every minute and sends notifications; also deletes accounts |
| `SETUP.md` | Owner's checklist: alerts, your own domain, real email, Coinbase partner application |
| `css/*.css` | The Trade Desk look (`css/app.css` is loaded last and sets the final theme and layout) |
| `manifest.webmanifest`, `sw.js`, `img/` | Lets people install it as an app and open it offline |

## Run it on your computer

From this folder, run:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Put it online for free (GitHub Pages)

1. Push this folder to a GitHub repository.
2. On GitHub, open the repository and go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**. Choose the `main` branch and the `/ (root)` folder, then click **Save**.
4. After about a minute, your site is live at `https://jaydonatenow.github.io/trade-dec/`.

## Turn on accounts (Supabase, free)

1. Create a free account at https://supabase.com, then click **New project**. Choose any name and a strong database password, then wait about a minute.
2. Go to **SQL Editor → New query**. Paste everything from `supabase/schema.sql` and click **Run**.
3. Go to **Authentication → URL Configuration**:
   - Set **Site URL** to `https://jaydonatenow.github.io/trade-dec/`.
   - Add the same address under **Redirect URLs**.
4. Go to **Project Settings → API** and copy two things into `js/config.js`:
   - the **Project URL**
   - the **anon / publishable** key. This key is meant to be public. Never use the `service_role` / secret key.
5. Optional: to turn on Google sign-in, set it up under **Authentication → Providers → Google**, then set `google: true` in `js/config.js`.

Privacy: the row level security rules in `schema.sql` mean each person can only read and change their own rows. When someone logs out, their progress is cleared from that device.

## Notes

Practice only: nothing here is financial advice. Prices come from Coinbase's public market data. Trade Desk is an independent project and isn't made by or affiliated with Coinbase.

## Real trading (your own Coinbase account)

Logged-in users can connect their own Coinbase account on Home and trade it: balances, holdings, open
orders with Cancel, recent fills, and an order form on the Trade tab (market, limit, and "target + stop"
sells) where every order is previewed with Coinbase's fee estimate and only placed on **Confirm**.

Up / down numbers: each coin's cost is the average cost of its buys in the Coinbase fill history (USD and
USDC pairs, fees included). "If you sold now" takes off the account's taker fee from Coinbase's fee tier.
Closed-trade results come from sales in that history. Coins bought outside the history are marked as
"cost unknown" instead of guessed.

Fill alerts: with **Turn on alerts**, a filled order plays a short sound and shows a browser notification
while Trade Desk is open (in any tab). A target or stop fill is named as such.

How it stays safe:
- Each person makes their own Coinbase API key with **View + Trade** only. Keys that can **Transfer**
  are refused, so nothing here can withdraw or send money.
- The private key is imported as a locked browser key (Web Crypto, non-extractable) and kept in
  IndexedDB on that device only. It is never sent anywhere and is removed on Disconnect or Log out.
- The browser signs each request with a 2-minute token valid for one address. The relay only
  forwards it, only for the calls on its allow list, and only for logged-in Trade Desk users.

Turn it on (once):
1. Supabase → **Edge Functions** → **Deploy a new function** → **Via editor**. Name it `coinbase`,
   paste all of `supabase/functions/coinbase/index.ts`, and click **Deploy**.
2. Open the function's **Details**/settings and turn **off** "Verify JWT" (the function checks the
   login itself).
3. If the site moves to a new address, add it to `SITE_ORIGINS` at the top of that file and deploy again.

Later: Coinbase's "Sign in with Coinbase" (OAuth) is for approved partners. Once approved, only the
connect step changes.
