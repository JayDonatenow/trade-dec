# Owner's checklist

Steps only the site owner can do (they need your own logins). Do them in order.

## 1. Turn on alerts (about 5 minutes)

1. Supabase → **SQL Editor → New query**. Paste everything from `supabase/alerts.sql` and click **Run**.
   It makes the alerts tables and a schedule that checks alerts once a minute.
2. Supabase → **Edge Functions → Deploy a new function → Via editor**. Name it `alerts`, paste everything
   from `supabase/functions/alerts/index.ts`, and click **Deploy**.
3. Open the `alerts` function's **Settings** and turn **off** "Verify JWT with legacy secret". Save.
4. Open Trade Desk, log in, and on Home press **Turn on notifications**, then **Send a test**.

You never paste a secret anywhere: the function uses the key Supabase gives it automatically, and it makes
its own notification signing key the first time it runs.

On iPhone and iPad, notifications only work after adding Trade Desk to the Home Screen
(Share → Add to Home Screen) and opening it from there (iOS 16.4 or newer).

## 1b. Turn on stocks (about 2 minutes)

Stock prices and charts (SpaceX, Tesla, Apple…) come through a small Supabase function, because
Coinbase's free public price data only covers crypto.

1. Supabase → **Edge Functions → Deploy a new function → Via editor**. Name it `stocks`, paste everything
   from `supabase/functions/stocks/index.ts`, and click **Deploy**.
2. Open the `stocks` function's **Settings** and turn **off** "Verify JWT with legacy secret". Save.
3. Open Trade Desk → **Markets → Stocks**. You should see SpaceX and other stocks with prices.

No keys or secrets are needed: it only reads public stock prices. The prices come from Yahoo Finance's
free data, which can be a little delayed and isn't an official feed. Stock orders themselves go to your
Coinbase account like crypto orders. If you use your own domain later, add it to `SITE_ORIGINS` at the
top of the function and deploy it again.

## 2. Your own domain (about $10–15 a year)

1. Buy a domain from any registrar (for example Cloudflare, Porkbun or Namecheap).
2. GitHub → the `trade-dec` repository → **Settings → Pages → Custom domain**. Type your domain and save.
3. At your registrar, add the DNS records GitHub shows. For a root domain like `tradedesk.app` that's four
   **A** records: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`. For `www`,
   add a **CNAME** to `jaydonatenow.github.io`.
4. When GitHub says the DNS check passed, tick **Enforce HTTPS**.
5. Tell Claude the domain. These need updating together, in one change:
   - the allowed sites in `supabase/functions/coinbase/index.ts` and `supabase/functions/alerts/index.ts`
     (then paste both into Supabase again)
   - Supabase → **Authentication → URL Configuration**: Site URL and Redirect URLs
6. Heads-up: browsers keep each site's saved data separately. On the new domain, people log in again and
   reconnect their Coinbase key once. Their account data is safe in Supabase.

## 3. Real email (free tier is enough to start)

Needed so password-reset and confirmation emails reach everyone. Supabase's built-in email only sends to
your own team.

1. Create an account at an email-sending service such as Resend (resend.com). Add your domain and add the
   DNS records it shows at your registrar, then wait until it says **Verified**.
2. In Resend, create an API key. Copy it straight into the next step, and don't paste it anywhere else.
3. Supabase → **Authentication → Emails → SMTP Settings** → turn on custom SMTP:
   host `smtp.resend.com`, port `465`, username `resend`, password = that API key,
   sender e.g. `no-reply@yourdomain`. Save.
4. Supabase → **Authentication → Sign In / Providers → Email**: turn **Confirm email** back on.
5. In `js/config.js`, set `supportEmail` to an address at your domain (it shows on the Terms and Privacy pages).

## 4. Coinbase partner application ("Sign in with Coinbase")

Fill in the form yourself: https://www.coinbase.com/developer-platform/developer-interest

Suggested description (edit as you like):

> Trade Desk (https://jaydonatenow.github.io/trade-dec/) is a free web app that helps beginners learn to
> trade and then trade their own Coinbase accounts in plain language. It has paper trading on live Coinbase
> prices, short lessons, and a real-trading screen showing balances, holdings, open orders and recent fills.
> Every order is previewed with Coinbase's own price and fee estimate and placed only after the user
> confirms. We'd like OAuth access with wallet:accounts:read, wallet:user:read, wallet:transactions:read,
> wallet:buys:create and wallet:sells:create, plus offline_access, so users can connect with "Sign in with
> Coinbase" instead of creating API keys. We never request transfer or send permissions, and the app gives
> no investment advice.

Until it's approved, people connect with their own trade-only API key (see `setup.html`).

## 5. Before charging money

- Have a lawyer review `terms.html`, `privacy.html` and `risk.html` for where you operate, and add the
  governing law and your business name.
- Check Coinbase's developer terms for paid apps.
- Payments would go through a provider like Stripe; ask Claude when you're ready.
