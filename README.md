# Trade Desk

Learn to trade with real prices and fake money.

- **Home**: the 12 most traded coins on Coinbase right now, with live prices and candle charts.
- **Practice**: $100 of practice money. You can place market, limit and stop orders with real fees included, set automatic sell points, use Replay mode and search every Coinbase coin.
- **School**: 19 short lessons in plain English, each with a hands-on demo and a quick check.

It's free, there's no sign-up, and it never places real orders. Your practice account and lesson progress are saved in your own browser.

## How it works

It's a plain static website: HTML, CSS and JavaScript, with no build step and no server.
Live prices come straight from Coinbase's free public market data (`api.exchange.coinbase.com`). The site needs no API key and sends nothing anywhere else.

| File | What it does |
| --- | --- |
| `index.html` | The page: top bar, Home, Practice and School |
| `js/runtime.js` | Live price engine. Answers every price question from Coinbase public data |
| `js/practice.js` | Practice Desk (paper trading) |
| `js/school.js` | Trading School |
| `js/shell.js` | Tabs, price tape, Home markets list, phone tab bar |
| `css/*.css` | The Trade Desk look |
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

## Notes

Practice only: nothing here is financial advice. Prices come from Coinbase's public market data. Trade Desk is an independent project and isn't made by or affiliated with Coinbase.
