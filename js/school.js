/* Trading School inside Trade Desk: short lessons with demos and checks. */
(() => {
  const MARKUP = "<header>\n  <div class=\"wrap top\">\n    <div>\n      <h1>Trading School</h1>\n      <p>The things that matter most before you risk real money, in plain dollars. Each lesson has a hands-on demo and a two-question check.</p>\n      <div class=\"links\">\n        <button class=\"btn w\" id=\"contBtn\" type=\"button\">Start lesson 1</button>\n        <a class=\"btn o\" href=\"#tab-practice\" data-tab-go=\"tab-practice\">Open the Practice Desk</a>\n      </div>\n    </div>\n    <div class=\"prog\">\n      <div class=\"small\">Your progress</div>\n      <b id=\"progN\">0 of 0</b> <span id=\"progT\">lessons done</span>\n      <div class=\"bar\"><i id=\"progBar\" style=\"width:0%\"></i></div>\n      <div class=\"units\" id=\"unitChips\"></div>\n    </div>\n  </div>\n</header>\n<main class=\"wrap\">\n  <div class=\"layout\">\n    <nav class=\"side\" id=\"side\" aria-label=\"Lessons\"></nav>\n    <div>\n      <article class=\"reader\" id=\"reader\" aria-live=\"polite\"></article>\n    </div>\n  </div>\n</main>\n<div class=\"toast\" id=\"toast\" hidden role=\"status\"></div>";
  function run(root) {
  root.innerHTML = MARKUP;
  root.addEventListener('click', (e) => { const a = e.target.closest('[data-tab-go]'); if (!a) return; e.preventDefault(); if (window.trShowTab) window.trShowTab(a.dataset.tabGo, true); });

const $=s=>root.querySelector(s);
const money=(n,d=2)=>(n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const P=s=>`<p>${s}</p>`,KEY=s=>`<div class="key">${s}</div>`,EX=s=>`<div class="ex">${s}</div>`;

const UNITS=['How markets work','Orders','Money and risk','Reading the market','Discipline'];
const L=[
/* unit 0 */
{u:0,id:'price',t:'What a price really is',w:'spread',b:[
 P('There is no single "price". At every moment there are buyers waiting and sellers waiting, listed in the <b>order book</b>.'),
 P('The <b>ask</b> is the cheapest any seller will take. The <b>bid</b> is the most any buyer will pay. The gap between them is the <b>spread</b>.'),
 KEY('Buy right now → you pay the ask. Sell right now → you get the bid.'),
 P('So the moment you buy, your coins are only worth the bid. Add the fee and every trade starts slightly down. Busy coins (Bitcoin, Ether) have tiny spreads; small coins can have wide ones.')],
 q:[['You buy with a market order. Which price do you pay?',['The bid','The ask','The last trade'],1,'You buy from the cheapest seller: the ask.'],
    ['Why is a brand-new trade usually a little down?',['The spread and the fee','The exchange takes a cut of the coin','Prices always drop after a buy'],0,'You paid the ask plus a fee but could only sell at the bid.']]},
{u:0,id:'candles',t:'Reading candlesticks',w:'candle',b:[
 P('Price charts are drawn with <b>candles</b>. Each candle is one slice of time: one minute, one hour or one day.'),
 P('The thick <b>body</b> runs from where the price <b>opened</b> to where it <b>closed</b>. The thin <b>wicks</b> show the highest and lowest prices during that time.'),
 KEY('Green: closed higher than it opened. Red: closed lower.'),
 P('Long wicks mean the price swung hard and got pushed back. A long lower wick says sellers pushed it down but buyers pushed it back up before the candle closed.')],
 q:[['A candle has a red body. What happened?',['It closed lower than it opened','Few people traded','The exchange had a problem'],0,'Red bodies close below their open.'],
    ['What do the thin wicks show?',['The fee','The highest and lowest prices in that time','Trading volume'],1,'Wicks reach the high and the low.']]},
{u:0,id:'tf',t:'Timeframes and volume',b:[
 P('The same coin looks completely different on a 1-minute chart and a 1-day chart. A "crash" on the 1-minute chart can be a tiny wiggle on the daily.'),
 P('Short timeframes are noisy; most of their moves mean nothing. Longer timeframes show the bigger direction.'),
 KEY('Check a longer timeframe before reacting to a scary move on a short one.'),
 P('<b>Volume</b> (the bars under the chart) is how much was traded. A big move on big volume has more people behind it than the same move on tiny volume.')],
 q:[['The 1-minute chart shows a sharp drop. What is a good first check?',['Sell immediately','Look at the 1-hour or 1-day chart','Buy more'],1,'A longer timeframe shows whether it matters.'],
    ['What do volume bars show?',['How much was traded','The spread','Your profit'],0,'Volume is the amount traded in each candle.']]},
/* unit 1 */
{u:1,id:'market',t:'Market orders',w:'orders:market',b:[
 P('A <b>market order</b> means "fill me now at the best price available". It almost always fills instantly.'),
 P('You don\'t control the exact price. On a small coin, a big order eats through several price levels in the order book, so your average price ends up worse than the one on screen. That is <b>slippage</b>.'),
 KEY('Market orders buy speed. They pay the higher "taker" fee: 0.9% on your tier.')],
 q:[['What is the main benefit of a market order?',['Lowest fee','It fills right away','You choose the price'],1,'Speed is the point.'],
    ['What is slippage?',['Getting a worse average price than the one on screen','A fee for selling','A type of stop order'],0,'Big orders on thin books fill across worse prices.']]},
{u:1,id:'limit',t:'Limit orders',w:'orders:limit',b:[
 P('A <b>limit order</b> sets your price. A limit buy fills only at your price or lower; a limit sell only at your price or higher.'),
 P('It waits in the order book until the market reaches it. That might be a minute, a week, or never. While it waits, the cash for it is held.'),
 KEY('Limit orders buy control. Waiting ones pay the lower "maker" fee: 0.5% on your tier.'),
 EX('If your limit buy is above the current price, it fills right away like a market order and pays the taker fee.')],
 q:[['Your limit buy is 5% below the price. The price dips 3% and recovers. What happened?',['It filled','Nothing — it never reached your price','It filled at 3% below'],1,'Your price was never reached.'],
    ['Why can a limit order cost less in fees?',['It waits on the book, so it is a maker order','Limit orders are free','It is smaller'],0,'Waiting orders pay the maker fee.']]},
{u:1,id:'stop',t:'Stop-limit orders',w:'orders:stop',b:[
 P('A <b>stop-limit</b> has two prices. The <b>stop</b> is a trigger. The <b>limit</b> is the worst price you will accept once it triggers.'),
 P('For protection: price drops to your stop → a limit sell goes live at your limit price.'),
 KEY('If the price crashes straight through both prices, the limit sell can sit there unfilled and you still own the coin.'),
 P('Putting the limit a little below the stop gives it room to fill in a fast drop. The demo shows both cases.')],
 q:[['What does the stop price do?',['Sells immediately at that price','Turns on your limit order','Sets the fee'],1,'The stop is only a trigger.'],
    ['The price gaps from above your stop to below your limit in one move. Your stop-limit sell…',['Sells at the stop','May not fill at all','Always sells at the limit'],1,'A limit never fills worse than its price.']]},
{u:1,id:'exits',t:'Take profit and stop loss',w:'orders:bracket',b:[
 P('You can attach two exits to a buy: a <b>take profit</b> above and a <b>stop loss</b> below. Whichever happens first sells; the other is cancelled.'),
 P('Thinking in dollars keeps it simple: "sell if I\'m up $15, sell if I\'m down $15". The exit prices are worked out for you, fees included.'),
 KEY('Decide your exits before you buy, while you are calm.'),
 P('While exits are attached, those coins are held by the order. To sell by hand, cancel the exits first.')],
 q:[['The take profit fills. What happens to the stop loss?',['It stays open','It is cancelled','It also sells'],1,'One exit filling cancels the other.'],
    ['When is the best time to choose your exits?',['Before you buy','After it drops','When you feel nervous'],0,'Plans made calmly are easier to follow.']]},
/* unit 2 */
{u:2,id:'fees',t:'Fees and break-even',w:'fees',b:[
 P('You pay a fee to get in and a fee to get out. Two market orders on your tier cost about 0.9% + 0.9% ≈ 1.8% of the trade.'),
 KEY('A coin has to rise more than your total fees before you are up anything at all.'),
 P('Small, frequent trades lose a big share to fees. Limit orders (0.5%) cut the cost when you are not in a hurry. Try different amounts in the calculator.')],
 q:[['About how much does a $100 market buy then market sell cost in fees on your tier?',['$0.18','$1.80','$18'],1,'0.9% twice ≈ 1.8%.'],
    ['What lowers fees on a trade you are not rushing?',['Market orders','Limit orders that wait','Trading more often'],1,'Maker fees are lower.']]},
{u:2,id:'avail',t:'Total vs. available cash',b:[
 P('Your account total and the cash you can trade with are often different numbers.'),
 P('Money is <b>held</b> by open buy orders, and coins are held by open sell orders (including exits). Held money still counts in your total, but it can\'t be spent twice.'),
 EX('On a real account, money from selling stock can also take time to <b>settle</b> before it can buy crypto. That is how an account can show $60 but only $13 available.'),
 KEY('Cancelling an order releases what it was holding.')],
 q:[['You have $50 cash and a $30 limit buy waiting. How much can you spend on a new order?',['$50','$20','$80'],1,'$30 is held.'],
    ['Why might sale money not be available right away?',['It has to settle','The app is slow','You hit a limit'],0,'Settlement takes time on some sales.']]},
{u:2,id:'size',t:'How big should a trade be?',w:'size',b:[
 P('Most beginners pick a trade size by feel. Professionals start from the loss they can accept.'),
 KEY('Position size = dollars you are willing to lose ÷ distance to your stop.'),
 P('If you will lose at most $3 and your stop is 10% below, the position is $30. With a 20% stop, the same $3 risk means a $15 position.'),
 P('A widely used rule of thumb is risking about 1–2% of the account on any one trade, so a losing streak can\'t wipe you out. On a small account that can feel tiny; that is the point.')],
 q:[['You will risk $4 and your stop is 20% below. How big is the position?',['$4','$20','$80'],1,'$4 ÷ 0.20 = $20.'],
    ['Why size by risk?',['It guarantees profit','It keeps any single loss small','Exchanges require it'],1,'It limits damage from trades that fail.']]},
{u:2,id:'rr',t:'Risk vs. reward',w:'rr',b:[
 P('Every trade has a possible gain (your take profit) and a possible loss (your stop). Their ratio decides how often you need to be right.'),
 KEY('Win rate needed to break even = loss ÷ (gain + loss), before fees.'),
 P('Risking $15 to make $15 means you must win more than half the time just to break even, and more once fees are in. Risking $5 to make $15 needs only about 1 win in 4.'),
 P('Nothing about a good ratio makes a trade likely to win. It only changes how many wins you need.')],
 q:[['You risk $10 to make $10. Before fees, what win rate breaks even?',['25%','50%','75%'],1,'10 ÷ (10+10) = 50%.'],
    ['You risk $5 to make $15. Break-even win rate before fees?',['25%','50%','33%'],0,'5 ÷ 20 = 25%.']]},
/* unit 3 */
{u:3,id:'trend',t:'Trends, support and resistance',w:'trend',b:[
 P('An <b>uptrend</b> makes higher highs and higher lows. A <b>downtrend</b> makes lower highs and lower lows. Sideways is neither.'),
 P('<b>Support</b> is a price area where buying has stopped drops before. <b>Resistance</b> is an area where selling has stopped rises before.'),
 KEY('These are areas, not exact lines, and they break all the time.'),
 P('Traders use them to place orders: a limit buy near support, a stop just under it, a take profit near resistance. None of it predicts the future.')],
 q:[['Higher highs and higher lows describe…',['An uptrend','A downtrend','Sideways'],0,'Each swing goes a bit higher.'],
    ['What is support?',['A guaranteed bottom','An area where buying has stopped drops before','The exchange\'s help desk'],1,'An area, never a guarantee.']]},
{u:3,id:'vol',t:'Volatility: how much it swings',w:'vol',b:[
 P('<b>Volatility</b> is how much a price typically moves. It decides how far away your stop must be so normal wiggles don\'t knock you out.'),
 P('The bars use the typical daily swing on a $45 position from your December screen. Small coins can swing several times more than Bitcoin.'),
 KEY('A wild coin needs a wider stop, which means a smaller position for the same dollar risk.')],
 q:[['A coin swings about $10 a day on $45. Your stop is $2 away. What is likely?',['Normal moves stop you out','It never gets hit','Fees go down'],0,'The stop sits inside the normal daily wiggle.'],
    ['Wider stop, same dollar risk. The position should be…',['Bigger','Smaller','The same'],1,'Size = risk ÷ distance.']]},
{u:3,id:'hype',t:'Big gainers, news and hype',b:[
 P('A coin that already jumped 40% is famous for that jump, but the jump is in the past. It can keep running or give it all back.'),
 P('Late buyers often buy from early buyers taking profit. Sharp moves on low volume reverse easily.'),
 KEY('"It went up a lot" is information about yesterday, not a reason by itself.'),
 P('If you trade a fast mover, size it smaller and set exits first. Practice on the Practice Desk with fake money until your plan works more often than not.')],
 q:[['A coin is up 40% this week. What do you actually know?',['It will keep going','What already happened','It will crash'],1,'Past moves don\'t say what comes next.'],
    ['A sensible way to treat a fast mover?',['Bigger size','Smaller size and exits set first','No stop, it\'s going up'],1,'Fast movers can reverse fast.']]},
/* unit 4 */
{u:4,id:'plan',t:'The plan before the trade',b:[
 P('Write four things before every trade: <b>why</b> you are taking it, <b>where you get in</b>, <b>where you get out</b> if wrong, and <b>where you take profit</b>.'),
 KEY('If you can\'t say where you are wrong, don\'t take the trade.'),
 P('Then use orders so the plan runs itself: a limit to get in, exits to get out. Moving a stop further away mid-trade is usually fear talking.')],
 q:[['Which is part of a trade plan?',['Where you will exit if wrong','How you feel today','The coin\'s logo'],0,'The exit if wrong comes first.'],
    ['Your trade drops toward your stop. You want to move it lower. That is usually…',['Good planning','Fear changing the plan','Required by the exchange'],1,'Stick to the plan you made calmly.']]},
{u:4,id:'mind',t:'FOMO, revenge and overtrading',b:[
 P('<b>FOMO</b> (fear of missing out): chasing a coin because it is moving. <b>Revenge trading</b>: jumping into another trade to win back a loss. <b>Overtrading</b>: trading because you are bored.'),
 P('All three make trades bigger, faster and less planned, and each extra trade pays more fees.'),
 KEY('After a loss, take a break before the next trade.')],
 q:[['Right after a loss you want to win it back fast. That is…',['Revenge trading','Position sizing','A take profit'],0,'It leads to bigger, worse trades.'],
    ['What helps after a losing trade?',['Doubling the next trade','A pause and a look at the plan','Removing stops'],1,'Reset first.']]},
{u:4,id:'odds',t:'The honest numbers',b:[
 P('Short-term trading is hard. A large study of people who day-traded Brazilian futures for 300 or more days found about 97% lost money, and only about 1% earned more than minimum wage (Chague, De Losso and Giovannetti, 2019).'),
 P('That doesn\'t mean nobody wins. It means the default outcome is losing, mostly to fees, poor sizing and emotional decisions.'),
 KEY('Prove a plan with practice money first. Scale up only after it works consistently.')],
 q:[['What does the research on day traders mostly show?',['Most lose money','Most double their money','It is easy once you learn candles'],0,'The large majority lost money.'],
    ['When does it make sense to trade bigger?',['After one good win','After a plan works consistently','When you feel lucky'],1,'Consistency first, then scale.']]},
{u:4,id:'journal',t:'Journal and weekly review',b:[
 P('Record every trade: why, the plan, what happened, and one lesson. A notebook works, and a trade journal is coming to this site.'),
 P('Once a week, look for patterns: which setups worked, which mistakes repeat, how much went to fees.'),
 KEY('You can\'t fix what you don\'t write down.')],
 q:[['What is most useful to record?',['The plan and what actually happened','Only wins','Nothing'],0,'Comparing plan to result is how you improve.'],
    ['When reviewing, look at…',['Only winning trades','Patterns in wins and losses','Other people\'s trades'],1,'Losses teach the most.']]},
{u:4,id:'hours',t:'Crypto vs. stocks',b:[
 P('Crypto trades all day, every day. US stocks trade in regular hours, 9:30 AM–4:00 PM Eastern on weekdays.'),
 P('On your real account we saw this: a stock market sell after 4 PM was refused, and after-hours orders had to be whole shares. Automatic stop orders aren\'t available for stocks there, so stock sell points have to be watched.'),
 KEY('Know when your market is open before you plan an exit.')],
 q:[['When can crypto be traded?',['Weekdays only','9:30–4:00 Eastern','Any time'],2,'It never closes.'],
    ['You own 0.1 shares at 6 PM Eastern. On your account you…',['Can market sell now','Wait for regular hours','Can only sell on weekends'],1,'After hours needed whole shares.']]},
];
const RULES=['Decide your exit if wrong before you buy.','Size the trade from the loss you can accept.','Know your fees: about 1.8% round trip with market orders.','Use limit orders when you are not in a hurry.','Check a longer timeframe before reacting.','A big past move is not a reason by itself.','After a loss, pause before the next trade.','Write every trade down and review weekly.','Practice with fake money until a plan works consistently.'];

/* ---------- state ---------- */

/* Try it: each lesson can open Practice set up for it, and checks off once it's really done there */
const TRY={
 price:{text:'Buy $5 of Starknet with a market order. Watch the order book: you pay the ask, the cheapest seller.',setup:{sym:'STRK',side:'buy',type:'market',amt:5},need:d=>d.kind==='order'&&d.side==='buy'},
 candles:{text:'Switch the chart to 1h, then point at a candle to read where it opened, its high, its low and where it closed.',setup:{tf:'5m',focus:'chart'},need:d=>d.kind==='tf'&&d.tf==='1h'},
 tf:{text:'Switch the chart to 1d for the long view. Turn on Volume to see how much traded in each candle.',setup:{tf:'5m',focus:'chart'},need:d=>d.kind==='tf'&&d.tf==='1d'},
 market:{text:'Buy $10 of any coin with a market order. It fills at once at the best price sellers offer.',setup:{side:'buy',type:'market',amt:10},need:d=>d.kind==='order'&&d.side==='buy'&&d.type==='market'},
 limit:{text:'Place a limit buy 1% below the price. It waits on the book until the price drops to it.',setup:{side:'buy',type:'limit',amt:10,limitPct:-1},need:d=>d.kind==='order'&&d.side==='buy'&&d.type==='limit'},
 stop:{text:'Place a stop-limit sell 2% under the price on a coin you own. If you own none, buy $5 first.',setup:{side:'sell',type:'stop',stopPct:-2},need:d=>d.kind==='order'&&d.side==='sell'&&d.type==='stop'},
 exits:{text:'Buy $10 with Take profit / stop loss switched on, so it sells by itself either way.',setup:{side:'buy',type:'market',amt:10,exits:true,tp:2,sl:2},need:d=>d.kind==='order'&&d.side==='buy'&&d.exits},
 fees:{text:'Buy $10, then sell it right away. Compare what you got back with the $10: the gap is the two fees and the spread.',setup:{side:'buy',type:'market',amt:10},need:d=>d.kind==='order'&&d.side==='sell'},
 avail:{text:'Place a limit buy 5% below the price and watch Available cash drop while the order waits.',setup:{side:'buy',type:'limit',amt:10,limitPct:-5},need:d=>d.kind==='order'&&d.side==='buy'&&d.type==='limit'},
 size:{text:'Buy with a stop loss of $1, so the most this trade can lose is about $1.',setup:{side:'buy',type:'market',amt:10,exits:true,tp:2,sl:1},need:d=>d.kind==='order'&&d.side==='buy'&&d.exits},
 rr:{text:'Set take profit at $3 and stop loss at $1, three to one, then buy.',setup:{side:'buy',type:'market',amt:10,exits:true,tp:3,sl:1},need:d=>d.kind==='order'&&d.side==='buy'&&d.exits},
 trend:{text:'Use the Level tool to mark a price the chart keeps bouncing off: a floor or a ceiling.',setup:{tf:'1h',tool:'level',focus:'chart'},need:d=>d.kind==='draw'},
 vol:{text:'Turn on RSI under the chart and see how fast the coin has moved lately.',setup:{focus:'chart'},need:d=>d.kind==='ind'&&d.ind==='rsi'&&d.on},
 plan:{text:'Before you buy, set both sell points: how much up you sell at, and how much down.',setup:{side:'buy',type:'market',amt:10,exits:true},need:d=>d.kind==='order'&&d.side==='buy'&&d.exits},
};
function tryCard(l){const t=TRY[l.id];if(!t)return '';const done=S.tried&&S.tried[l.id];
 return `<div class="try${done?' done':''}"><div class="try-t"><span class="try-k">${done?'✓ Done in Practice':'Try it in Practice'}</span><p>${t.text}</p></div><button type="button" class="${done?'ghost':'go'}" data-try="${l.id}">${done?'Try again':'Try it'}</button></div>`}
function startTry(id){const t=TRY[id],l=L.find(x=>x.id===id);if(!t||!l)return;S.trying=id;save();
 if(window.trShowTab)window.trShowTab('tab-practice',true);
 const t0=Date.now();(function wait(){if(window.PD&&window.PD.setup){window.PD.setup(Object.assign({},t.setup,{task:{id,text:t.text,title:l.t}}));return}if(Date.now()-t0<6000)setTimeout(wait,100)})()}
function onPractice(d){const id=S.trying,t=id&&TRY[id];if(!t||!d)return;let hit=false;try{hit=t.need(d)}catch(e){}if(!hit)return;
 S.tried=S.tried||{};S.tried[id]=Date.now();S.trying=null;save();all();
 const l=L.find(x=>x.id===id);if(window.PD){window.PD.tryDone();window.PD.toast('Try it done: '+(l?l.t:'lesson')+' ✓')}}
let S={v:1,done:{},quiz:{},cur:L[0].id};
let db=null,docPath=null,dbOK=false,sT=null,busy=false,dirty=false;
function save(){try{localStorage.setItem('td-school',JSON.stringify(S))}catch(e){}
  if(!dbOK)return;dirty=true;clearTimeout(sT);sT=setTimeout(flush,1000)}
async function flush(){if(busy||!dirty)return;busy=true;dirty=false;try{await db.doc(docPath).set(JSON.parse(JSON.stringify(S)))}catch(e){}busy=false;if(dirty)flush()}
function adopt(x){if(x&&x.v===1&&x.done){S=Object.assign({v:1,done:{},quiz:{},cur:L[0].id},JSON.parse(JSON.stringify(x)));if(!L.find(l=>l.id===S.cur))S.cur=L[0].id;return true}return false}

/* ---------- widgets ---------- */
const W={};
W.spread=()=>`<div class="widget"><h3>A live-style order book</h3><div class="book">
 <div class="a"><span>Sellers (ask)</span><span>$0.04345</span><span>$750 waiting</span></div>
 <div class="a"><span></span><span>$0.04344</span><span>$756 waiting</span></div>
 <div class="a"><span>Best ask</span><b>$0.04342</b><span>$6 waiting</span></div>
 <div class="s"><span>Spread</span><span>$0.00004</span><span>about 0.09%</span></div>
 <div class="b"><span>Best bid</span><b>$0.04338</b><span>$1 waiting</span></div>
 <div class="b"><span></span><span>$0.04337</span><span>$787 waiting</span></div>
 <div class="b"><span>Buyers (bid)</span><span>$0.04336</span><span>$741 waiting</span></div>
 </div><p class="small mut">Shaped like the STRK book on Dec 16. A market buy takes from the top seller; a market sell goes to the top buyer.</p></div>`;
W.candle=()=>`<div class="widget"><h3>Build a candle</h3><div class="row" style="grid-template-columns:minmax(0,1fr) minmax(0,220px);align-items:center">
 <div class="row">${['open','high','low','close'].map((k,i)=>`<div class="fld"><label for="c-${k}">${k[0].toUpperCase()+k.slice(1)}: <span id="cv-${k}"></span></label><input type="range" id="c-${k}" min="0" max="100" value="${[40,90,20,70][i]}"></div>`).join('')}</div>
 <svg id="candleSvg" viewBox="0 0 220 240" style="max-width:220px;margin:auto" role="img" aria-label="Candle drawn from your values"></svg></div></div>`;
W.fees=()=>`<div class="widget"><h3>Fee and break-even calculator</h3><div class="row">
 <div class="fld"><label for="f-amt">Trade size ($)</label><input id="f-amt" inputmode="decimal" value="45"></div>
 <div class="fld"><label for="f-in">Getting in</label><select id="f-in"><option value=".009">Market (0.9%)</option><option value=".005">Limit that waits (0.5%)</option></select></div>
 <div class="fld"><label for="f-out">Getting out</label><select id="f-out"><option value=".009">Market (0.9%)</option><option value=".005">Limit that waits (0.5%)</option></select></div></div>
 <div class="out" id="f-res"></div></div>`;
W.size=()=>`<div class="widget"><h3>Position size calculator</h3><div class="row">
 <div class="fld"><label for="s-acct">Account ($)</label><input id="s-acct" inputmode="decimal" value="63"></div>
 <div class="fld"><label for="s-risk">Risk per trade (%)</label><input id="s-risk" inputmode="decimal" value="2"></div>
 <div class="fld"><label for="s-stop">Stop distance (%)</label><input id="s-stop" inputmode="decimal" value="10"></div></div>
 <div class="out" id="s-res"></div></div>`;
W.rr=()=>`<div class="widget"><h3>How often do you need to win?</h3><div class="row">
 <div class="fld"><label for="r-gain">Take profit: up $</label><input id="r-gain" inputmode="decimal" value="15"></div>
 <div class="fld"><label for="r-loss">Stop loss: down $</label><input id="r-loss" inputmode="decimal" value="15"></div>
 <div class="fld"><label for="r-size">Trade size ($)</label><input id="r-size" inputmode="decimal" value="45"></div></div>
 <div class="out" id="r-res"></div><div id="r-bar" style="margin-top:12px"></div></div>`;
W.vol=()=>{const d=[['STRK',13.74],['ZEC',5.51],['VVV',5.17],['NEAR',4.66],['TAO',3.80],['BTC',3.58],['SOL',3.54],['ETH',3.43],['DOGE',3.39],['XRP',3.11]];const mx=14;
 return `<div class="widget"><h3>Typical daily swing on a $45 position</h3><div style="display:grid;gap:6px">${d.map(([s,v])=>`<div style="display:grid;grid-template-columns:56px minmax(0,1fr) 64px;gap:10px;align-items:center"><b>${s}</b><div style="background:var(--card);border-radius:6px;height:22px"><div style="width:${v/mx*100}%;height:100%;background:${s==='STRK'?'var(--dn)':'var(--em)'};border-radius:6px"></div></div><span>${money(v)}</span></div>`).join('')}</div><p class="small mut">From your December 15 market screen (average daily high-to-low range).</p></div>`};
W.trend=()=>`<div class="widget"><h3>Uptrend with support and resistance</h3><svg id="trendSvg" viewBox="0 0 640 260" role="img" aria-label="Sample chart with an uptrend, a support area and a resistance area"></svg><p class="small mut">Made-up example chart.</p></div>`;
W.orders=kind=>{
 const info={market:'Market buy: fills at once at the best ask.',limit:'Limit buy 3% below the start price.',stop:'Stop-limit sell: stop 4% below, limit 5% below.',bracket:'Buy, then take profit at +6% and stop loss at −5%.'}[kind];
 return `<div class="widget"><h3>Watch the order work</h3><p class="small mut" style="margin-top:0">${info}</p>
 <div class="seg" id="o-path"><button type="button" data-p="calm" aria-pressed="true">Gentle dip</button><button type="button" data-p="crash" aria-pressed="false">Fast crash</button><button type="button" data-p="rally" aria-pressed="false">Rally</button></div>
 <svg id="oSvg" viewBox="0 0 640 260" role="img" aria-label="Price path with order levels" style="margin-top:12px"></svg>
 <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px"><button class="go" id="o-play" type="button">Play</button><span id="o-msg" style="font-weight:700"></span></div></div>`};

const PATHS={
 calm:[100,99.6,99.1,98.7,98.2,97.4,96.8,96.2,95.9,96.4,97.1,98,98.6,99.4,100.2,101,101.8,102.6,103.5,104.4,105.2,106.1,106.6,107],
 crash:[100,99.7,99.2,98.6,98.1,97.6,93.8,92.5,91.9,92.4,93.1,93.4,93,92.6,92.2,91.8,91.5,91.9,92.3,92,91.6,91.2,90.8,90.5],
 rally:[100,100.4,101,101.7,102.1,102.9,103.4,104.2,104.8,105.3,105.9,106.4,106.9,107.2,107.6,108.1,108.4,108.8,109.1,109.6,110,110.2,110.5,111]};
function orderSim(kind,path,upto){
 // returns levels and event text up to index upto
 const lv=[];let msg='',fillAt=null;
 if(kind==='market'){fillAt=0;msg=`Bought instantly at ${path[0].toFixed(2)}.`;lv.push(['Filled here',path[0],'up'])}
 if(kind==='limit'){const lim=97;lv.push(['Limit buy',lim,'up']);for(let i=0;i<=upto;i++)if(path[i]<=lim){fillAt=i;break}
   msg=fillAt!=null?`Price reached your limit, so it bought at ${lim.toFixed(2)}.`:(upto>=path.length-1?'The price never reached your limit. Nothing bought, no fee paid.':'Waiting for the price to reach your limit…')}
 if(kind==='stop'){const st=96,li=95;lv.push(['Stop trigger',st,'dn'],['Limit (worst price)',li,'mut']);let trig=null;
   for(let i=0;i<=upto;i++){if(trig==null&&path[i]<=st)trig=i;if(trig!=null&&path[i]>=li){fillAt=i;break}}
   if(trig!=null&&fillAt==null&&upto>=path.length-1)msg='Stop triggered, but the price fell straight past your limit. Never sold — you still own it.';
   else if(fillAt!=null)msg=fillAt===trig?`Stop triggered and the limit sell filled at ${path[fillAt].toFixed(2)}.`:`The price fell past your limit first; it only sold later, when the price climbed back to ${path[fillAt].toFixed(2)}.`;
   else msg=trig!=null?'Stop triggered. Limit sell is live, waiting for a price at or above the limit…':(upto>=path.length-1?'Price never hit the stop. Nothing happened.':'Watching the stop…')}
 if(kind==='bracket'){const tp=106,sl=95;lv.push(['Take profit',tp,'up'],['Stop loss',sl,'dn'],['Bought',100,'mut']);
   for(let i=1;i<=upto;i++){if(path[i]>=tp){fillAt=i;msg='Take profit hit first: sold for about +6%. Stop loss cancelled.';break}if(path[i]<=sl){fillAt=i;msg='Stop loss hit first: sold for about −5% (plus a little slippage). Take profit cancelled.';break}}
   if(fillAt==null)msg=upto>=path.length-1?'Neither exit was hit yet. Still holding.':'Holding. Waiting for one exit…'}
 return {lv,msg,fillAt};
}
function drawPath(svg,path,levels,upto,fillAt){
 const vals=[...path,...levels.map(l=>l[1])],lo=Math.min(...vals)-1.5,hi=Math.max(...vals)+1.5,w=640,h=260,x=i=>40+i*(560/(path.length-1)),y=v=>h-24-(v-lo)/(hi-lo)*(h-44);
 let s='';
 levels.forEach(([t,v,k],j)=>{const below=levels.some(([,v2],j2)=>j2<j&&Math.abs(y(v2)-y(v))<22);s+=`<line x1="40" x2="600" y1="${y(v)}" y2="${y(v)}" stroke="var(--${k})" stroke-dasharray="7 6" stroke-width="2"/><text x="${below?600:44}" y="${below?y(v)+18:y(v)-6}" font-size="15" font-weight="700" fill="var(--${k})" text-anchor="${below?'end':'start'}">${t}</text>`});
 // candles only: each step is one candle, opening where the last one closed
 const bw=Math.max(4,Math.min(16,560/(path.length-1)*0.6));
 for(let i=1;i<=upto;i++){const o=path[i-1],c=path[i],k=c>=o?'var(--up)':'var(--dn)',t=y(Math.max(o,c)),hi=Math.max(o,c)+0.35,lo=Math.min(o,c)-0.35;
  s+=`<line x1="${x(i)}" x2="${x(i)}" y1="${y(hi)}" y2="${y(lo)}" stroke="${k}" stroke-width="2"/><rect x="${x(i)-bw/2}" y="${t}" width="${bw}" height="${Math.max(2,y(Math.min(o,c))-t)}" fill="${k}" rx="1.5"/>`}
 s+=`<circle cx="${x(upto)}" cy="${y(path[upto])}" r="6" fill="var(--ink)"/>`;
 if(fillAt!=null&&fillAt<=upto)s+=`<circle cx="${x(fillAt)}" cy="${y(path[fillAt])}" r="10" fill="none" stroke="var(--em)" stroke-width="4"/>`;
 s+=`<text x="40" y="${h-2}" font-size="13" fill="var(--mut)">start</text><text x="600" y="${h-2}" font-size="13" fill="var(--mut)" text-anchor="end">later</text>`;
 svg.innerHTML=s;
}
let playT=null;
function bindOrders(kind){
 let pk='calm';
 const svg=$('#oSvg'),msg=$('#o-msg');
 const show=u=>{const p=PATHS[pk],r=orderSim(kind,p,u);drawPath(svg,p,r.lv,u,r.fillAt);msg.textContent=r.msg};
 show(0);
 $('#o-path').onclick=e=>{const b=e.target.closest('button');if(!b)return;pk=b.dataset.p;root.querySelectorAll('#o-path button').forEach(x=>x.setAttribute('aria-pressed',x===b));clearInterval(playT);show(0)};
 $('#o-play').onclick=()=>{clearInterval(playT);const p=PATHS[pk];
   if(matchMedia('(prefers-reduced-motion: reduce)').matches){show(p.length-1);return}
   let i=0;playT=setInterval(()=>{show(i);if(i>=p.length-1)clearInterval(playT);i++},220)};
}
function bindCandle(){
 const ks=['open','high','low','close'],svg=$('#candleSvg');
 const upd=()=>{let [o,h,l,c]=ks.map(k=>+$('#c-'+k).value);
   h=Math.max(h,o,c);l=Math.min(l,o,c);
   ks.forEach((k,i)=>$('#cv-'+k).textContent='$'+([o,h,l,c][i]/10+40).toFixed(2));
   const y=v=>220-v*2,col=c>=o?'var(--up)':'var(--dn)',top=Math.max(o,c),bot=Math.min(o,c);
   svg.innerHTML=`<line x1="70" x2="70" y1="${y(h)}" y2="${y(l)}" stroke="${col}" stroke-width="4"/><rect x="45" y="${y(top)}" width="50" height="${Math.max(3,y(bot)-y(top))}" fill="${col}" rx="3"/>
   ${[['High',h],['Low',l],[c>=o?'Close':'Open',top],[c>=o?'Open':'Close',bot]].map(([t,v])=>`<line x1="100" x2="118" y1="${y(v)}" y2="${y(v)}" stroke="var(--mut)"/><text x="122" y="${y(v)+5}" font-size="15" fill="var(--ink)">${t}</text>`).join('')}
   <text x="70" y="236" font-size="14" text-anchor="middle" font-weight="700" fill="${col}">${c>=o?'Green: closed up':'Red: closed down'}</text>`};
 ks.forEach(k=>$('#c-'+k).oninput=upd);upd();
}
const n=id=>{const v=parseFloat(String($(id).value).replace(/[$,%\s]/g,''));return isFinite(v)?v:0};
const out=(id,items)=>$(id).innerHTML=items.map(([t,v,c])=>`<div><span class="small mut">${t}</span><b class="${c||''}">${v}</b></div>`).join('');
function bindFees(){const f=()=>{const a=n('#f-amt'),i=+$('#f-in').value,o=+$('#f-out').value,fi=a*i,fo=(a-fi)*o,tot=fi+fo,be=1/((1-i)*(1-o))-1;
  out('#f-res',[['Fee to get in',money(fi)],['Fee to get out',money(fo)],['Total fees',money(tot),'dn'],['Coin must rise',`${(be*100).toFixed(2)}% to break even`]])};
 ['#f-amt','#f-in','#f-out'].forEach(s=>$(s).oninput=f);f()}
function bindSize(){const f=()=>{const a=n('#s-acct'),r=n('#s-risk')/100,st=n('#s-stop')/100,risk=a*r,pos=st>0?risk/st:0;
  out('#s-res',[['Most you would lose',money(risk),'dn'],['Position size',money(Math.min(pos,a))],['Share of account',a?`${(Math.min(pos,a)/a*100).toFixed(0)}%`:'—']])};
 ['#s-acct','#s-risk','#s-stop'].forEach(s=>$(s).oninput=f);f()}
function bindRR(){const f=()=>{const g=n('#r-gain'),l=n('#r-loss'),sz=n('#r-size'),fee=sz*0.018,need=g+l>0?l/(g+l):0,needF=g+l>0?(l+fee)/(g+l):0;
  out('#r-res',[['Reward to risk',l?`${(g/l).toFixed(2)} to 1`:'—'],['Win rate needed (no fees)',`${(need*100).toFixed(0)}%`],['With market-order fees',`${(Math.min(1,needF)*100).toFixed(0)}%`,'dn']]);
  $('#r-bar').innerHTML=`<div style="display:flex;height:26px;border-radius:8px;overflow:hidden"><div style="width:${Math.min(100,needF*100)}%;background:var(--dn)"></div><div style="flex:1;background:var(--em)"></div></div><p class="small mut">Red: share of trades you must win just to break even, fees included.</p>`};
 ['#r-gain','#r-loss','#r-size'].forEach(s=>$(s).oninput=f);f()}
function bindTrend(){
 const svg=$('#trendSvg');let p=40,s='';const pts=[];
 const wave=[0,3,6,4,2,5,9,12,10,8,11,15,18,16,13,15,19,23,26,24,21,23,27,30];
 wave.forEach((v,i)=>{const o=p,c=40+v*3+(i%3-1)*2;pts.push([o,c]);p=c});
 const y=v=>240-(v-30)*1.9,x=i=>40+i*24;
 s+=`<rect x="30" y="${y(140)}" width="590" height="${y(122)-y(140)}" fill="var(--dn)" opacity=".12"/><text x="36" y="${y(140)+16}" font-size="14" font-weight="700" fill="var(--dn)">Resistance area</text>`;
 s+=`<line x1="${x(0)}" y1="${y(38)}" x2="${x(23)}" y2="${y(112)}" stroke="var(--up)" stroke-width="2.5" stroke-dasharray="8 6"/><text x="${x(13)}" y="${y(70)+28}" font-size="14" font-weight="700" fill="var(--up)">Higher lows: uptrend</text>`;
 pts.forEach(([o,c],i)=>{const h=Math.max(o,c)+4,l=Math.min(o,c)-4,col=c>=o?'var(--up)':'var(--dn)';s+=`<line x1="${x(i)}" x2="${x(i)}" y1="${y(h)}" y2="${y(l)}" stroke="${col}" stroke-width="2"/><rect x="${x(i)-7}" y="${y(Math.max(o,c))}" width="14" height="${Math.max(2,y(Math.min(o,c))-y(Math.max(o,c)))}" fill="${col}"/>`});
 svg.innerHTML=s;
}

/* ---------- render ---------- */
function progress(){
 const d=L.filter(l=>S.done[l.id]).length;
 $('#progN').textContent=`${d} of ${L.length}`;$('#progBar').style.width=(d/L.length*100)+'%';
 $('#unitChips').innerHTML=UNITS.map((u,i)=>{const ls=L.filter(l=>l.u===i),k=ls.filter(l=>S.done[l.id]).length;return `<span>${u} ${k}/${ls.length}</span>`}).join('');
 const next=L.find(l=>!S.done[l.id]);
 $('#contBtn').textContent=d===0?'Start lesson 1':next?`Continue: ${next.t}`:'Review the rules';
 $('#contBtn').dataset.go=next?next.id:'rules';
}
function side(){
 $('#side').innerHTML=UNITS.map((u,ui)=>`<h2>${u}</h2><ul>${L.map((l,i)=>[l,i]).filter(([l])=>l.u===ui).map(([l,i])=>`<li class="${S.done[l.id]?'done':''}"><button type="button" data-l="${l.id}" aria-current="${S.cur===l.id}"><span class="tick">${S.done[l.id]?'✓':i+1}</span>${l.t}${S.tried&&S.tried[l.id]?'<span class="tried" title="Tried in Practice" aria-label="Tried in Practice"></span>':''}</button></li>`).join('')}</ul>`).join('')+
 `<h2>Summary</h2><ul><li><button type="button" data-l="rules" aria-current="${S.cur==='rules'}"><span class="tick">★</span>The rules on one page</button></li></ul>`;
}
function reader(){
 clearInterval(playT);
 if(S.cur==='rules'){
  $('#reader').innerHTML=`<p class="mut small">Summary</p><h2>The rules on one page</h2><ol class="rules">${RULES.map(r=>`<li>${r}</li>`).join('')}</ol><div class="nav2"><button type="button" class="ghost" data-go="${L[L.length-1].id}">Back to lessons</button><a class="go" style="text-decoration:none;display:inline-flex;align-items:center" href="#tab-practice" data-tab-go="tab-practice">Practice on the Practice Desk</a></div>`;return}
 const l=L.find(x=>x.id===S.cur),i=L.indexOf(l),qa=S.quiz[l.id]||{};
 const [wk,arg]=(l.w||'').split(':');
 $('#reader').innerHTML=`<p class="mut small">${UNITS[l.u]} · Lesson ${i+1} of ${L.length}</p><h2>${l.t}</h2><div class="body">${l.b.join('')}</div>${wk?W[wk](arg):''}
 <div class="quiz"><h3>Check yourself</h3>${l.q.map((q,qi)=>{const a=qa[qi];return `<div class="q"><b>${q[0]}</b><div class="opts">${q[1].map((o,oi)=>`<button type="button" data-q="${qi}" data-o="${oi}" class="${a===oi?(oi===q[2]?'right':'wrong'):''}">${o}</button>`).join('')}</div><div class="why ${a===undefined?'':a===q[2]?'up':'dn'}">${a===undefined?'':a===q[2]?'Right. '+q[3]:'Not quite. Try another answer.'}</div></div>`}).join('')}</div>
 ${tryCard(l)}<div class="nav2">${i>0?`<button type="button" class="ghost" data-go="${L[i-1].id}">Previous</button>`:'<span></span>'}<button type="button" class="go" data-go="${i<L.length-1?L[i+1].id:'rules'}">${i<L.length-1?'Next lesson':'See the rules'}</button></div>`;
 if(wk==='orders')bindOrders(arg);if(wk==='candle')bindCandle();if(wk==='fees')bindFees();if(wk==='size')bindSize();if(wk==='rr')bindRR();if(wk==='trend')bindTrend();
}
function all(){progress();side();reader()}
function go(id){S.cur=id;save();side();reader();$('#reader').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})}
let tT;function toast(t){const e=$('#toast');e.textContent=t;e.hidden=false;clearTimeout(tT);tT=setTimeout(()=>e.hidden=true,3500)}

$('#side').addEventListener('click',e=>{const b=e.target.closest('[data-l]');if(b)go(b.dataset.l)});
$('#contBtn').addEventListener('click',e=>go(e.currentTarget.dataset.go||L[0].id));
$('#reader').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.try){startTry(b.dataset.try);return}
 if(b.dataset.go){go(b.dataset.go);return}
 if(b.dataset.q!==undefined){const l=L.find(x=>x.id===S.cur),qa=S.quiz[l.id]||(S.quiz[l.id]={});qa[+b.dataset.q]=+b.dataset.o;
   if(l.q.every((q,i)=>qa[i]===q[2])&&!S.done[l.id]){S.done[l.id]=Date.now();toast('Lesson done: '+l.t)}
   save();const y=scrollY;all();scrollTo(0,y)}});

/* coach */
const QUICK=['Explain a stop-limit like I\'m brand new','Why do I need to be up more than the fee?','What does a long wick mean?','How do I pick where my stop goes?'];
if($('#chips'))$('#chips').innerHTML=QUICK.map(q=>`<button type="button">${q}</button>`).join('');
let sample=null,asking=false;
async function ask(t){if(!sample||asking||!t.trim())return;asking=true;const a=$('#ans');a.textContent='Thinking…';$('#ask').disabled=true;
 const l=L.find(x=>x.id===S.cur);
 const prompt=`You are a patient trading teacher for a complete beginner. Use plain dollar language and short sentences, explain every term, under 140 words. Teach how things work, with a small dollar example where useful. Never tell them what to buy or sell or when; if asked, explain how someone could think about it and the risks. Their fee tier: 0.9% taker, 0.5% maker. They are currently on the lesson "${l?l.t:'Rules summary'}".\n\nQuestion: ${t.trim()}`;
 try{const r=await sample(prompt,{cache:false,onText:({text})=>{a.textContent=text}});a.textContent=r.text}
 catch(e){a.textContent=e?.code==='rate_limited'?'The coach is busy. Try again in a minute.':'The coach could not answer just now.'}
 asking=false;$('#ask').disabled=false}
$('#chips')?.addEventListener('click',e=>{const b=e.target.closest('button');if(b){$('#q').value=b.textContent;ask(b.textContent)}});
$('#ask')?.addEventListener('click',()=>ask($('#q').value));

window.TDSchool={open:id=>{if(id==='rules'||L.find(x=>x.id===id))go(id)},onPractice};
if(!window.__tdTryL){window.__tdTryL=true;document.addEventListener('td:practice',e=>{try{window.TDSchool&&window.TDSchool.onPractice(e.detail)}catch(_){}})}
function start(hot){
 if(!(hot&&adopt(hot.S))){try{adopt(JSON.parse(localStorage.getItem('td-school')))}catch(e){}}
 all();
 (async()=>{try{db=await window.claude?.use?.('db');const u=await window.claude?.use?.('user');if(!db||!u)return;const id=await u.id();if(!id)return;
   docPath=`data/users/${id}/school`;
   const snap=await Promise.race([db.doc(docPath).get(),new Promise((_,r)=>setTimeout(()=>r(0),10000))]);
   if(snap.exists){adopt(snap.data());dbOK=true;all()}else if(!snap.metadata?.fromCache){dbOK=true;if(Object.keys(S.done).length||Object.keys(S.quiz).length)save()}
 }catch(e){}})();
}
start({});
return {stop:()=>{clearInterval(playT);clearTimeout(tT)}};
  }
  dash.draw('school-app', {
    mount: (el) => run(el),
    update: () => {},
    unmount: (el, made) => { if (made) made.stop(); },
  });
})();
