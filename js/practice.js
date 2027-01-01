/* Practice Desk inside Trade Desk: paper trading with fake money at live prices. */
(() => {
  const MARKUP = "<div class=\"bar\">\n  <div class=\"brand\"><span class=\"logo\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"><path d=\"M7 3v18M17 3v18\"/><rect x=\"4.5\" y=\"8\" width=\"5\" height=\"8\" rx=\"1\" fill=\"currentColor\"/><rect x=\"14.5\" y=\"5\" width=\"5\" height=\"9\" rx=\"1\" fill=\"currentColor\"/></svg></span><h1>Practice Desk</h1><span class=\"tag\">Paper money</span></div>\n  <div class=\"mkt\" id=\"mkt\" role=\"group\" aria-label=\"Markets\"></div>\n  <div class=\"acct\">\n    <div><span>Account</span><b id=\"aVal\">$100.00</b></div>\n    <div><span>Since start</span><b id=\"aChg\">even</b></div><button class=\"x\" id=\"startB\" type=\"button\">Change start money</button>\n    <span class=\"feed\"><i id=\"fDot\"></i><span id=\"fTxt\">Connecting\u2026</span></span>\n    <a class=\"school\" id=\"schoolLink\" href=\"#\"><svg class=\"ic\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M2 9l10-5 10 5-10 5z\"/><path d=\"M6 11v5c3 2 9 2 12 0v-5\"/></svg>Trading School</a>\n  </div>\n</div>\n<main class=\"page\">\n<div class=\"strip panel\">\n  <div><span id=\"sName\">Starknet \u00b7 STRK-USD</span><b class=\"last\" id=\"sLast\">\u2014</b></div>\n  <div><span>24h change</span><b id=\"s24\">\u2014</b></div>\n  <div><span>24h high</span><b id=\"sHi\">\u2014</b></div>\n  <div><span>24h low</span><b id=\"sLo\">\u2014</b></div>\n  <div><span>Spread</span><b id=\"sSp\">\u2014</b></div>\n  <div><span>Updated</span><b id=\"sUp\">\u2014</b></div>\n</div>\n<section class=\"minewrap panel\" aria-label=\"Your trades\">\n  <div class=\"hd\"><h2><svg class=\"ic\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"7\" width=\"18\" height=\"13\" rx=\"2\"/><path d=\"M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/></svg>Your trades</h2><span class=\"small mut\">Live. Green means you're up, red means you're down.</span><button class=\"x\" id=\"cpB\" type=\"button\">Copy a real trade</button></div>\n  <div class=\"mine\" id=\"mine\"></div>\n</section>\n<div class=\"desk\">\n  <section id=\"sChart\">\n    <div class=\"ph\">\n      <div class=\"tfs\" id=\"tfs\" role=\"group\" aria-label=\"Timeframe\"></div>\n      <div class=\"zbs\"><button class=\"zb rpb\" id=\"rpB\" type=\"button\" title=\"Practice on a past day's real prices, sped up\">\u25b6 Replay</button><button class=\"zb\" id=\"zIn\" type=\"button\" aria-label=\"Zoom in\">+</button><button class=\"zb\" id=\"zOut\" type=\"button\" aria-label=\"Zoom out\">\u2212</button><button class=\"zb\" id=\"zNow\" type=\"button\">Latest</button></div>\n    </div>\n    <div class=\"rpbar\" id=\"rpBar\" hidden>\n      <b class=\"rpt\">Replay</b><span id=\"rpWhen\" class=\"mut\"></span>\n      <div class=\"rpprog\" aria-hidden=\"true\"><i id=\"rpProg\"></i></div>\n      <div class=\"seg rpspd\" id=\"rpSpd\" role=\"group\" aria-label=\"Replay speed\"><button type=\"button\" data-sp=\"slow\">Slow</button><button type=\"button\" data-sp=\"normal\">Normal</button><button type=\"button\" data-sp=\"fast\">Fast</button></div>\n      <button class=\"x\" id=\"rpPlay\" type=\"button\">Pause</button><button class=\"x\" id=\"rpExit\" type=\"button\">End replay</button>\n    </div>\n    <div class=\"ohlc\" id=\"ohlc\"></div>\n    <svg id=\"chart\" role=\"img\" aria-label=\"Candlestick chart\"></svg>\n  </section>\n  <section id=\"sBook\">\n    <div class=\"ph\"><h2><svg class=\"ic\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 6h16M4 12h16M4 18h10\"/></svg>Order book</h2><span class=\"small mut\">Tap a price to use it</span></div>\n    <div class=\"book\" id=\"book\"></div>\n    <div class=\"ph\" style=\"border-top:1px solid var(--line)\"><h2><svg class=\"ic\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/></svg>Recent trades</h2></div>\n    <div class=\"trades\" id=\"trades\"></div>\n  </section>\n  <section id=\"sTicket\">\n    <div class=\"ph\"><h2><svg class=\"ic\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 5v14M5 12h14\"/></svg>Place an order</h2><span class=\"small mut\">Fake money, real prices</span></div>\n    <form class=\"tk\" id=\"ticket\" novalidate>\n      <div class=\"step\"><i>1</i>Buy or sell</div>\n      <div class=\"seg side\" role=\"group\" aria-label=\"Buy or sell\">\n        <button type=\"button\" data-v=\"buy\" aria-pressed=\"true\">Buy</button>\n        <button type=\"button\" data-v=\"sell\" aria-pressed=\"false\">Sell</button>\n      </div>\n      <div class=\"step\"><i>2</i>Order type</div>\n      <div class=\"seg type\" role=\"group\" aria-label=\"Order type\">\n        <button type=\"button\" data-v=\"market\" aria-pressed=\"true\">Market</button>\n        <button type=\"button\" data-v=\"limit\" aria-pressed=\"false\">Limit</button>\n        <button type=\"button\" data-v=\"stop\" aria-pressed=\"false\">Stop-limit</button>\n      </div>\n      <div class=\"hint\" id=\"typeHint\"></div>\n      <div class=\"step\"><i>3</i>How much</div>\n      <div class=\"f\" style=\"margin-top:0\">\n        <label for=\"amt\" id=\"amtLab\">Amount (USD)</label>\n        <div class=\"inp\"><span>$</span><input id=\"amt\" inputmode=\"decimal\" autocomplete=\"off\" value=\"10\"></div>\n        <div class=\"chips\" id=\"amtChips\"></div>\n        <div class=\"hint\" id=\"amtHint\"></div>\n      </div>\n      <div class=\"f\" id=\"fStop\" hidden>\n        <label for=\"stop\">Stop price</label>\n        <div class=\"inp\"><span>$</span><input id=\"stop\" inputmode=\"decimal\" autocomplete=\"off\"></div>\n        <div class=\"chips\" id=\"stopChips\"></div>\n        <div class=\"hint\" id=\"stopHint\"></div>\n      </div>\n      <div class=\"f\" id=\"fLimit\" hidden>\n        <label for=\"limit\" id=\"limitLab\">Limit price</label>\n        <div class=\"inp\"><span>$</span><input id=\"limit\" inputmode=\"decimal\" autocomplete=\"off\"></div>\n        <div class=\"chips\" id=\"limitChips\"></div>\n        <div class=\"hint\" id=\"limitHint\"></div>\n      </div>\n      <div class=\"f\" id=\"fExits\">\n        <label class=\"chk\"><input type=\"checkbox\" id=\"exits\"> Take profit / stop loss</label>\n        <div id=\"exitBox\" hidden>\n          <div class=\"two\">\n            <div><label for=\"tp\">Sell if up $</label><div class=\"inp\"><span>$</span><input id=\"tp\" inputmode=\"decimal\" value=\"2\"></div></div>\n            <div><label for=\"sl\">Sell if down $</label><div class=\"inp\"><span>$</span><input id=\"sl\" inputmode=\"decimal\" value=\"2\"></div></div>\n          </div>\n        </div>\n      </div>\n      <button class=\"go buy\" id=\"prevBtn\" type=\"submit\">Preview buy</button>\n      <div class=\"err\" id=\"err\" role=\"alert\"></div>\n      <div class=\"pv\" id=\"pv\" hidden></div>\n      <div class=\"sum\">\n        <div><span>Available cash</span><b id=\"tCash\">\u2014</b></div>\n        <div><span id=\"tCoinL\">STRK you own</span><b id=\"tCoin\">\u2014</b></div>\n      </div>\n      <p class=\"note\">Fees match your real tier: 0.9% when an order fills right away, 0.5% when a limit order waits. Market orders fill through the live order book, so big orders on small coins get a worse average price.</p>\n    </form>\n  </section>\n  <section id=\"sTabs\">\n    <div class=\"tabs\" role=\"tablist\" id=\"tabs\"></div>\n    <div class=\"tp\" id=\"tabp\" role=\"tabpanel\"></div>\n  </section>\n</div>\n</main>\n<div class=\"modal\" id=\"modal\" hidden role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"mT\">\n  <div class=\"box\">\n    <h3 id=\"mT\">Reset the practice account?</h3>\n    <p class=\"mut\">Every practice position, order and trade is cleared.</p>\n    <div class=\"f\"><label for=\"startAmt\">Start with</label>\n      <select id=\"startAmt\" style=\"width:100%;padding:11px;border-radius:8px;border:1px solid var(--line);background:var(--bg);font-size:16px;min-height:46px\"><option value=\"100\">$100</option><option value=\"250\">$250</option><option value=\"500\">$500</option><option value=\"1000\">$1,000</option><option value=\"5000\">$5,000</option><option value=\"10000\">$10,000</option><option value=\"25000\">$25,000</option></select></div>\n    <div class=\"two\" style=\"margin-top:14px\"><button class=\"ghost\" id=\"mNo\" type=\"button\">Keep it</button><button class=\"go sell\" id=\"mYes\" type=\"button\" style=\"margin:0\">Reset</button></div>\n  </div>\n</div>\n<div class=\"modal\" id=\"rcModal\" hidden role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"rcT\"><div class=\"box rc\" id=\"rcBox\"></div></div>\n<div class=\"modal\" id=\"rpModal\" hidden role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"rpT\">\n  <div class=\"box\">\n    <h3 id=\"rpT\">Replay a past day</h3>\n    <p class=\"mut small\" id=\"rpIntro\"></p>\n    <div class=\"f\"><label for=\"rpDay\">Day</label><select id=\"rpDay\" class=\"sel\"></select></div>\n    <div class=\"f\"><label>Speed</label><div class=\"seg rpspd\" id=\"rpSpd0\" role=\"group\" aria-label=\"Replay speed\"><button type=\"button\" data-sp=\"slow\">Slow</button><button type=\"button\" data-sp=\"normal\" aria-pressed=\"true\">Normal</button><button type=\"button\" data-sp=\"fast\">Fast</button></div><div class=\"hint\" id=\"rpSpdHint\"></div></div>\n    <div class=\"f\"><label for=\"rpCash\">Start with</label><select id=\"rpCash\" class=\"sel\"><option value=\"100\">$100</option><option value=\"250\">$250</option><option value=\"500\">$500</option><option value=\"1000\">$1,000</option><option value=\"5000\">$5,000</option><option value=\"10000\">$10,000</option><option value=\"25000\">$25,000</option></select></div>\n    <div class=\"err\" id=\"rpErr\" role=\"alert\"></div>\n    <div class=\"two\" style=\"margin-top:14px\"><button class=\"ghost\" id=\"rpNo\" type=\"button\">Cancel</button><button class=\"go buy\" id=\"rpGo\" type=\"button\" style=\"margin:0\">Start replay</button></div>\n  </div>\n</div>\n<div class=\"modal\" id=\"cpModal\" hidden role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"cpT\">\n  <div class=\"box\">\n    <h3 id=\"cpT\">Copy a real trade</h3>\n    <p class=\"mut small\">Fills in the order box with the same coin, amount and sell points as one of your real Coinbase trades. It's practice money, and nothing is placed until you press Place order.</p>\n    <div id=\"cpList\" class=\"cplist\"></div>\n    <button class=\"ghost\" id=\"cpNo\" type=\"button\" style=\"margin-top:14px;width:100%\">Close</button>\n  </div>\n</div>\n<div class=\"toast\" id=\"toast\" hidden role=\"status\"></div>";
  function run(root) {
  root.innerHTML = MARKUP;
  const lab=new MutationObserver(()=>{for(const c of root.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}});lab.observe(root,{childList:true,subtree:true});


const BASE=[['STRK','Starknet'],['BTC','Bitcoin'],['ETH','Ether'],['SOL','Solana'],['XRP','XRP'],['DOGE','Dogecoin']];
const COINS=BASE.slice(); // plus any coins added from All markets (state.watch)
const NAME=Object.fromEntries(COINS);
const SEED={BTC:44530,ETH:1386,SOL:55.02,XRP:0.7408,DOGE:0.04428,STRK:0.04355};
const FEE={taker:0.009,maker:0.005};
const TF={'1m':60,'5m':300,'15m':900,'1h':3600,'6h':21600,'1d':86400};
const SERVER='Coinbase';
const $=s=>root.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=(n,sign)=>{const a=Math.abs(n);return (n<-0.004?'−':sign&&n>0.004?'+':'')+'$'+a.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
const fmtP=p=>{if(!isFinite(p))return '—';if(p>=1000)return p.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});if(p>=1)return p.toFixed(p>=100?2:4);return p.toPrecision(4)};
const dP=p=>'$'+fmtP(p);
const num=v=>{const n=parseFloat(String(v).replace(/[$,\s]/g,''));return isFinite(n)?n:NaN};
const upDn=n=>Math.abs(n)<0.005?'even':(n>0?'up ':'down ')+money(Math.abs(n));
const cls=n=>Math.abs(n)<0.005?'':(n>0?'up':'dn');
const pct=(a,b)=>(a/b-1)*100;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const flash=(e,up)=>{if(!e)return;e.classList.remove('fl-up','fl-dn');void e.offsetWidth;e.classList.add(up?'fl-up':'fl-dn')};
const keepFl=e=>e.classList.contains('fl-up')?' fl-up':e.classList.contains('fl-dn')?' fl-dn':'';
root.addEventListener('animationend',e=>{const c=e.target.classList;if(c&&(c.contains('fl-up')||c.contains('fl-dn')))c.remove('fl-up','fl-dn')});
const kfmt=v=>v>=1e6?'$'+(v/1e6).toFixed(1)+'M':v>=1e3?'$'+(v/1e3).toFixed(1)+'k':'$'+v.toFixed(v<10?2:0);

const fresh=(start,keep)=>({v:1,start,cash:start,pos:{},orders:[],closed:[],fills:[],curve:[{t:Date.now(),v:start}],fees:0,seq:1,missions:keep?.missions||{},lessons:keep?.lessons||{},quiz:keep?.quiz||{},replays:keep?.replays||[],watch:keep?.watch||[]});
let state=fresh(100);
const mk={},candles={},daily={};
let book=null,trades=[],seenTrades=new Set();
let sel='STRK',tf='5m',side='buy',otype='market',feed='wait',tab='pos';
let vis=90,off=0,hover=null,drag=null;
let RP=null,lineDrag=null,rcQ=[];
const now=()=>RP&&RP.on?RP.t:Date.now();
const replaying=()=>!!(RP&&RP.on);

const mid=s=>mk[s]?(mk[s].bid+mk[s].ask)/2:NaN;
const last=s=>mk[s]?.last??mid(s);
const heldCash=()=>state.orders.filter(o=>o.side==='buy').reduce((a,o)=>a+o.usd,0);
const heldQty=s=>state.orders.filter(o=>o.side==='sell'&&o.sym===s).reduce((a,o)=>a+o.qty,0);
const availCash=()=>Math.max(0,state.cash-heldCash());
const availQty=s=>Math.max(0,(state.pos[s]?.qty||0)-heldQty(s));
const ownQty=s=>state.pos[s]?.qty||0;
// Selling coins that automatic sells are holding: shrink or cancel those orders first (newest first)
function release(sym,need){
  const list=state.orders.filter(o=>o.side==='sell'&&o.sym===sym).sort((a,b)=>b.id-a.id);let n=0;
  for(const o of list){if(need<=1e-12)break;const take=Math.min(need,o.qty);need-=take;n++;
    if(take>=o.qty*0.999){state.orders=state.orders.filter(x=>x!==o);continue}
    const k=(o.qty-take)/o.qty;o.qty-=take;if(o.type==='bracket'){o.spent*=k;o.gain=+(o.gain*k).toFixed(2);o.loss=+(o.loss*k).toFixed(2)}}
  return n;
}
const posVal=s=>(state.pos[s]?.qty||0)*(mk[s]?.bid||0);
const total=()=>state.cash+Object.keys(state.pos).reduce((a,s)=>a+posVal(s),0);

let db=null,docPath=null,dbReady=false,saveT=null,saving=false,dirty=false;
function save(){
  if(replaying())return; // replay trades use their own account and are never saved
  state.closed=state.closed.slice(-150);state.fills=state.fills.slice(-200);state.curve=state.curve.slice(-400);
  try{localStorage.setItem('td-practice',JSON.stringify(state))}catch(e){}
  if(!dbReady)return;dirty=true;clearTimeout(saveT);saveT=setTimeout(flush,1200);
}
async function flush(){if(saving||!dirty)return;saving=true;dirty=false;try{await db.doc(docPath).set(JSON.parse(JSON.stringify(state)))}catch(e){}saving=false;if(dirty)flush()}
function adopt(s){if(s&&s.v===1&&typeof s.cash==='number'){state=Object.assign(fresh(s.start||100),JSON.parse(JSON.stringify(s)));try{syncWatch()}catch(e){}return true}return false}

const MISSIONS=[['buy','Buy any coin with a market order'],['limit','Place a limit buy below the price'],['book','Set a limit price by tapping the order book'],['exits','Buy with take profit and stop loss'],['stop','Place a stop-limit sell on a coin you own'],['cancel','Cancel an open order'],['trig','Watch a stop-limit trigger'],['win','Close a trade for a profit after fees'],['tf','Look at the same coin on 1m and 1d candles']];
function hit(k){if(!state.missions[k]){state.missions[k]=Date.now();toast('Mission done: '+MISSIONS.find(m=>m[0]===k)[1]);save();setTabs();if(tab==='mis')renderTab()}}

function walk(sym,sideB,amount){
  const m=mk[sym];
  const lv=book&&book.sym===sym?(sideB==='buy'?book.asks:book.bids):null;
  if(!lv||!lv.length)return sideB==='buy'?m.ask:m.bid;
  let rem=amount,qty=0,usd=0;
  for(const [p,s] of lv){
    if(sideB==='buy'){const take=Math.min(rem,p*s);qty+=take/p;usd+=take;rem-=take}
    else{const take=Math.min(rem,s);qty+=take;usd+=take*p;rem-=take}
    if(rem<=1e-12)break;
  }
  if(rem>1e-12){const p=lv[lv.length-1][0]*(sideB==='buy'?1.003:0.997);if(sideB==='buy'){qty+=rem/p;usd+=rem}else{qty+=rem;usd+=rem*p}}
  return usd/qty;
}
function logFill(sym,sideB,kind,price,qty,usd,fee){state.fills.push({t:now(),sym,side:sideB,kind,price,qty,usd:+usd.toFixed(4),fee:+fee.toFixed(4)})}
function fillBuy(sym,usd,price,rate,kind){
  const fee=usd*rate,qty=(usd-fee)/price;
  state.cash-=usd;state.fees+=fee;
  const p=state.pos[sym]||(state.pos[sym]={qty:0,cost:0,opened:now(),fee:0,nq:0});
  p.qty+=qty;p.cost+=usd;p.fee=(p.fee||0)+fee;p.nq=(p.nq||0)+qty*price;logFill(sym,'buy',kind,price,qty,usd,fee);
  return {qty,fee};
}
function fillSell(sym,qty,price,rate,kind,lot){
  const p=state.pos[sym];if(!p||qty<=0)return null;
  qty=Math.min(qty,p.qty);
  const share=qty/p.qty,whole=share>0.999;
  // a trade with its own exits keeps its own cost; anything else uses the average
  const cost=whole?p.cost:lot&&lot.spent!=null?Math.min(lot.spent,p.cost):p.cost*share;
  const buyFee=(p.fee||0)*(whole?1:lot&&lot.spent!=null&&p.cost>0?cost/p.cost:share),inPx=p.nq&&p.qty?p.nq/p.qty:cost/qty;
  const gross=qty*price,fee=gross*rate,net=gross-fee;
  state.cash+=net;state.fees+=fee;p.qty-=qty;p.cost-=cost;p.fee=Math.max(0,(p.fee||0)-buyFee);p.nq=Math.max(0,(p.nq||0)-inPx*qty);
  logFill(sym,'sell',kind,price,qty,net,fee);
  const src=lot&&lot.best!=null?lot:p;
  const r={sym,spent:+cost.toFixed(4),got:+net.toFixed(4),result:+(net-cost).toFixed(4),fee:+fee.toFixed(4),opened:lot&&lot.t?lot.t:p.opened,closed:now(),why:kind,
    qty,inPx,outPx:price,fees:+(buyFee+fee).toFixed(4),best:src.best??null,worst:src.worst??null,plan:lot&&lot.gain!=null?{gain:lot.gain,loss:lot.loss}:null,replay:replaying()||undefined};
  state.closed.push(r);rcQ.push(r);setTimeout(showRecapQ,0);
  if(p.qty*price<0.005||p.qty<1e-12)delete state.pos[sym];
  if(r.result>0.004)hit('win');
  return r;
}
function addExits(sym,qty,spent,gain,loss){
  const tp=(spent+gain)/(qty*(1-FEE.maker)),sl=(spent-loss)/(qty*(1-FEE.taker));
  state.orders.push({id:state.seq++,sym,side:'sell',type:'bracket',qty,tp,sl,gain,loss,spent,t:now()});
}
function marketBuy(o){const net=o.usd*(1-FEE.taker),avg=walk(o.sym,'buy',net);return fillBuy(o.sym,o.usd,avg,FEE.taker,'Market buy')}
function place(o){
  const m=mk[o.sym],ev={kind:'order',type:o.type,side:o.side,exits:!!o.exits,sym:o.sym};
  if(o.side==='sell'&&o.release){release(o.sym,o.release);delete o.release}
  if(o.type==='limit'&&((o.side==='buy'&&m.ask<=o.limit)||(o.side==='sell'&&m.bid>=o.limit))){toast('That limit price was already reachable, so it filled right away as a taker.');o.type='market'}
  if(o.type==='market'){
    if(o.side==='buy'){const f=marketBuy(o);if(o.exits){addExits(o.sym,f.qty,o.usd,o.gain,o.loss);hit('exits')}hit('buy');toast(`Bought ${money(o.usd)} of ${o.sym}. Fee ${money(f.fee)}.`)}
    else{const r=fillSell(o.sym,o.qty,walk(o.sym,'sell',o.qty),FEE.taker,'Market sell');if(r)toast(`Sold ${o.sym} for ${money(r.got)}. Result: ${upDn(r.result)}.`)}
    state.curve.push({t:now(),v:+total().toFixed(2)});
  }else{
    state.orders.push(Object.assign({id:state.seq++,t:now(),trig:false},o));
    if(o.type==='limit'&&o.side==='buy')hit('limit');
    if(o.type==='stop'&&o.side==='sell')hit('stop');
    if(o.exits)hit('exits');
    toast('Order placed. It waits on the book.');
  }
  save();renderAll();tdEv(ev);
}
function cancel(id){state.orders=state.orders.filter(o=>o.id!==id);hit('cancel');tdEv({kind:'cancel'});save();renderAll();toast('Order cancelled. What it held is available again.')}
function match(sym){
  const m=mk[sym];if(!m)return false;let ch=false;
  {const p=state.pos[sym];if(p&&p.qty>0&&m.bid>0){const d=p.qty*m.bid-p.cost;p.best=Math.max(p.best??d,d);p.worst=Math.min(p.worst??d,d)}
   for(const o of state.orders)if(o.sym===sym&&o.type==='bracket'&&m.bid>0){const d=o.qty*m.bid-o.spent;o.best=Math.max(o.best??d,d);o.worst=Math.min(o.worst??d,d)}}
  for(const o of [...state.orders]){
    if(o.sym!==sym||!state.orders.includes(o))continue;
    const done=()=>{state.orders=state.orders.filter(x=>x!==o);ch=true};
    if(o.type==='limit'&&o.side==='buy'&&m.ask<=o.limit){done();const f=fillBuy(sym,o.usd,o.limit,FEE.maker,'Limit buy');if(o.exits)addExits(sym,f.qty,o.usd,o.gain,o.loss);toast(`Limit buy filled: ${money(o.usd)} of ${sym}.`)}
    else if(o.type==='limit'&&o.side==='sell'&&m.bid>=o.limit){done();const r=fillSell(sym,o.qty,o.limit,FEE.maker,'Limit sell');if(r)toast(`Limit sell filled. Result: ${upDn(r.result)}.`)}
    else if(o.type==='stop'){
      if(!o.trig&&((o.side==='sell'&&m.bid<=o.stop)||(o.side==='buy'&&m.ask>=o.stop))){o.trig=true;ch=true;hit('trig');toast(`Stop hit on ${sym}. Limit order live at ${dP(o.limit)}.`)}
      if(o.trig){
        if(o.side==='sell'&&m.bid>=o.limit){done();const r=fillSell(sym,o.qty,Math.max(o.limit,walk(sym,'sell',o.qty)),FEE.taker,'Stop-limit sell');if(r)toast(`Stop-limit sold ${sym}. Result: ${upDn(r.result)}.`)}
        else if(o.side==='buy'&&m.ask<=o.limit){done();const net=o.usd*(1-FEE.taker),f=fillBuy(sym,o.usd,Math.min(o.limit,walk(sym,'buy',net)),FEE.taker,'Stop-limit buy');if(o.exits)addExits(sym,f.qty,o.usd,o.gain,o.loss);toast(`Stop-limit bought ${money(o.usd)} of ${sym}.`)}
      }
    }else if(o.type==='bracket'){
      if(m.bid>=o.tp){done();const r=fillSell(sym,o.qty,o.tp,FEE.maker,'Take profit',o);if(r)toast(`Take profit hit on ${sym}: ${upDn(r.result)}.`)}
      else if(m.bid<=o.sl){done();const r=fillSell(sym,o.qty,walk(sym,'sell',o.qty),FEE.taker,'Stop loss',o);if(r)toast(`Stop loss hit on ${sym}: ${upDn(r.result)}.`)}
    }
  }
  if(ch){state.curve.push({t:now(),v:+total().toFixed(2)});save();renderTicketSum();setTabs();renderTab();renderAcct();renderMine()}
  return ch;
}

const ckey=()=>sel+'|'+tf;
function liveCandle(sym,price,vol){
  const a=candles[sym+'|'+tf];if(!a||!a.length||!(price>0))return;
  const sec=TF[tf],b=Math.floor(Date.now()/1000/sec)*sec*1000,lc=a[a.length-1];
  if(b>lc.t){a.push({t:b,o:lc.c,h:price,l:price,c:price,v:vol||0});if(sym===sel&&off>0)off++;if(a.length>400)a.shift()}
  else{lc.h=Math.max(lc.h,price);lc.l=Math.min(lc.l,price);lc.c=price;lc.v+=vol||0}
}

const payload=r=>{let p=r?.payload??r;if(typeof p==='string'){try{p=JSON.parse(p)}catch(e){}}return p};
let simT=null,warm={};
function setFeed(f){feed=f;if(replaying())return;$('#fDot').className=f==='live'?'live':'';$('#fTxt').textContent=f==='live'?'Live prices':f==='sim'?'Simulated prices (live feed unavailable)':'Connecting…'}
function onBBA(books){
  for(const b of books||[]){
    const s=String(b.product_id||'').split('-')[0];if(!NAME[s])continue;
    const bid=+b.bids?.[0]?.price,ask=+b.asks?.[0]?.price;if(!(bid>0&&ask>0))continue;
    if(s===sel&&Date.now()-(mk[s]?.tk||0)<4500)continue; // the faster ticker feed owns the selected coin
    const first=!warm[s];warm[s]=1;
    mk[s]=Object.assign(mk[s]||{},{bid,ask,t:Date.now()});
    if(!first)match(s);
  }
  setFeed('live');renderMkt();renderAcct();
}
function dailyFrom(a){return a.map(c=>({t:+c.start*1000,o:+c.open,h:+c.high,l:+c.low,c:+c.close})).sort((x,y)=>x.t-y.t).slice(-24)}
function onTicker(sym,p){
  if(!p||sym!==sel)return;
  const bid=+p.best_bid,ask=+p.best_ask;
  const first=!warm[sym];warm[sym]=1;
  if(bid>0&&ask>0)mk[sym]=Object.assign(mk[sym]||{},{bid,ask,t:Date.now(),tk:Date.now()});
  const list=(p.trades||[]).map(t=>({id:t.trade_id,p:+t.price,s:+t.size,t:Date.parse(t.time)})).filter(t=>t.p>0).sort((a,b)=>a.t-b.t);
  const fresh_=trades.length>0;
  for(const t of list){if(seenTrades.has(t.id))continue;seenTrades.add(t.id);if(fresh_)liveCandle(sym,t.p,t.s);trades.push(t)}
  trades=trades.slice(-40);
  if(trades.length&&mk[sym])mk[sym].last=trades[trades.length-1].p;
  if(!first)match(sym);
  setFeed('live');renderLive();
}
function onBook(sym,p){
  const pb=p?.pricebook;if(!pb||sym!==sel)return;
  book={sym,bids:(pb.bids||[]).map(x=>[+x.price,+x.size]),asks:(pb.asks||[]).map(x=>[+x.price,+x.size])};
  renderBook();
}
function onCandles(key,list){
  if(!Array.isArray(list))return;
  const arr=list.map(c=>({t:+c.start*1000,o:+c.open,h:+c.high,l:+c.low,c:+c.close,v:+c.volume||0})).filter(c=>c.c>0).sort((a,b)=>a.t-b.t);
  if(!arr.length)return;
  if(key.endsWith('|1h'))daily[key.split('|')[0]]=arr.slice(-24);
  candles[key]=arr;
  if(key===ckey()){drawChart();renderStrip()}
  renderMkt();
}
const DAY=s=>'pd_day_'+s;
const seen=new Map();
let feedT=null,feedTick=0,simGuard=null;
const raw=a=>{if(typeof a==='string'){try{return JSON.parse(a)}catch(e){return null}}if(Array.isArray(a)&&a.length===1&&a[0]&&typeof a[0]==='object'&&!('price' in a[0]))return a[0];return a};
const got=id=>{let d;try{d=dash.data(id)}catch(e){return {st:'error'}}if(!d)return {st:'loading'};return {st:d.status,a:d.status==='ok'?d.data:null}};
const isNew=(id,a)=>{if(a==null||seen.get(id)===a)return false;seen.set(id,a);return true};
const curP=()=>{try{return (typeof dash.params==='function'&&dash.params())||{}}catch(e){return {}}};
function wantFocus(){
  const P=curP(),pc=sel+'-USD',ch={};
  if(P.pd_coin!==pc)ch.pd_coin=pc;if(P.pd_tf!==tf)ch.pd_tf=tf;
  if(!Object.keys(ch).length)return true;
  for(const id of ['pd_ticker','pd_book','pd_candles']){const x=got(id);if(x.a!=null)seen.set(id,x.a)}
  try{dash.setParams(ch)}catch(e){}
  return false;
}
const bad=st=>st==='error'||st==='connect'||st==='declined'||st==='missing';
function ingest(){
  if(RP&&RP.pending)checkReplay();
  if(replaying())return;
  const b=got('pd_bba');
  if(b.st==='ok'&&isNew('pd_bba',b.a)){const p=raw(b.a);if(Array.isArray(p?.pricebooks)&&p.pricebooks.length){stopSim();onBBA(p.pricebooks)}}
  else if(bad(b.st)&&feed!=='live')startSim();
  if(feed==='sim')return;
  if(wantFocus()){
    const t=got('pd_ticker');if(t.st==='ok'&&isNew('pd_ticker',t.a))onTicker(sel,raw(t.a));
    const k=got('pd_book');if(k.st==='ok'&&isNew('pd_book',k.a))onBook(sel,raw(k.a));
    const c=got('pd_candles');if(c.st==='ok'&&isNew('pd_candles',c.a))onCandles(ckey(),raw(c.a)?.candles);
  }
  for(const [s] of BASE){const d=got(DAY(s));if(d.st==='ok'&&isNew(DAY(s),d.a)){const a=raw(d.a)?.candles;if(Array.isArray(a)&&a.length){daily[s]=dailyFrom(a);if(s===sel)renderStrip()}}}
  renderMkt();
}
function focusFeeds(){
  book=null;trades=[];seenTrades=new Set();warm[sel]=0;
  if(feed==='sim'){simFocus();return}
  wantFocus();renderAll();
}
const shown=()=>!root.closest('[hidden]')&&!document.hidden;
function startFeed(){
  if(feedT)return;
  const R=(id)=>{try{dash.refresh(id)}catch(e){}};
  feedT=setInterval(()=>{
    if(!shown()||feed==='sim'||replaying())return;feedTick++;
    R('pd_ticker');
    if(feedTick%2===0)R('pd_book');
    if(feedTick%3===0)R('pd_bba');
    if(feedTick%(tf==='1m'?10:22)===0)R('pd_candles');
    if(feedTick%60===0)for(const [s] of BASE)R(DAY(s));
  },2000);
  simGuard=setTimeout(()=>{if(feed!=='live')startSim()},15000);
  ingest();
}
function stopFeed(){clearInterval(feedT);feedT=null;clearTimeout(simGuard);if(simT){clearInterval(simT);simT=null}}
function simSeries(s,t){const sec=TF[t],now=Math.floor(Date.now()/1000/sec)*sec*1000,n=300,vol=0.0035*Math.sqrt(sec/60);let p=1;const arr=[];
  for(let i=0;i<n;i++){const o=p,c=o*(1+(Math.random()-.5)*vol*2),h=Math.max(o,c)*(1+Math.random()*vol*.6),l=Math.min(o,c)*(1-Math.random()*vol*.6);arr.push({t:now-(n-1-i)*sec*1000,o,h,l,c,v:(4000+Math.random()*16000)*Math.sqrt(sec/60)});p=c}
  const px=mid(s)||SEED[s],k=px/arr[n-1].c;return arr.map(c=>({t:c.t,o:c.o*k,h:c.h*k,l:c.l*k,c:c.c*k,v:c.v/px}))}
function simBook(s){const m=mk[s],step=m.ask*0.00025;book={sym:s,asks:[...Array(12)].map((_,i)=>[m.ask+i*step,(300+Math.random()*1800)*(1+i*.3)/m.ask]),bids:[...Array(12)].map((_,i)=>[m.bid-i*step,(300+Math.random()*1800)*(1+i*.3)/m.bid])}}
function simFocus(){const k=ckey();if(!candles[k])candles[k]=simSeries(sel,tf);if(!candles[sel+'|1h'])candles[sel+'|1h']=simSeries(sel,'1h');daily[sel]=candles[sel+'|1h'].slice(-24);simBook(sel);renderAll()}
function startSim(){
  if(simT||feed==='live')return;setFeed('sim');
  for(const [s] of COINS){if(!mk[s]&&!SEED[s])continue;if(!mk[s]){const p=SEED[s];mk[s]={bid:p*0.9998,ask:p*1.0002,t:Date.now()}}if(!candles[s+'|1h'])candles[s+'|1h']=simSeries(s,'1h');daily[s]=candles[s+'|1h'].slice(-24)}
  simFocus();
  simT=setInterval(()=>{
    if(replaying())return;
    for(const [s] of COINS){if(!mk[s])continue;const p=mid(s)*(1+(Math.random()-.5)*0.0025);mk[s]={bid:p*0.9998,ask:p*1.0002,t:Date.now(),last:mk[s].last};
      if(s===sel){const tp=Math.random()<.5?mk[s].bid:mk[s].ask,sz=(50+Math.random()*800)/p;mk[s].last=tp;trades.push({id:'s'+Date.now(),p:tp,s:sz,t:Date.now()});trades=trades.slice(-40);liveCandle(s,tp,sz);simBook(s)}
      else{mk[s].last=p;liveCandle(s,p,0)}
      match(s)}
    renderLive();
  },1000);
}
function stopSim(){if(simT){clearInterval(simT);simT=null;warm={};for(const k in candles)delete candles[k];focusFeeds()}}

function ch24(s){const d=daily[s];if(!d||d.length<2)return NaN;return pct(last(s)||d[d.length-1].c,d[0].o)}
function renderMkt(){
  $('#mkt').innerHTML=COINS.map(([s,n])=>{const c=ch24(s);return `<button type="button" data-s="${s}" aria-pressed="${s===sel}">${isExtra(s)?`<i class="am-rm" data-rm="${s}" role="button" aria-label="Remove ${s}">×</i>`:''}<b>${s} <span class="mut" style="font-weight:500">${mk[s]?dP(last(s)):''}</span></b><span class="${isFinite(c)?cls(c):'mut'}">${isFinite(c)?(c>=0?'+':'')+c.toFixed(2)+'%':n}</span></button>`}).join('');
}
function renderAcct(){const t=total(),d=t-state.start,av=$('#aVal'),mt=money(t);if(av.textContent!==mt&&av.dataset.v)flash(av,t>+av.dataset.v);av.dataset.v=t;av.textContent=mt;const e=$('#aChg');e.textContent=upDn(d);e.className=cls(d)}
function renderStrip(){
  const p=last(sel),c=ch24(sel),d=daily[sel];
  $('#sName').textContent=`${NAME[sel]} · ${sel}-USD`;
  const L=$('#sLast'),pt=dP(p);if(L.textContent!==pt&&L.dataset.p&&isFinite(p))flash(L,p>+L.dataset.p);L.dataset.p=isFinite(p)?p:'';L.textContent=pt;L.className='last '+(trades.length>1?(trades[trades.length-1].p>=trades[trades.length-2].p?'up':'dn'):'')+keepFl(L);
  const e=$('#s24');e.textContent=isFinite(c)?`${c>=0?'+':''}${c.toFixed(2)}% · $10 → ${money(10*(1+c/100))}`:'—';e.className=isFinite(c)?cls(c):'';
  $('#sHi').textContent=d?dP(Math.max(...d.map(x=>x.h))):'—';$('#sLo').textContent=d?dP(Math.min(...d.map(x=>x.l))):'—';
  const m=mk[sel];$('#sSp').textContent=m?`${dP(m.ask-m.bid)} (${((m.ask-m.bid)/m.ask*100).toFixed(3)}%)`:'—';
  $('#sUp').textContent=m?new Date(m.t).toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'}):'—';
}
function renderBook(){
  const el=$('#book');if(!book||book.sym!==sel){el.innerHTML='<div class="hd"><span>Price (USD)</span><span>Size (USD)</span></div>'+'<div class="shim"></div>'.repeat(10)+'<span class="sr-only" style="position:absolute;left:-9999px">Loading order book…</span>';return}
  const A=book.asks.slice(0,8).reverse(),B=book.bids.slice(0,8);
  const mx=Math.max(...A.map(x=>x[0]*x[1]),...B.map(x=>x[0]*x[1]),1);
  const row=(c,[p,s])=>`<div class="r ${c}" data-p="${p}"><i style="width:${(p*s/mx*100).toFixed(1)}%"></i><span>${fmtP(p)}</span><span>${kfmt(p*s)}</span></div>`;
  const m=mk[sel],sp=m?m.ask-m.bid:0;
  el.innerHTML=`<div class="hd"><span>Price (USD)</span><span>Size (USD)</span></div>${A.map(x=>row('a',x)).join('')}<div class="sp"><span>${dP(last(sel))}</span><span class="mut">spread ${fmtP(sp)}</span></div>${B.map(x=>row('b',x)).join('')}`;
}
function renderTrades(){
  const el=$('#trades');if(!trades.length){el.innerHTML='<div class="shim"></div>'.repeat(6)+'<span style="position:absolute;left:-9999px">Waiting for trades…</span>';return}
  const t=trades.slice(-12).reverse();
  el.innerHTML=`<div class="r mut" style="font-size:12px"><span>Price</span><span>Size (USD)</span><span>Time</span></div>`+t.map((x,i)=>{const prev=t[i+1];const c=prev?(x.p>prev.p?'up':x.p<prev.p?'dn':''):'';return `<div class="r"><span class="${c}">${fmtP(x.p)}</span><span>${kfmt(x.p*x.s)}</span><span>${new Date(x.t).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})}</span></div>`}).join('');
}

let G=null;
function drawChart(){
  const svg=$('#chart'),W=svg.clientWidth||700,H=svg.clientHeight||420;
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const all=replaying()?RP.shown:(candles[ckey()]||[]);
  svg.classList.toggle('loading',!all.length);
  if(!all.length){svg.innerHTML=`<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="var(--mut)" font-size="13">Loading candles…</text>`;G=null;renderOHLC();return}
  vis=clamp(vis,20,Math.max(20,Math.min(400,all.length)));off=clamp(off,0,Math.max(0,all.length-15));
  const end=all.length-off,si=Math.max(0,end-vis),arr=all.slice(si,end);
  const IND=state.ind||(state.ind={vol:1});
  const AX=74,L=2,R=W-AX,T=10,PB=Math.round((H-22)*(IND.rsi?0.6:0.8)),RT=PB+12,RB=Math.round((H-22)*0.8)-2,VT=IND.rsi?RB+8:PB+6,VB=H-22,slot=(R-L)/vis;
  let lo=Math.min(...arr.map(c=>c.l)),hi=Math.max(...arr.map(c=>c.h));
  const lp=last(sel);if(off===0&&lp>0){lo=Math.min(lo,lp);hi=Math.max(hi,lp)}
  const lines=[];const pos=state.pos[sel];
  if(pos&&pos.qty>0)lines.push({v:pos.cost/pos.qty,t:'Avg buy',k:'mut'});
  const nb=state.orders.filter(o=>o.sym===sel&&o.type==='bracket').length;let bi=0;
  for(const o of state.orders.filter(o=>o.sym===sel)){
    if(o.type==='bracket'){bi++;const tg=nb>1?'T'+bi+' ':'';lines.push({v:o.tp,t:tg+'Sell at '+upDn(o.gain),k:'up',dg:'o:'+o.id+':tp'},{v:o.sl,t:tg+'Sell at '+upDn(-o.loss),k:'dn',dg:'o:'+o.id+':sl'})}
    else if(o.type==='limit')lines.push({v:o.limit,t:'Limit '+o.side,k:o.side==='buy'?'up':'dn',dg:'o:'+o.id+':limit'});
    else lines.push({v:o.stop,t:'Stop',k:'dn'},{v:o.limit,t:'Stop limit',k:'mut'});
  }
  const pl=planNow();
  if(pl)lines.push({v:pl.tp,t:'Plan: sell at '+upDn(pl.gain),k:'up',dg:'p:tp',plan:1},{v:pl.sl,t:'Plan: sell at '+upDn(-pl.loss),k:'dn',dg:'p:sl',plan:1});
  const span=hi-lo||hi*0.01;
  for(const l of lines)if(l.v>lo-span*.5&&l.v<hi+span*.5){lo=Math.min(lo,l.v);hi=Math.max(hi,l.v)}
  const pad=(hi-lo)*0.07||hi*0.005;lo-=pad;hi+=pad;
  if(lineDrag&&lineDrag.fz){lo=lineDrag.fz[0];hi=lineDrag.fz[1]}
  const y=v=>PB-(PB-T)*(v-lo)/(hi-lo);
  const x=i=>R-(arr.length-1-i+0.5)*slot;
  const vmax=Math.max(...arr.map(c=>c.v),1e-9),vy=v=>VB-(VB-VT)*v/vmax;
  G={arr,si,x,y,slot,R,L,T,PB,VB,lo,hi,W,H,RT,RB};
  let s='';
  for(let i=0;i<=5;i++){const v=lo+(hi-lo)*i/5,yy=y(v);s+=`<line x1="${L}" x2="${R}" y1="${yy}" y2="${yy}" stroke="var(--grid)" stroke-dasharray="3 5"/><text x="${R+6}" y="${yy+4}" font-size="11.5" fill="var(--mut)">${esc(fmtP(v))}</text>`}
  const k=Math.max(1,Math.ceil(95/slot)),sec=replaying()?300:TF[tf];
  arr.forEach((c,i)=>{if((si+i)%k)return;const d=new Date(c.t);const lab=sec>=86400||(d.getHours()===0&&d.getMinutes()===0)?d.toLocaleDateString([], {month:'short',day:'numeric'}):d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});s+=`<line x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${VB}" stroke="var(--grid)" stroke-dasharray="3 5"/><text x="${x(i)}" y="${H-6}" font-size="11.5" fill="var(--mut)" text-anchor="middle">${esc(lab)}</text>`});
  const bw=Math.max(1,slot*0.68);
  arr.forEach((c,i)=>{const col=c.c>=c.o?'var(--up)':'var(--dn)',xx=x(i),top=y(Math.max(c.o,c.c)),bh=Math.max(1,y(Math.min(c.o,c.c))-top);
    s+=`${IND.vol?`<rect x="${xx-bw/2}" y="${vy(c.v)}" width="${bw}" height="${VB-vy(c.v)}" fill="${col}" opacity=".2"/>`:''}<line x1="${xx}" x2="${xx}" y1="${y(c.h)}" y2="${y(c.l)}" stroke="${col}" stroke-width="1"/><rect x="${xx-bw/2}" y="${top}" width="${bw}" height="${bh}" fill="${col}"/>`});
  const used=[];
  for(const l of lines){let yy=y(l.v),edge='';if(yy<T){yy=T;edge=' ↑'}else if(yy>PB){yy=PB;edge=' ↓'}
    let ty=yy;while(used.some(u=>Math.abs(u-ty)<17))ty+=17;used.push(ty);
    const txt=(l.dg?'⇕ ':'')+l.t+' · '+fmtP(l.v)+edge,tw=txt.length*6.6+10,dg=l.dg?` data-dg="${l.dg}"`:'';
    s+=`<line x1="${L}" x2="${R}" y1="${yy}" y2="${yy}" stroke="var(--${l.k})" stroke-dasharray="${l.plan?'2 4':'5 4'}"${l.plan?' opacity=".8"':''}/><rect${dg} class="${l.dg?'hdl':''}" x="${L+4}" y="${ty-9}" width="${tw}" height="18" rx="3" fill="var(--pan)" stroke="var(--${l.k})"/><text x="${L+9}" y="${ty+4}" font-size="11.5" font-weight="700" fill="var(--${l.k})" pointer-events="none">${esc(txt)}</text>`;
    if(l.dg)s+=`<line class="hdl" data-dg="${l.dg}" x1="${L}" x2="${R}" y1="${yy}" y2="${yy}" stroke="transparent" stroke-width="16"/>`}
  s+=chartExtras(all,arr,si,x,y,{L,R,T,PB,RT,RB,AX,slot});
  if(lp>0){const yy=clamp(y(lp),T,PB),lc=all[all.length-1],col=lc&&lp>=lc.o?'var(--up)':'var(--dn)';
    s+=`<line x1="${L}" x2="${R}" y1="${yy}" y2="${yy}" stroke="${col}" stroke-dasharray="2 3"/><rect x="${R+1}" y="${yy-10}" width="${AX-2}" height="20" rx="3" fill="${col}"/><text x="${R+6}" y="${yy+4}" font-size="12" font-weight="800" fill="#04140d">${esc(fmtP(lp))}</text>`}
  if(hover&&hover.i>=0&&hover.i<arr.length){const xx=x(hover.i),hy=clamp(hover.py,T,PB),hv=lo+(PB-hy)/(PB-T)*(hi-lo);
    s+=`<line x1="${xx}" x2="${xx}" y1="${T}" y2="${VB}" stroke="var(--ink)" stroke-opacity=".4" stroke-dasharray="3 3"/><line x1="${L}" x2="${R}" y1="${hy}" y2="${hy}" stroke="var(--ink)" stroke-opacity=".4" stroke-dasharray="3 3"/><rect x="${R+1}" y="${hy-10}" width="${AX-2}" height="20" rx="3" fill="var(--ink)"/><text x="${R+6}" y="${hy+4}" font-size="12" font-weight="700" fill="var(--bg)">${esc(fmtP(hv))}</text>`}
  svg.innerHTML=s;renderOHLC();
}
function renderOHLC(){
  const el=$('#ohlc');if(!G){el.textContent='';return}
  const c=G.arr[hover&&hover.i>=0&&hover.i<G.arr.length?hover.i:G.arr.length-1];if(!c)return;
  const ch=pct(c.c,c.o),d=new Date(c.t);
  el.innerHTML=`<span>${esc(d.toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))}</span> &nbsp; O <b>${esc(fmtP(c.o))}</b>H <b>${esc(fmtP(c.h))}</b>L <b>${esc(fmtP(c.l))}</b>C <b class="${cls(ch)}">${esc(fmtP(c.c))} (${ch>=0?'+':''}${ch.toFixed(2)}%)</b>`;
}
let raf=0;const redraw=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;drawChart()})};

const HINTS={market:{buy:'Buys now from the sellers at the top of the order book.',sell:'Sells now to the buyers at the top of the order book.'},
 limit:{buy:'Waits on the book until the price drops to your limit. May never fill.',sell:'Waits on the book until the price rises to your limit. May never fill.'},
 stop:{buy:'When the price climbs to the stop, a limit buy goes live.',sell:'When the price drops to the stop, a limit sell goes live. A fast crash can skip past the limit.'}};
const setSeg=(q,v)=>root.querySelectorAll(q+' button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===v));
function renderTicket(){
  setSeg('.seg.side',side);setSeg('.seg.type',otype);
  $('#typeHint').textContent=HINTS[otype][side];
  $('#fLimit').hidden=otype==='market';$('#fStop').hidden=otype!=='stop';$('#fExits').hidden=side!=='buy';$('#exitBox').hidden=!$('#exits').checked;
  $('#limitLab').textContent=otype==='stop'?'Limit price (worst you accept)':'Limit price';
  const pb=$('#prevBtn');pb.className='go '+side;pb.textContent=`Preview ${side} ${sel}`;
  const ac=side==='buy'?['$5','$10','$25','50%','Max']:['25%','50%','All'];
  $('#amtChips').innerHTML=ac.map(v=>`<button type="button" data-amt="${v}">${v}</button>`).join('');
  const lc=otype==='stop'?(side==='sell'?[-0.5,-1,-2]:[0.5,1,2]):(side==='buy'?[-0.5,-1,-2,-5]:[0.5,1,2,5]);
  $('#limitChips').innerHTML=(otype==='limit'?`<button type="button" data-lim="best">${side==='buy'?'Best bid':'Best ask'}</button>`:'')+lc.map(v=>`<button type="button" data-lim="${v}">${otype==='stop'?Math.abs(v)+'% '+(v<0?'under':'over')+' stop':(v>0?'+':'')+v+'%'}</button>`).join('');
  $('#stopChips').innerHTML=(side==='sell'?[-2,-5,-10]:[2,5,10]).map(v=>`<button type="button" data-stp="${v}">${v>0?'+':''}${v}%</button>`).join('');
  hints();renderTicketSum();
}
function renderTicketSum(){$('#tCash').textContent=money(availCash());$('#tCoinL').textContent=`${sel} you own`;$('#tCoin').textContent=state.pos[sel]?money(posVal(sel)):'$0.00'}
function hints(){
  const p=last(sel);if(!isFinite(p)){$('#amtHint').textContent='Waiting for prices…';return}
  if(side==='buy')$('#amtHint').textContent=`${money(availCash())} available`;
  else{const q=ownQty(sel),bd=mk[sel]?.bid||0;let r='';
    if(q>0&&bd>0&&state.pos[sel]?.qty>0){const g=q*walk(sel,'sell',q),res=g*(1-FEE.taker)-state.pos[sel].cost*q/state.pos[sel].qty;r=` · <b class="${cls(res)}">${upDn(res)}</b> if you sell it all now, after fees`}
    $('#amtHint').innerHTML=`You own ${money(q*bd)} of ${esc(sel)}${r}`+(heldQty(sel)>0?'. Some of it is set to sell automatically; selling it here cancels that part.':'')}
  const Lv=num($('#limit').value),S=num($('#stop').value);
  $('#limitHint').textContent=isFinite(Lv)?`${Math.abs(pct(Lv,p)).toFixed(2)}% ${Lv<p?'below':'above'} the last price`:'';
  $('#stopHint').textContent=isFinite(S)?`${Math.abs(pct(S,p)).toFixed(2)}% ${S<p?'below':'above'} the last price`:'';
}
function build(){
  const m=mk[sel];if(!m)return {err:'Prices are still loading.'};
  const o={sym:sel,side,type:otype};const amt=num($('#amt').value);
  if(!(amt>0))return {err:'Enter a dollar amount.'};
  if(otype!=='market'){o.limit=num($('#limit').value);if(!(o.limit>0))return {err:'Enter a limit price.'}}
  if(otype==='stop'){o.stop=num($('#stop').value);if(!(o.stop>0))return {err:'Enter a stop price.'}}
  if(side==='buy'){
    if(amt<1)return {err:'The smallest order is $1.'};
    if(amt>availCash()+1e-9)return {err:`Only ${money(availCash())} is available. Cash held by open buy orders can't be used twice.`};
    o.usd=+amt.toFixed(2);
    if(otype==='stop'){if(o.stop<=m.ask)return {err:'A stop buy has to be above the current price.'};if(o.limit<o.stop)return {err:'For a stop buy, set the limit at or above the stop.'}}
    if($('#exits').checked){o.exits=true;o.gain=num($('#tp').value);o.loss=num($('#sl').value);
      if(!(o.gain>0&&o.loss>0))return {err:'Enter both exit amounts in dollars.'};if(o.loss>=o.usd)return {err:'"Sell if down" must be less than the amount you spend.'}}
  }else{
    if(!(state.pos[sel]?.qty>0))return {err:`You don't own any ${sel}.`};
    const have=ownQty(sel),free=availQty(sel);
    const ref=otype==='market'?m.bid:o.limit;let q=amt/ref;if(q>have*0.999||sellAll===sel)q=have;o.qty=q;
    if(q>free+1e-12)o.release=q-free;
    if(otype==='stop'){if(o.stop>=m.bid)return {err:'A stop sell has to be below the current price.'};if(o.limit>o.stop)return {err:'For a stop sell, set the limit at or below the stop.'}}
  }
  return {o};
}
function sellRows(o,now,rate){
  const px=now?walk(sel,'sell',o.qty):o.limit,gross=o.qty*px,fee=gross*rate,p=state.pos[sel],cost=p.cost*o.qty/p.qty,res=gross-fee-cost,rows=[];
  if(o.release){const n=state.orders.filter(x=>x.side==='sell'&&x.sym===sel).length;rows.push(['Also changes',`the automatic sells on ${n>1?'your '+sel+' trades':'this trade'} (only the part you sell)`])}
  rows.push(['You sell',`${o.qty.toPrecision(6)} ${sel}`],[now?'Est. average price':'Price',dP(px)],[`Fee (${(rate*100).toFixed(1)}%)`,money(fee)],['You receive',money(gross-fee)],['Result',upDn(res)]);
  return {rows,res};
}
// Sell screen stays live: "All" follows the price, and an open market-sell preview updates in place
let sellAll='';
function liveTicket(){
  if(side!=='sell')return;const m=mk[sel];if(!m||!(m.bid>0))return;
  const A=$('#amt');if(sellAll===sel&&document.activeElement!==A&&ownQty(sel)>0){const v=(ownQty(sel)*m.bid).toFixed(2);if(A.value!==v)A.value=v}
  const P=$('#pv');if(P.hidden||P.dataset.live!=='1'||otype!=='market')return;
  const b=build();if(b.err)return;const S=sellRows(b.o,true,FEE.taker);
  const dds=P.querySelectorAll('dl dd');if(dds.length!==S.rows.length)return;
  S.rows.forEach((r,i)=>{if(dds[i].textContent!==r[1])dds[i].textContent=r[1]});
  const rd=dds[dds.length-1],pv=+rd.dataset.v;if(isFinite(pv)&&Math.abs(S.res-pv)>=0.005)flash(rd,S.res>pv);if(!isFinite(pv)||Math.abs(S.res-pv)>=0.005)rd.dataset.v=S.res;
  rd.className='pv-res '+cls(S.res)+keepFl(rd);
}
function preview(){
  $('#err').textContent='';const b=build();if(b.err){$('#err').textContent=b.err;$('#pv').hidden=true;return}
  const o=b.o,m=mk[sel];
  const now=otype==='market'||(otype==='limit'&&((side==='buy'&&m.ask<=o.limit)||(side==='sell'&&m.bid>=o.limit)));
  const rate=now||otype==='stop'?FEE.taker:FEE.maker;const rows=[];
  if(side==='buy'){
    const fee=o.usd*rate,net=o.usd-fee,px=now?walk(sel,'buy',net):o.limit,qty=net/px;
    rows.push(['Total',money(o.usd)],[`Fee (${(rate*100).toFixed(1)}%)`,money(fee)],[now?'Est. average price':'Price',dP(px)]);
    if(now){const sl=pct(px,m.ask);rows.push(['Slippage vs best ask',sl<0.0005?'none':sl.toFixed(3)+'%'])}
    rows.push(['You receive',`${qty.toPrecision(6)} ${sel}`]);
    if(o.exits){const tp=(o.usd+o.gain)/(qty*(1-FEE.maker)),slp=(o.usd-o.loss)/(qty*(1-FEE.taker));rows.push(['Take profit',`${dP(tp)} (+${pct(tp,px).toFixed(2)}%)`],['Stop loss',`${dP(slp)} (${pct(slp,px).toFixed(2)}%)`])}
    const be=px/((1-rate)*(1-FEE.taker));rows.push(['Break-even price',`${dP(be)} (+${pct(be,px).toFixed(2)}%)`]);
  }else{
    rows.push(...sellRows(o,now,rate).rows);
  }
  const when=otype==='market'?'Fills immediately.':now?'Already reachable: fills immediately as a taker.':otype==='stop'?'Rests until the stop price, then becomes a limit order.':'Rests on the order book until the price reaches it.';
  const P=$('#pv');P.hidden=false;
  P.innerHTML=`<h3>${side==='buy'?'Buy':'Sell'} ${sel} · ${otype==='stop'?'Stop-limit':otype[0].toUpperCase()+otype.slice(1)}</h3><div class="small mut">${when}</div><dl>${rows.map(r=>`<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl><div class="two"><button type="button" class="ghost" id="editB">Edit</button><button type="button" class="go ${side}" id="placeB" style="margin-top:12px">Place order</button></div>`;
  P.dataset.live=side==='sell'&&otype==='market'?'1':'';
  if(P.dataset.live){P.querySelector('h3').insertAdjacentHTML('beforeend','<span class="pv-live"><i></i>Live</span>');const rd=P.querySelector('dl dd:last-of-type');if(rd){const res=sellRows(o,true,FEE.taker).res;rd.dataset.v=res;rd.className='pv-res '+cls(res)}}
}

const TABS=[['pos','Positions'],['ord','Open orders'],['fills','Fills'],['closed','Closed trades'],['score','Scorecard'],['mis','Missions']];
function setTabs(){
  const cnt={pos:Object.keys(state.pos).length,ord:state.orders.length,fills:state.fills.length,closed:state.closed.length,mis:MISSIONS.filter(m=>state.missions[m[0]]).length+'/'+MISSIONS.length};
  $('#tabs').innerHTML=TABS.map(([k,t])=>`<button type="button" role="tab" data-t="${k}" aria-selected="${tab===k}">${t}${cnt[k]!==undefined&&cnt[k]!==0?`<em>${cnt[k]}</em>`:''}</button>`).join('');
}
function plain(o){const p=last(o.sym);
  if(o.type==='bracket')return `Sells automatically at ${upDn(o.gain)} (price ${dP(o.tp)}) or ${upDn(-o.loss)} (near ${dP(o.sl)}).`;
  if(o.type==='limit')return `${o.side==='buy'?'Buy '+money(o.usd):'Sell '+money(o.qty*o.limit)} at ${dP(o.limit)}, ${Math.abs(pct(o.limit,p)).toFixed(2)}% ${o.limit<p?'below':'above'} now.`+(o.exits?` Then exits at +${money(o.gain)} / −${money(o.loss)}.`:'');
  if(o.trig)return `Triggered. Limit ${o.side} live at ${dP(o.limit)}.`;
  return `When the price ${o.side==='sell'?'drops':'climbs'} to ${dP(o.stop)}, ${o.side} at ${dP(o.limit)} or better.`}
const tname=o=>o.type==='bracket'?'TP / SL':o.type==='stop'?'Stop-limit '+o.side:'Limit '+o.side;
const tstr=t=>new Date(t).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
let coachA='',sample=null,asking=false;
function renderTab(){
  const el=$('#tabp');
  if(tab==='pos'){const ss=Object.keys(state.pos);
    el.innerHTML=`<div class="scroll"><table class="stack"><thead><tr><th>Asset</th><th class="num">Value</th><th class="num">Cost</th><th class="num">Up / down</th><th></th></tr></thead><tbody>`+
    ss.map(s=>{const p=state.pos[s],v=posVal(s),d=v-p.cost;return `<tr><td><b>${esc(s)}</b> <span class="mut">${esc(NAME[s]||'')}</span></td><td class="num">${money(v)}</td><td class="num">${money(p.cost)}</td><td class="num ${cls(d)}">${upDn(d)} (${(d/p.cost*100).toFixed(2)}%)</td><td class="num"><button class="x" type="button" data-close="${s}">Close</button></td></tr>`}).join('')+
    `<tr><td><b>USD</b> <span class="mut">cash</span></td><td class="num">${money(state.cash)}</td><td class="num"></td><td class="num mut">${money(availCash())} available</td><td></td></tr></tbody></table></div><p class="small mut">Close sells the whole position at market and cancels its sell orders. <button class="x" type="button" id="resetB" style="margin-left:8px">Reset account</button></p>`}
  else if(tab==='ord'){el.innerHTML=state.orders.length?`<div class="scroll"><table class="stack"><thead><tr><th>Placed</th><th>Asset</th><th>Type</th><th>Details</th><th></th></tr></thead><tbody>`+state.orders.map(o=>`<tr><td>${tstr(o.t)}</td><td><b>${o.sym}</b></td><td>${tname(o)}</td><td>${esc(plain(o))}</td><td class="num"><button class="x" data-cancel="${o.id}" type="button">Cancel</button></td></tr>`).join('')+'</tbody></table></div>':'<div class="empty">No open orders. Orders waiting on the book only fill while this page is open.</div>'}
  else if(tab==='fills'){const f=state.fills.slice().reverse();el.innerHTML=f.length?`<div class="scroll"><table class="stack"><thead><tr><th>Time</th><th>Asset</th><th>Side</th><th>Kind</th><th class="num">Price</th><th class="num">Amount</th><th class="num">Fee</th></tr></thead><tbody>`+f.map(x=>`<tr><td>${tstr(x.t)}</td><td><b>${esc(x.sym)}</b></td><td class="${x.side==='buy'?'up':'dn'}">${x.side}</td><td>${esc(x.kind)}</td><td class="num">${dP(x.price)}</td><td class="num">${money(x.usd)}</td><td class="num">${money(x.fee)}</td></tr>`).join('')+'</tbody></table></div>':'<div class="empty">No fills yet.</div>'}
  else if(tab==='closed'){const c=state.closed,w=c.filter(x=>x.result>0.004).length,net=c.reduce((a,x)=>a+x.result,0);
    el.innerHTML=`<p><b>${c.length}</b> closed · <b>${c.length?w+' winners':'—'}</b> · result <b class="${cls(net)}">${upDn(net)}</b> · fees paid <b>${money(state.fees)}</b></p>`+(c.length?`<div class="scroll"><table class="stack"><thead><tr><th>Closed</th><th>Asset</th><th>How</th><th class="num">Cost</th><th class="num">Received</th><th class="num">Result</th><th></th></tr></thead><tbody>`+c.map((x,i)=>[x,i]).reverse().map(([x,i])=>`<tr><td>${tstr(x.closed)}</td><td><b>${esc(x.sym)}</b></td><td>${esc(x.why||'Sell')}</td><td class="num">${money(x.spent)}</td><td class="num">${money(x.got)}</td><td class="num ${cls(x.result)}">${upDn(x.result)}</td><td class="num"><button class="x" type="button" data-rc="${i}">Recap</button></td></tr>`).join('')+'</tbody></table></div>':'<div class="empty">Closed trades show up here with their dollar result.</div>')}
  else if(tab==='score'){el.innerHTML=scoreHTML()}
  else if(tab==='mis'){el.innerHTML=`<ul class="mis">${MISSIONS.map(([k,t])=>`<li class="${state.missions[k]?'done':''}"><span class="tick">${state.missions[k]?'✓':''}</span>${t}</li>`).join('')}</ul>`}
  else if(tab==='coach'){el.innerHTML=sample?`<p class="mut small">Ask how anything on this screen works. The coach explains; it won't pick trades.</p><div class="chips" id="cq">${['What does the order book show?','Why did my order not fill?','Explain my last trade','What is slippage?'].map(q=>`<button type="button">${q}</button>`).join('')}</div><label class="lab" for="q" style="margin-top:10px">Question</label><textarea id="q"></textarea><button class="go buy" id="askB" type="button" style="max-width:220px">Ask</button><div class="answer" id="ans">${esc(coachA)}</div>`:'<div class="empty">The coach isn\'t available in this view.</div>'}
}
async function ask(t){
  if(!sample||asking||!t.trim())return;asking=true;coachA='Thinking…';const a0=$('#ans');if(a0)a0.textContent=coachA;
  const ctx={coin:sel,last_price:last(sel),spread:mk[sel]?mk[sel].ask-mk[sel].bid:null,account:+total().toFixed(2),start:state.start,cash_available:+availCash().toFixed(2),holdings:Object.entries(state.pos).map(([s,p])=>({coin:s,value:+posVal(s).toFixed(2),cost:+p.cost.toFixed(2)})),open_orders:state.orders.map(plain),last_fills:state.fills.slice(-4),last_closed:state.closed.slice(-3)};
  const prompt=`You are a patient trading tutor inside a paper-trading app with fake money and live prices. The learner is new. Use plain dollar language, short sentences, and explain terms. Under 130 words. Explain how markets, orders, fees, order books and risk work, and what happened in their practice account. Never tell them what to buy or sell or when; if asked, explain how someone could decide and the risks. Fee tier: 0.9% taker, 0.5% maker.\n\nPractice account: ${JSON.stringify(ctx)}\n\nQuestion: ${t.trim()}`;
  try{const r=await sample(prompt,{cache:false,onText:({text})=>{coachA=text;const e=$('#ans');if(e)e.textContent=text}});coachA=r.text}
  catch(e){coachA=e?.code==='rate_limited'?'The coach is busy. Try again in a minute.':'The coach could not answer just now.'}
  const e=$('#ans');if(e)e.textContent=coachA;asking=false;
}

/* ---------- Sell points you can drag on the chart ---------- */
function planNow(){
  if(side!=='buy'||!$('#exits').checked)return null;
  const m=mk[sel];if(!m)return null;
  const amt=num($('#amt').value),gain=num($('#tp').value),loss=num($('#sl').value);
  if(!(amt>=1&&gain>0&&loss>0&&loss<amt))return null;
  let px,rate;
  if(otype==='market'){px=m.ask;rate=FEE.taker}else{px=num($('#limit').value);if(!(px>0))return null;rate=otype==='limit'&&px<m.ask?FEE.maker:FEE.taker}
  const qty=amt*(1-rate)/px;
  return {amt,qty,px,gain,loss,tp:(amt+gain)/(qty*(1-FEE.maker)),sl:(amt-loss)/(qty*(1-FEE.taker))};
}
function dragTo(dg,v){
  if(!(v>0))return;
  if(dg[0]==='p'){const pl=planNow();if(!pl)return;
    if(dg==='p:tp'){v=Math.max(v,pl.px*1.001);$('#tp').value=Math.max(0.01,v*pl.qty*(1-FEE.maker)-pl.amt).toFixed(2)}
    else{v=Math.min(v,pl.px*0.999);$('#sl').value=clamp(pl.amt-v*pl.qty*(1-FEE.taker),0.01,pl.amt-0.01).toFixed(2)}
    $('#pv').hidden=true;return}
  const [,id,f]=dg.split(':'),o=state.orders.find(x=>x.id===+id),m=o&&mk[o.sym];if(!o||!m)return;
  if(f==='tp'){o.tp=Math.max(v,m.bid*1.0005,o.sl*1.002);o.gain=+(o.tp*o.qty*(1-FEE.maker)-o.spent).toFixed(2)}
  else if(f==='sl'){o.sl=Math.max(1e-12,Math.min(v,m.bid*0.9995,o.tp*0.998));o.loss=+(o.spent-o.sl*o.qty*(1-FEE.taker)).toFixed(2)}
  else if(f==='limit'){o.limit=o.side==='buy'?Math.min(v,m.ask*0.9995):Math.max(v,m.bid*1.0005)}
  renderMine();
}
function dragDone(dg){
  if(dg[0]==='p'){hints();return}
  const [,id,f]=dg.split(':'),o=state.orders.find(x=>x.id===+id);if(!o)return;
  save();if(tab==='ord')renderTab();
  toast(f==='limit'?`Limit moved to ${dP(o.limit)}.`:f==='tp'?`Target moved: now sells at ${upDn(o.gain)}.`:`Stop moved: now sells at ${upDn(-o.loss)}.`);
}

/* ---------- Trade recap ---------- */
const HOW={'Take profit':'Hit your target','Stop loss':'Hit your stop','Sold by you':'You sold this trade','Sold all at market':'You sold everything at market','Closed at market':'You sold everything at market','Market sell':'You sold at market','Limit sell':'Your limit sell filled','Stop-limit sell':'Your stop-limit sold it'};
const dur=ms=>{const s=Math.max(0,Math.round(ms/1000));if(s<60)return s+' sec';const mn=Math.round(s/60);if(mn<60)return mn+' min';const h=Math.floor(mn/60);if(h<48)return h+' h'+(mn%60?' '+(mn%60)+' min':'');return Math.round(h/24)+' days'};
function showRecapQ(){if(!rcQ.length||!$('#rcModal').hidden)return;const r=rcQ.shift();showRecap(r,rcQ.length)}
function showRecap(r,more){
  const row=(a,b,c='')=>`<dt>${a}</dt><dd class="${c}">${b}</dd>`;
  const fees=r.fees??r.fee,mv=r.inPx&&r.outPx?pct(r.outPx,r.inPx):NaN;
  let rows=row('You put in',money(r.spent))+row('You got back',money(r.got))+row('Fees (buy + sell)',money(fees))+row('Held for',dur(r.closed-r.opened));
  if(isFinite(mv))rows+=row('Coin price moved',`${mv>=0?'+':''}${mv.toFixed(2)}%`,cls(mv));
  if(r.best!=null)rows+=row('Best it got',upDn(r.best),cls(r.best));
  if(r.worst!=null)rows+=row('Worst it got',upDn(r.worst),cls(r.worst));
  if(r.plan)rows+=row('Your plan',`sell at ${upDn(r.plan.gain)} or ${upDn(-r.plan.loss)}`);
  const notes=[];
  if(fees>0.004&&Math.abs(r.result)<fees*1.5)notes.push(`Fees were ${money(fees)}, about ${(fees/r.spent*100).toFixed(1)}% of what you put in.`);
  if(r.best!=null&&r.best>0.01&&r.result<r.best-0.01)notes.push(`It was ${upDn(r.best)} at its best before it closed.`);
  if(r.worst!=null&&r.worst<-0.01&&r.result>0.004)notes.push(`It dipped to ${upDn(r.worst)} before it closed up.`);
  $('#rcBox').innerHTML=`<div class="rch"><span class="mut small">${r.replay?'Replay · ':''}Trade closed · ${esc(r.sym)}</span><button class="x" type="button" data-rcx aria-label="Close">×</button></div><h3 id="rcT" class="rcbig ${cls(r.result)}">${upDn(r.result)}</h3><div class="rchow">${esc(HOW[r.why]||r.why||'Sold')}</div><dl class="rcdl">${rows}</dl>${notes.length?`<ul class="rcn">${notes.map(n=>`<li>${esc(n)}</li>`).join('')}</ul>`:''}<div class="two" style="margin-top:14px"><button class="ghost" type="button" data-rcs>Scorecard</button><button class="go buy" type="button" data-rcx style="margin:0">${more?'Next ('+more+')':'Got it'}</button></div>`;
  $('#rcModal').hidden=false;
}
$('#rcModal').addEventListener('click',e=>{
  if(e.target.closest('[data-rcs]')){$('#rcModal').hidden=true;rcQ=[];tab='score';setTabs();renderTab();$('#sTabs').scrollIntoView({block:'start',behavior:'smooth'});return}
  if(e.target.closest('[data-rcx]')||e.target.id==='rcModal'){$('#rcModal').hidden=true;showRecapQ()}
});
$('#rcModal').addEventListener('keydown',e=>{if(e.key==='Escape'){$('#rcModal').hidden=true;showRecapQ()}});

/* ---------- Scorecard ---------- */
const sum=a=>a.reduce((x,y)=>x+y,0);
const avg=a=>a.length?sum(a)/a.length:NaN;
function curveSVG(){
  const c=(state.curve||[]).filter(x=>isFinite(x.v));if(c.length<2)return '';
  const W=600,H=90,vs=c.map(x=>x.v),lo=Math.min(...vs,state.start),hi=Math.max(...vs,state.start),sp=hi-lo||1;
  const X=i=>(i/(c.length-1)*W).toFixed(1),Y=v=>(H-4-(v-lo)/sp*(H-8)).toFixed(1);
  const col=vs[vs.length-1]>=state.start?'var(--up)':'var(--dn)';
  return `<div class="curve"><div class="small mut">Account value after each trade · one candle per trade</div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Account value from ${money(vs[0])} to ${money(vs[vs.length-1])}"><line x1="0" x2="${W}" y1="${Y(state.start)}" y2="${Y(state.start)}" stroke="var(--dim)" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>${c.slice(1).map((x,i)=>{const o=c[i].v,cl=x.v,sl=W/(c.length-1),bw=Math.max(2,Math.min(40,sl*0.6)),cx=(i+0.5)*sl,k=cl>=o?'var(--up)':'var(--dn)',t=Y(Math.max(o,cl));return `<rect x="${(cx-bw/2).toFixed(1)}" y="${t}" width="${bw.toFixed(1)}" height="${Math.max(2,Y(Math.min(o,cl))-t).toFixed(1)}" fill="${k}" rx="1.5"/>`}).join('')}</svg></div>`;
}
function scoreHTML(){
  const c=state.closed,n=c.length;
  const head=replaying()?'<p class="small mut">This is your replay account. Your main scorecard comes back when the replay ends.</p>':'';
  const reps=(replaying()?RP.main.replays:state.replays)||[];
  const repHTML=reps.length?`<h4 class="sch">Replays</h4><p class="small">${reps.length} replay${reps.length>1?'s':''} · total <b class="${cls(sum(reps.map(r=>r.result)))}">${upDn(sum(reps.map(r=>r.result)))}</b></p><div class="scroll"><table class="stack"><thead><tr><th>Day replayed</th><th>Coin</th><th class="num">Trades</th><th class="num">Result</th></tr></thead><tbody>${reps.slice().reverse().slice(0,8).map(r=>`<tr><td>${new Date(r.day).toLocaleDateString([], {weekday:'short',month:'short',day:'numeric'})}</td><td><b>${esc(r.sym)}</b></td><td class="num">${r.trades}${r.trades?` (${r.wins} up)`:''}</td><td class="num ${cls(r.result)}">${upDn(r.result)}</td></tr>`).join('')}</tbody></table></div>`:'';
  if(!n)return head+'<div class="empty">Your scorecard fills in after your first closed trade.</div>'+repHTML;
  const W=c.filter(x=>x.result>0.004),Lo=c.filter(x=>x.result<-0.004);
  const net=sum(c.map(x=>x.result)),fees=sum(c.map(x=>x.fees??x.fee??0));
  const best=c.reduce((a,x)=>x.result>a.result?x:a),worst=c.reduce((a,x)=>x.result<a.result?x:a);
  const tgt=c.filter(x=>x.why==='Take profit').length,stp=c.filter(x=>x.why==='Stop loss').length;
  const tile=(a,b,s,k='')=>`<div class="tile"><span>${a}</span><b class="${k}">${b}</b>${s?`<small>${s}</small>`:''}</div>`;
  let h=head+'<div class="tiles">'+
    tile('Total result',upDn(net),`${n} closed trade${n>1?'s':''}`,cls(net))+
    tile('Win rate',Math.round(W.length/n*100)+'%',`${W.length} up · ${Lo.length} down`)+
    tile('Average win',W.length?'+'+money(avg(W.map(x=>x.result))):'—',W.length?'per winning trade':'no wins yet',W.length?'up':'')+
    tile('Average loss',Lo.length?'−'+money(Math.abs(avg(Lo.map(x=>x.result)))):'—',Lo.length?'per losing trade':'no losses yet',Lo.length?'dn':'')+
    tile('Best trade',upDn(best.result),esc(best.sym)+' · '+tstr(best.closed),cls(best.result))+
    tile('Worst trade',upDn(worst.result),esc(worst.sym)+' · '+tstr(worst.closed),cls(worst.result))+
    tile('Fees paid',money(fees),'on closed trades')+
    tile('Average hold',dur(avg(c.map(x=>x.closed-x.opened))),'from buy to sell')+
    '</div>';
  h+=`<p class="small">How trades ended: <b>${tgt}</b> hit target · <b>${stp}</b> hit stop · <b>${n-tgt-stp}</b> sold by you</p>`;
  if(n>=6){const l5=c.slice(-5).map(x=>x.result),pre=c.slice(0,-5).map(x=>x.result);h+=`<p class="small">Last 5 trades: <b class="${cls(sum(l5))}">${upDn(sum(l5))}</b> · average per trade <b>${upDn(avg(l5))}</b>, compared with <b>${upDn(avg(pre))}</b> before that.</p>`}
  return h+curveSVG()+repHTML;
}

/* ---------- Replay a past day ---------- */
const RSP={slow:4000,normal:1000,fast:250};
let rpSpeed='normal';
function setSpd(){for(const g of ['#rpSpd0','#rpSpd'])root.querySelectorAll(g+' button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sp===rpSpeed)));
  $('#rpSpdHint').textContent={slow:'A whole day in about 20 minutes.',normal:'A whole day in about 5 minutes.',fast:'A whole day in a little over a minute.'}[rpSpeed]}
function openReplay(){
  if(replaying()||(RP&&RP.pending))return;
  $('#rpIntro').textContent=`Real ${NAME[sel]} (${sel}) prices from a past day, sped up. You trade with a separate practice account, so your main practice account isn't touched.`;
  const o=[];for(let d=1;d<=7;d++){const t=new Date();t.setHours(0,0,0,0);t.setDate(t.getDate()-d);o.push(`<option value="${d}">${d===1?'Yesterday':d+' days ago'} · ${t.toLocaleDateString([], {weekday:'short',month:'short',day:'numeric'})}</option>`)}
  $('#rpDay').innerHTML=o.join('');$('#rpErr').textContent='';$('#rpGo').disabled=false;$('#rpGo').textContent='Start replay';
  setSpd();$('#rpModal').hidden=false;$('#rpGo').focus();
}
function startReplay(){
  if(feed==='sim'){$('#rpErr').textContent='Replay needs live Coinbase prices, which aren’t available right now.';return}
  const d=+$('#rpDay').value,t=new Date();t.setHours(0,0,0,0);t.setDate(t.getDate()-d);
  const iso=x=>new Date(x).toISOString().replace(/\.\d{3}Z$/,'Z');
  RP={pending:true,on:false,sym:sel,t0:+t,s:iso(+t),e:iso(+t+864e5),cash:+$('#rpCash').value,asked:Date.now()};
  $('#rpGo').disabled=true;$('#rpGo').textContent='Loading prices…';$('#rpErr').textContent='';
  try{dash.setParams({pd_coin:sel+'-USD',rp_start:RP.s,rp_end:RP.e})}catch(e){}
  RP.wait=setInterval(checkReplay,600);checkReplay();
}
function failReplay(msg){if(RP&&RP.wait)clearInterval(RP.wait);RP=null;$('#rpErr').textContent=msg;$('#rpGo').disabled=false;$('#rpGo').textContent='Start replay'}
function checkReplay(){
  if(!RP||!RP.pending)return;
  const x=got('pd_replay');
  if(bad(x.st)){failReplay(x.st==='connect'||x.st==='declined'?'Replay needs your Coinbase connection.':'That day’s prices didn’t load from Coinbase. Try another day.');return}
  if(x.st==='ok'){const a=raw(x.a)?.candles;
    if(Array.isArray(a)){const arr=a.map(c=>({t:+c.start*1000,o:+c.open,h:+c.high,l:+c.low,c:+c.close,v:+c.volume||0})).filter(c=>c.c>0&&c.t>=RP.t0-1&&c.t<RP.t0+864e5).sort((p,q)=>p.t-q.t);
      if(arr.length>=24){beginReplay(arr);return}}}
  if(Date.now()-RP.asked>25000)failReplay('That day’s prices didn’t load from Coinbase. Try another day.');
}
function beginReplay(arr){
  clearInterval(RP.wait);RP.wait=null;
  save(); // the main account is saved before switching over
  Object.assign(RP,{pending:false,on:true,bars:arr,i:0,sub:0,shown:[],paused:false,t:arr[0].t,main:state,mk0:mk[sel]?{...mk[sel]}:null,daily0:daily[sel]});
  state=fresh(RP.cash,{missions:RP.main.missions,lessons:RP.main.lessons,quiz:RP.main.quiz});
  book=null;trades=[];off=0;hover=null;vis=90;rcQ=[];
  root.classList.add('rp-on');$('#rpModal').hidden=true;$('#rpBar').hidden=false;$('#pv').hidden=true;
  $('#fDot').className='rp';$('#fTxt').textContent='Replay · '+new Date(RP.t0).toLocaleDateString([], {month:'short',day:'numeric'});
  setSpd();rpTimer();rpStep();renderAll();
  toast(`Replay started with ${money(RP.cash)} of practice money. Trade it like it's live.`);
}
function rpTimer(){clearInterval(RP.timer);RP.timer=setInterval(rpStep,RSP[rpSpeed]/4)}
function rpStep(){
  if(!replaying()||RP.paused||!shown()||!$('#rcModal').hidden)return;
  const b=RP.bars[RP.i];if(!b){endReplay(true);return}
  const path=b.c>=b.o?[b.o,b.l,b.h,b.c]:[b.o,b.h,b.l,b.c],px=path[RP.sub];
  RP.t=b.t+RP.sub*75000;
  if(RP.sub===0)RP.shown.push({t:b.t,o:b.o,h:b.o,l:b.o,c:b.o,v:0});
  const cur=RP.shown[RP.shown.length-1];cur.h=Math.max(cur.h,px);cur.l=Math.min(cur.l,px);cur.c=px;cur.v+=b.v/4;
  if(RP.shown.length>400)RP.shown.shift();
  mk[sel]={bid:px*(1-0.0002),ask:px*(1+0.0002),t:RP.t,last:px};
  simBook(sel);
  trades.push({id:'r'+RP.i+'-'+RP.sub,p:px,s:(b.v/4||1)*(0.02+Math.random()*0.08),t:RP.t});trades=trades.slice(-40);
  daily[sel]=RP.shown.slice(-288);
  match(sel);
  RP.sub++;if(RP.sub>=4){RP.sub=0;RP.i++}
  renderLive();renderRpBar();
}
function renderRpBar(){if(!replaying())return;const n=RP.bars.length,done=RP.i+RP.sub/4;
  $('#rpProg').style.width=Math.min(100,done/n*100).toFixed(1)+'%';
  $('#rpWhen').textContent=new Date(RP.t).toLocaleString([], {weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' · '+NAME[RP.sym];
  $('#rpPlay').textContent=RP.paused?'Play':'Pause'}
function endReplay(finished,quiet){
  if(!replaying())return;clearInterval(RP.timer);
  const val=total(),rs=state,rec={day:RP.t0,sym:RP.sym,start:RP.cash,end:+val.toFixed(2),result:+(val-RP.cash).toFixed(2),trades:rs.closed.length,wins:rs.closed.filter(x=>x.result>0.004).length,open:Object.keys(rs.pos).length,finished:!!finished,at:Date.now()};
  const main=RP.main;main.missions=Object.assign({},main.missions,rs.missions);
  if(rs.fills.length)main.replays=(main.replays||[]).concat([rec]).slice(-20);
  state=main;
  if(RP.mk0)mk[RP.sym]=RP.mk0;else delete mk[RP.sym];
  if(RP.daily0)daily[RP.sym]=RP.daily0;else delete daily[RP.sym];
  book=null;trades=[];rcQ=[];$('#rcModal').hidden=true;
  RP.on=false;RP=null;
  root.classList.remove('rp-on');$('#rpBar').hidden=true;
  save();
  if(quiet)return;
  setFeed(feed);off=0;vis=90;focusFeeds();renderAll();
  showReplayDone(rec,rs);
}
function showReplayDone(rec,rs){
  const row=(a,b,c='')=>`<dt>${a}</dt><dd class="${c}">${b}</dd>`;
  $('#rcBox').innerHTML=`<div class="rch"><span class="mut small">Replay ${rec.finished?'finished':'ended'} · ${esc(rec.sym)} · ${new Date(rec.day).toLocaleDateString([], {weekday:'short',month:'short',day:'numeric'})}</span><button class="x" type="button" data-rcx aria-label="Close">×</button></div><h3 id="rcT" class="rcbig ${cls(rec.result)}">${upDn(rec.result)}</h3><div class="rchow">${money(rec.start)} → ${money(rec.end)}</div><dl class="rcdl">${row('Trades closed',rec.trades+(rec.trades?` (${rec.wins} up)`:''))}${row('Fees paid',money(rs.fees))}${rec.open?row('Still open at the end',rec.open+' (valued at the last price)'):''}${row('Now back on','your main practice account')}</dl><div class="two" style="margin-top:14px"><button class="ghost" type="button" data-rcs>Scorecard</button><button class="go buy" type="button" data-rcx style="margin:0">Done</button></div>`;
  $('#rcModal').hidden=false;
}
$('#rpB').addEventListener('click',openReplay);
$('#rpNo').addEventListener('click',()=>{if(RP&&RP.pending){clearInterval(RP.wait);RP=null}$('#rpModal').hidden=true});
$('#rpGo').addEventListener('click',startReplay);
$('#rpModal').addEventListener('keydown',e=>{if(e.key==='Escape')$('#rpNo').click()});
$('#rpModal').addEventListener('click',e=>{const b=e.target.closest('[data-sp]');if(b){rpSpeed=b.dataset.sp;setSpd()}});
$('#rpBar').addEventListener('click',e=>{const b=e.target.closest('[data-sp]');if(b&&replaying()){rpSpeed=b.dataset.sp;setSpd();rpTimer();return}
  if(e.target.id==='rpPlay'&&replaying()){RP.paused=!RP.paused;renderRpBar()}
  if(e.target.id==='rpExit')endReplay(false)});

/* ---------- Copy a real trade ---------- */
function planRows(){const x=got('order_plan');return {st:x.st,rows:Array.isArray(x.a)?x.a:(x.a&&Array.isArray(x.a.rows)?x.a.rows:[])}}
function openCopy(){if(replaying()){toast('End the replay first.');return}renderCopy();$('#cpModal').hidden=false;$('#cpNo').focus()}
function renderCopy(){
  const {st,rows}=planRows(),el=$('#cpList');
  if(st==='loading'||!st){el.innerHTML='<div class="empty">Loading your real trades…</div>';return}
  if(st!=='ok'){el.innerHTML='<div class="empty">Your real trades aren’t available here yet. Connect Coinbase first.</div>';return}
  if(!rows.length){el.innerHTML='<div class="empty">No open real trades with automatic sells right now.</div>';return}
  el.innerHTML=rows.map((r,i)=>{const ok=!!NAME[r.asset],g=r.tp_result,l=r.sl_result!=null?-r.sl_result:null;
    return `<div class="cp"><div><b>${esc(r.asset)}</b> <span class="mut">${r.kind==='Entry'?'dip buy':'trade'}</span><div class="small mut">${r.paid!=null?money(+r.paid):'—'} · sells at ${g!=null?upDn(+g):'—'} or ${l!=null?upDn(-l):'—'}</div></div>${ok?`<button class="x" type="button" data-cp="${i}">Copy</button>`:'<span class="small mut">Not in practice yet</span>'}</div>`}).join('');
}
function doCopy(i){
  const r=planRows().rows[i];if(!r||!NAME[r.asset])return;
  let amt=+r.paid||10,g=r.tp_result!=null?+r.tp_result:null,l=r.sl_result!=null?-r.sl_result:null,scaled=false;
  const av=availCash();
  if(amt>av){if(av<1){toast('Not enough practice cash. Sell something or reset the practice account.');return}const k=av/amt;amt=Math.floor(av*100)/100;if(g!=null)g*=k;if(l!=null)l*=k;scaled=true}
  if(r.asset!==sel){sel=r.asset;off=0;hover=null;focusFeeds()}
  side='buy';otype=r.kind==='Entry'&&r.entry_price?'limit':'market';$('#stop').value='';$('#limit').value=otype==='limit'?fmtP(+r.entry_price).replace(/,/g,''):'';
  $('#amt').value=amt.toFixed(2);
  const ex=g!=null&&l!=null&&g>0&&l>0&&l<amt;$('#exits').checked=ex;if(ex){$('#tp').value=g.toFixed(2);$('#sl').value=l.toFixed(2)}
  $('#cpModal').hidden=true;renderAll();
  toast(`Copied: ${money(amt)} of ${r.asset}${ex?`, sell at ${upDn(g)} or ${upDn(-l)}`:''}${scaled?' (scaled to your practice cash)':''}. Check it, then press Place order.`);
  $('#sTicket').scrollIntoView({block:'start',behavior:'smooth'});
  if(mk[sel])preview();
}
$('#cpList').addEventListener('click',e=>{const b=e.target.closest('[data-cp]');if(b)doCopy(+b.dataset.cp)});
$('#cpNo').addEventListener('click',()=>$('#cpModal').hidden=true);
$('#cpModal').addEventListener('keydown',e=>{if(e.key==='Escape')$('#cpModal').hidden=true});
$('#cpB').addEventListener('click',openCopy);

let tT;function toast(t){const e=$('#toast');e.textContent=t;e.hidden=false;clearTimeout(tT);tT=setTimeout(()=>e.hidden=true,4500)}
let mineSig='';
function renderMine(){
  const el=$('#mine'),ps=Object.keys(state.pos),buys=state.orders.filter(o=>o.side==='buy');
  const open=ps.reduce((a,s)=>a+posVal(s)-state.pos[s].cost,0),t=total();
  const sig=JSON.stringify([ps,state.orders.map(o=>o.id+':'+(o.trig?1:0)+':'+(o.gain??'')+':'+(o.loss??''))]);
  if(sig!==mineSig){mineSig=sig;
    el.innerHTML=`<div class="card total"><div class="nm">All open trades</div><div class="big" data-v="open"></div><div class="sub" data-v="acct"></div></div>`+
    ps.map(s=>{const sells=state.orders.filter(o=>o.sym===s&&o.side==='sell');return `<div class="card"><div class="nm"><span>${esc(NAME[s]||s)} <span class="mut">${esc(s)}</span></span><button class="x" type="button" data-close="${s}">Sell all</button></div><div class="big" data-pl="${s}"></div><div class="sub" data-w="${s}"></div>`+
      (sells.length?sells.map((o,k)=>(o.type==='bracket'?`<div class="o lot"><span><b style="color:var(--ink)">Trade ${k+1}</b> · paid ${money(o.spent)} · <b data-lotpl="${o.id}"></b><br><span data-plain="${o.id}"></span></span><span class="lotb"><button class="x sellone" type="button" data-sellord="${o.id}">Sell this trade</button><button class="x" type="button" data-cancel="${o.id}" title="Cancel the automatic sells and keep the coins">Cancel exits</button></span></div><div class="rng" data-rng="${o.id}" title="Where the price is between your stop loss and take profit"><div class="bar2"><i></i></div><div class="lb"><span>Stop <b class="dn">${money(-o.loss,true)}</b></span><span data-now></span><span>Target <b class="up">${money(o.gain,true)}</b></span></div></div>`:`<div class="o"><span>${tname(o)}: <b style="color:var(--ink)" data-plain="${o.id}"></b></span><button class="x" type="button" data-cancel="${o.id}">Cancel</button></div>`)).join(''):`<div class="o"><span>No automatic exit. It only sells when you sell it.</span></div>`)+`</div>`}).join('')+
    buys.map(o=>`<div class="card"><div class="nm"><span>Waiting to buy ${esc(o.sym)}</span><button class="x" type="button" data-cancel="${o.id}">Cancel</button></div><div class="big mut">${money(o.usd)}</div><div class="sub" data-plain="${o.id}"></div></div>`).join('')+
    (ps.length||buys.length?'':`<div class="card"><div class="nm">No trades yet</div><div class="sub" style="margin-top:6px">Place a buy in the order box. It shows up here with how much you're up or down, live.</div></div>`);
  }
  const ov=el.querySelector('[data-v=open]');if(ov){ov.textContent=ps.length?upDn(open):'No open trades';ov.className='big '+(ps.length?cls(open):'mut')}
  const av=el.querySelector('[data-v=acct]');if(av)av.textContent=`Account ${money(t)} · ${upDn(t-state.start)} since you started with ${money(state.start)}`;
  for(const s of ps){const p=state.pos[s],v=posVal(s),d=v-p.cost;const a=el.querySelector(`[data-pl="${s}"]`);if(a){const pd=a.dataset.d;if(pd!==undefined&&pd!==''&&Math.abs(d-+pd)>=0.01)flash(a,d>+pd);if(pd===undefined||pd===''||Math.abs(d-+pd)>=0.01)a.dataset.d=d;a.textContent=`${upDn(d)} (${d>=0?'+':''}${(d/p.cost*100).toFixed(2)}%)`;a.className='big '+cls(d)+keepFl(a);const cd=a.closest('.card');if(cd)cd.dataset.dir=cls(d)}
    const w=el.querySelector(`[data-w="${s}"]`);if(w)w.textContent=`Worth ${money(v)} now · you paid ${money(p.cost)}`}
  for(const o of state.orders){const e=el.querySelector(`[data-plain="${o.id}"]`);if(e)e.textContent=plain(o)
    const r=o.type==='bracket'&&el.querySelector(`[data-rng="${o.id}"]`);if(r&&mk[o.sym]&&o.tp>o.sl){const f=clamp((mk[o.sym].bid-o.sl)/(o.tp-o.sl),0,1);r.querySelector('i').style.left=(f*100).toFixed(1)+'%';
      const n=r.querySelector('[data-now]');if(n){const d=o.qty*mk[o.sym].bid-o.spent;n.textContent='Now '+upDn(d);n.className=cls(d)}}
    const lp=o.type==='bracket'&&mk[o.sym]&&el.querySelector(`[data-lotpl="${o.id}"]`);if(lp){const d=o.qty*mk[o.sym].bid-o.spent;lp.textContent=upDn(d);lp.className=cls(d)}}
}
function sellLot(id){
  const o=state.orders.find(x=>x.id===id);if(!o||!mk[o.sym])return;
  state.orders=state.orders.filter(x=>x!==o);
  const q=Math.min(o.qty,state.pos[o.sym]?.qty||0);if(!(q>0)){save();renderAll();return}
  const r=fillSell(o.sym,q,walk(o.sym,'sell',q),FEE.taker,'Sold by you',o);
  state.curve.push({t:now(),v:+total().toFixed(2)});save();renderAll();if(r)toast(`Sold that ${o.sym} trade: ${upDn(r.result)}.`);
}
function closePos(s){state.orders=state.orders.filter(o=>!(o.sym===s&&o.side==='sell'));
  const q=state.pos[s]?.qty;if(q&&mk[s]){const r=fillSell(s,q,walk(s,'sell',q),FEE.taker,'Sold all at market');state.curve.push({t:now(),v:+total().toFixed(2)});save();renderAll();if(r)toast(`Sold all ${s}: ${upDn(r.result)}.`)}}
function renderTFs(){$('#tfs').innerHTML=Object.keys(TF).map(k=>`<button type="button" data-tf="${k}" aria-pressed="${k===tf}">${k}</button>`).join('')}
let lastTabPaint=0;
function renderLive(){renderMine();renderStrip();renderBook();renderTrades();redraw();renderAcct();renderMkt();renderTicketSum();hints();liveTicket();
  if(tab==='pos'&&Date.now()-lastTabPaint>1500&&!document.activeElement?.closest?.('#tabp')){lastTabPaint=Date.now();renderTab()}}
function renderAll(){renderMine();renderTFs();renderMkt();renderAcct();renderStrip();renderBook();renderTrades();drawChart();renderTicket();setTabs();renderTab();renderTools()}

$('#mkt').addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(!b||b.dataset.s===sel)return;if(replaying()){toast('End the replay to switch coins.');return}sel=b.dataset.s;off=0;hover=null;$('#pv').hidden=true;$('#limit').value='';$('#stop').value='';focusFeeds();renderAll()});
$('#tfs').addEventListener('click',e=>{const b=e.target.closest('[data-tf]');if(!b||b.dataset.tf===tf||replaying())return;tf=b.dataset.tf;off=0;hover=null;state._tf=state._tf||{};state._tf[tf]=1;if(state._tf['1m']&&state._tf['1d'])hit('tf');focusFeeds();renderTFs();drawChart();tdEv({kind:'tf',tf})});
$('#zIn').addEventListener('click',()=>{vis=Math.round(vis*0.75);drawChart()});
$('#zOut').addEventListener('click',()=>{vis=Math.round(vis*1.33);drawChart()});
$('#zNow').addEventListener('click',()=>{off=0;drawChart()});
const svg=$('#chart');
svg.addEventListener('wheel',e=>{e.preventDefault();vis=Math.round(vis*(e.deltaY>0?1.12:0.89));redraw()},{passive:false});
svg.addEventListener('pointerdown',e=>{if(!G)return;if(ctool&&ctDown(e))return;const h=e.target.closest&&e.target.closest('[data-dg]');if(h){lineDrag={dg:h.dataset.dg,fz:[G.lo,G.hi]};hover=null;svg.setPointerCapture(e.pointerId);svg.classList.add('ldrag');e.preventDefault();return}drag={x:e.clientX,off};svg.setPointerCapture(e.pointerId);svg.classList.add('drag')});
svg.addEventListener('pointermove',e=>{if(!G)return;const r=svg.getBoundingClientRect(),sx=G.W/r.width,px=(e.clientX-r.left)*sx,py=(e.clientY-r.top)*(G.H/r.height);
  if(lineDrag){const yy=clamp(py,G.T,G.PB);dragTo(lineDrag.dg,G.lo+(G.PB-yy)/(G.PB-G.T)*(G.hi-G.lo));redraw();return}
  if(drag){off=Math.max(0,drag.off+Math.round((e.clientX-drag.x)*sx/G.slot));hover=null}
  else hover={i:G.arr.length-1-Math.floor((G.R-px)/G.slot),py};
  redraw()});
const endDrag=()=>{if(lineDrag){const d=lineDrag.dg;lineDrag=null;svg.classList.remove('ldrag');dragDone(d);redraw()}drag=null;svg.classList.remove('drag')};
svg.addEventListener('pointerup',endDrag);svg.addEventListener('pointercancel',endDrag);
svg.addEventListener('pointerleave',()=>{if(!drag&&!lineDrag){hover=null;redraw()}});
$('#book').addEventListener('click',e=>{const r=e.target.closest('[data-p]');if(!r)return;if(otype==='market'){otype='limit';renderTicket()}
  $('#limit').value=fmtP(+r.dataset.p).replace(/,/g,'');$('#pv').hidden=true;hints();hit('book');$('#limit').focus()});
$('.seg.side').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;side=b.dataset.v;sellAll='';$('#pv').hidden=true;$('#err').textContent='';$('#limit').value='';$('#stop').value='';renderTicket()});
$('.seg.type').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;otype=b.dataset.v;$('#pv').hidden=true;$('#err').textContent='';$('#limit').value='';$('#stop').value='';renderTicket()});
$('#exits').addEventListener('change',()=>{renderTicket();redraw()});
$('#ticket').addEventListener('input',e=>{if(e.target.id==='amt')sellAll='';$('#pv').hidden=true;hints();redraw()});
$('#ticket').addEventListener('submit',e=>{e.preventDefault();preview()});
$('#ticket').addEventListener('click',e=>{
  const t=e.target,p=last(sel),m=mk[sel];
  if(t.dataset.amt){const v=t.dataset.amt;let a;
    if(side==='buy')a=v==='Max'?Math.floor(availCash()*100)/100:v==='50%'?Math.floor(availCash()*50)/100:+v.slice(1);
    else{const w=ownQty(sel)*(m?.bid||0);a=v==='All'?w:w*parseFloat(v)/100}
    sellAll=side==='sell'&&v==='All'?sel:'';
    $('#amt').value=(+a).toFixed(2);$('#pv').hidden=true;hints()}
  if(t.dataset.lim&&m){let v;if(t.dataset.lim==='best')v=side==='buy'?m.bid:m.ask;
    else if(otype==='stop'){const S=num($('#stop').value);if(!isFinite(S)){$('#err').textContent='Set the stop price first.';return}v=S*(1+t.dataset.lim/100)}
    else v=p*(1+t.dataset.lim/100);
    $('#limit').value=fmtP(v).replace(/,/g,'');$('#err').textContent='';$('#pv').hidden=true;hints()}
  if(t.dataset.stp&&m){const v=p*(1+t.dataset.stp/100);$('#stop').value=fmtP(v).replace(/,/g,'');$('#limit').value=fmtP(v*(side==='sell'?0.995:1.005)).replace(/,/g,'');$('#pv').hidden=true;hints()}
  if(t.id==='editB'){$('#pv').hidden=true;$('#amt').focus()}
  if(t.id==='placeB'){$('#pv').hidden=true;const b=build();if(b.err){$('#err').textContent=b.err;return}place(b.o)}
});
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;tab=b.dataset.t;setTabs();renderTab()});
$('#tabp').addEventListener('click',e=>{
  const c=e.target.closest('[data-cancel]');if(c){cancel(+c.dataset.cancel);return}
  const cl=e.target.closest('[data-close]');if(cl){closePos(cl.dataset.close);return}
  const rb=e.target.closest('[data-rc]');if(rb){const r=state.closed[+rb.dataset.rc];if(r)showRecap(r);return}
  if(e.target.id==='resetB'){$('#modal').hidden=false;$('#mNo').focus();return}
  if(e.target.closest('#cq button')){const q=e.target.textContent;$('#q').value=q;ask(q);return}
  if(e.target.id==='askB')ask($('#q').value);
});
$('#mine').addEventListener('click',e=>{const so=e.target.closest('[data-sellord]');if(so){sellLot(+so.dataset.sellord);return}if(e.target.id==='cpB'){openCopy();return}const c=e.target.closest('[data-cancel]');if(c){cancel(+c.dataset.cancel);return}const cl=e.target.closest('[data-close]');if(cl)closePos(cl.dataset.close)});
$('#mNo').addEventListener('click',()=>$('#modal').hidden=true);
$('#startB').addEventListener('click',()=>{$('#modal').hidden=false;$('#mNo').focus()});
$('#mYes').addEventListener('click',()=>{state=fresh(+$('#startAmt').value,state);$('#modal').hidden=true;save();renderAll();toast('Fresh start with '+money(state.start)+'.')});
$('#modal').addEventListener('keydown',e=>{if(e.key==='Escape')$('#modal').hidden=true});
$('#schoolLink').href='#tab-school';$('#schoolLink').addEventListener('click',e=>{e.preventDefault();if(window.trShowTab)window.trShowTab('tab-school',true)});
const ro=new ResizeObserver(()=>{if(!root.closest('[hidden]'))drawChart()});ro.observe(svg);

function start(hot){
  if(!(hot&&adopt(hot.state))){try{adopt(JSON.parse(localStorage.getItem('td-practice')))}catch(e){}}
  renderAll();startFeed();
  (async()=>{try{db=await window.claude?.use?.('db');const u=await window.claude?.use?.('user');if(!db||!u)return;const id=await u.id();if(!id)return;
    docPath=`data/users/${id}/practice`;
    const snap=await Promise.race([db.doc(docPath).get(),new Promise((_,r)=>setTimeout(()=>r(0),10000))]);
    if(snap.exists){adopt(snap.data());dbReady=true;renderAll()}else if(!snap.metadata?.fromCache){dbReady=true;if(state.curve.length>1)save()}
  }catch(e){}})();
}
/* ---------- All markets: search every Coinbase crypto, stock and ETF ---------- */
const AM={tab:'crypto',q:'',crypto:null,eq:null,busy:false,err:''};
const pdMcp=()=>(window.__pdMcp=window.__pdMcp||(window.claude&&claude.use?claude.use('mcp').catch(()=>null):Promise.resolve(null)));
async function amCall(tool,args){const m=await pdMcp();if(!m)throw new Error('no connection');return payload(await m.callTool(SERVER,tool,args,{cache:false}))}
async function amPages(type){
  const out=[];let cursor='';
  for(let i=0;i<40;i++){const a={product_type:type,limit:250};if(cursor)a.cursor=cursor;
    const p=await amCall('coinbase_products_list',a);out.push(...(p?.products||[]));
    if(!p?.has_next||!p.cursor||p.cursor===cursor)break;cursor=p.cursor}
  return out;
}
async function amLoad(){
  if(AM.busy||(AM.crypto&&AM.eq))return;AM.busy=true;AM.err='';amRender();
  try{
    const [c,e]=await Promise.all([amPages('SPOT'),amPages('EQUITY').catch(()=>[])]);
    AM.crypto=c.filter(p=>p.quote_currency_id==='USD'&&p.status==='online'&&!p.trading_disabled&&+p.price>0)
      .map(p=>({s:p.base_currency_id,p:+p.price,c:+p.price_percentage_change_24h,v:(+p.volume_24h||0)*(+p.price||0)}))
      .sort((a,b)=>b.v-a.v);
    const seen=new Set();AM.eq=[];
    for(const p of e){const s=p.base_currency_id;if(!s||seen.has(s))continue;seen.add(s);AM.eq.push({s,n:String(p.display_name||'').replace(/\s+(COM|INC|CORP|CL A|CLASS A|ORD|SHS)\b.*$/i,'').trim()||s})}
    AM.eq.sort((a,b)=>a.s.localeCompare(b.s));
  }catch(err){AM.err='Couldn’t load the market list from Coinbase. Check your internet connection and try again.'}
  AM.busy=false;amRender();
}
const onBar=s=>COINS.some(([x])=>x===s);
const isExtra=s=>!BASE.some(([x])=>x===s);
function amRows(){
  const q=AM.q.trim().toUpperCase();
  if(AM.tab==='crypto'){
    const all=AM.crypto||[],list=q?all.filter(r=>r.s.includes(q)):all;
    return {n:list.length,total:all.length,html:list.slice(0,150).map(r=>{const c=isFinite(r.c)?`<span class="${cls(r.c)}">${r.c>=0?'+':''}${r.c.toFixed(2)}%</span>`:'<span class="mut">—</span>';
      const tag=onBar(r.s)?`<em class="am-on">On your bar</em>`:'';
      return `<button type="button" class="am-r" data-am="${esc(r.s)}"><b>${esc(r.s)}</b><span class="am-n">${tag}</span><span class="am-p">${dP(r.p)}</span>${c}</button>`}).join('')};
  }
  const all=AM.eq||[],list=q?all.filter(r=>r.s.includes(q)||r.n.toUpperCase().includes(q)):all;
  return {n:list.length,total:all.length,html:list.slice(0,150).map(r=>`<div class="am-r am-x"><b>${esc(r.s)}</b><span class="am-n">${esc(r.n)}</span><span class="am-p mut">No live price</span><span class="mut">View only</span></div>`).join('')};
}
function amRender(){
  const m=$('#amModal');if(!m||m.hidden)return;
  const nc=AM.crypto?AM.crypto.length:'…',ne=AM.eq?AM.eq.length:'…';
  for(const b of m.querySelectorAll('[data-amt]'))b.setAttribute('aria-selected',String(b.dataset.amt===AM.tab));
  m.querySelector('[data-amt=crypto] i').textContent=nc;m.querySelector('[data-amt=eq] i').textContent=ne;
  const box=$('#amList'),note=$('#amNote');
  if(AM.err){box.innerHTML=`<p class="am-msg">${esc(AM.err)} <button type="button" class="x" id="amRetry">Try again</button></p>`;note.textContent='';return}
  if(AM.busy||!(AM.crypto&&AM.eq)){box.innerHTML='<p class="am-msg">Loading every market from Coinbase…</p>';note.textContent='';return}
  const r=amRows();
  box.innerHTML=r.html||'<p class="am-msg">Nothing matches that search.</p>';
  note.textContent=(r.n>150?'Showing the top 150 of '+r.n+'. Type to narrow it down. ':r.n+' of '+r.total+'. ')+(AM.tab==='crypto'?'Tap a coin to paper trade it at live prices.':'Coinbase’s free public feed doesn’t include stock or ETF prices, so these can be viewed but not paper traded here yet.');
}
function openAM(){if(replaying()){toast('End the replay to switch markets.');return}const m=$('#amModal');m.hidden=false;amRender();amLoad();setTimeout(()=>$('#amQ').focus(),30)}
function addCoin(s,price){
  if(!onBar(s)){COINS.push([s,s]);NAME[s]=s}
  if(!state.watch)state.watch=[];if(isExtra(s)&&!state.watch.includes(s))state.watch.push(s);
  if(price>0){SEED[s]=price;if(!mk[s])mk[s]={bid:price*0.9999,ask:price*1.0001,t:Date.now()};warm[s]=1}
  amDay(s);
}
function syncWatch(){for(const s of state.watch||[])if(!onBar(s)&&/^[A-Z0-9]{1,15}$/.test(s)){COINS.push([s,s]);NAME[s]=s;amDay(s)}}
const amDayAt={};
async function amDay(s){if(!isExtra(s)||Date.now()-(amDayAt[s]||0)<240000)return;amDayAt[s]=Date.now();
  try{const p=await amCall('coinbase_products_candles',{product_id:s+'-USD',product_type:'SPOT',granularity:'1h',limit:30});const a=p?.candles;if(Array.isArray(a)&&a.length){daily[s]=dailyFrom(a);if(!mk[s]){const l=+a[0].close;if(l>0){mk[s]={bid:l*0.9999,ask:l*1.0001,t:Date.now()};SEED[s]=l}}renderMkt();if(s===sel)renderStrip()}}catch(e){}}
let amT=null;
function amFeed(){if(amT)return;amT=setInterval(async()=>{
  const ex=COINS.map(([s])=>s).filter(isExtra);if(!ex.length||!shown()||replaying()||feed==='sim')return;
  try{const p=await amCall('coinbase_products_best_bid_ask',{product_ids:ex.map(s=>s+'-USD'),product_type:'SPOT'});if(Array.isArray(p?.pricebooks))onBBA(p.pricebooks)}catch(e){}
  for(const s of ex)amDay(s);
},6000)}
function removeCoin(s){if(!isExtra(s))return;if(ownQty(s)>0||state.orders.some(o=>o.sym===s)){toast('Sell or cancel your '+s+' trades first.');return}
  const i=COINS.findIndex(([x])=>x===s);if(i>=0)COINS.splice(i,1);state.watch=(state.watch||[]).filter(x=>x!==s);
  if(sel===s){sel='STRK';off=0;hover=null;focusFeeds()}save();renderAll();amRender();toast(s+' removed from your bar.')}
{
  const btn=document.createElement('button');btn.type='button';btn.id='amB';btn.className='am-b';
  btn.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>Search all markets</span>';
  $('#mkt').after(btn);btn.addEventListener('click',openAM);
  const m=document.createElement('div');m.className='modal am';m.id='amModal';m.hidden=true;m.setAttribute('role','dialog');m.setAttribute('aria-label','All markets');
  m.innerHTML=`<div class="box"><div class="am-h"><h3>All markets</h3><button type="button" class="x" id="amX" aria-label="Close">Close</button></div>
  <label class="am-s"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="amQ" type="search" placeholder="Search by symbol or name, like BTC, PEPE, SOL" autocomplete="off" spellcheck="false"></label>
  <div class="am-t" role="tablist"><button type="button" role="tab" data-amt="crypto">Crypto <i>…</i></button><button type="button" role="tab" data-amt="eq">Stocks &amp; ETFs <i>…</i></button></div>
  <div class="am-hd"><span>Market</span><span></span><span>Price</span><span>24h</span></div>
  <div class="am-l" id="amList"></div><p class="am-note" id="amNote"></p></div>`;
  root.appendChild(m);
  m.addEventListener('click',e=>{
    if(e.target===m||e.target.closest('#amX')){m.hidden=true;return}
    if(e.target.closest('#amRetry')){AM.crypto=AM.eq=null;amLoad();return}
    const t=e.target.closest('[data-amt]');if(t){AM.tab=t.dataset.amt;amRender();return}
    const r=e.target.closest('[data-am]');if(!r)return;const s=r.dataset.am;const row=(AM.crypto||[]).find(x=>x.s===s);
    addCoin(s,row?row.p:NaN);m.hidden=true;
    if(s!==sel){sel=s;off=0;hover=null;$('#pv').hidden=true;$('#limit').value='';$('#stop').value='';focusFeeds()}
    save();renderAll();toast(s+' is on your bar. Paper trade it at live prices.');
  });
  m.addEventListener('keydown',e=>{if(e.key==='Escape')m.hidden=true});
  $('#amQ').addEventListener('input',e=>{AM.q=e.target.value;amRender()});
  root.addEventListener('click',e=>{const x=e.target.closest('#mkt [data-rm]');if(x){e.stopPropagation();e.preventDefault();removeCoin(x.dataset.rm)}},true);
  amFeed();
}

/* ---------- Chart tools: trend lines, levels, moving averages, RSI, volume ---------- */
let ctool=null,ctPend=null;
const tdEv=d=>{try{document.dispatchEvent(new CustomEvent('td:practice',{detail:d}))}catch(e){}};
const IND_INFO={
  ma20:['MA 20','var(--ma1)','The average closing price of the last 20 candles. When the price sits above this line, the recent trend has been up.'],
  ma50:['MA 50','var(--ma2)','The same average over 50 candles: a slower line that shows the longer trend.'],
  rsi:['RSI 14','var(--rsi)','How fast the price moved over the last 14 candles, from 0 to 100. Above 70 it rose fast, below 30 it fell fast. On its own it is not a reason to buy or sell.'],
  vol:['Volume','var(--mut)','How much traded in each candle (the bars along the bottom). A move on big volume had more buyers and sellers behind it.']};
const TOOL_INFO={line:'Trend line: tap two points on the chart to join them, for example two lows of a rise.',level:'Level: tap a price on the chart to mark it, like a floor (support) or a ceiling (resistance) the price keeps stopping at.'};
function sma(a,n){const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i].c;if(i>=n)s-=a[i-n].c;if(i>=n-1)o[i]=s/n}return o}
function rsiOf(a,n){const o=new Array(a.length).fill(null);let g=0,l=0;for(let i=1;i<a.length;i++){const d=a[i].c-a[i-1].c,u=Math.max(d,0),w=Math.max(-d,0);
  if(i<=n){g+=u;l+=w;if(i===n){g/=n;l/=n;o[i]=l===0?100:100-100/(1+g/l)}}else{g=(g*(n-1)+u)/n;l=(l*(n-1)+w)/n;o[i]=l===0?100:100-100/(1+g/l)}}return o}
function chartExtras(all,arr,si,x,y,P){
  const IND=state.ind||{},secMs=(replaying()?300:TF[tf])*1000,xt=t=>x((t-arr[0].t)/secMs);let s='';
  const path=(vals,col,w)=>{let d='';vals.forEach((v,i)=>{if(v==null||!isFinite(v))return;d+=(d?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)});return d?`<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`:''};
  s+=`<defs><clipPath id="pdClip"><rect x="${P.L}" y="${P.T}" width="${Math.max(0,P.R-P.L)}" height="${Math.max(0,P.PB-P.T)}"/></clipPath></defs><g clip-path="url(#pdClip)">`;
  if(IND.ma20)s+=path(sma(all,20).slice(si,si+arr.length),'var(--ma1)',1.6);
  if(IND.ma50)s+=path(sma(all,50).slice(si,si+arr.length),'var(--ma2)',1.6);
  const dr=((state.draw||{})[sel]||[]);
  for(const d of dr){
    if(d.k==='h'){const yy=y(d.v);s+=`<line x1="${P.L}" x2="${P.R}" y1="${yy}" y2="${yy}" stroke="var(--draw)" stroke-width="1.4"/><text x="${P.R-6}" y="${yy-5}" text-anchor="end" font-size="11" font-weight="700" fill="var(--draw)">Level ${esc(fmtP(d.v))}</text>`}
    else if(d.k==='l'){const x1=xt(d.t1),y1=y(d.v1),x2=xt(d.t2),y2=y(d.v2),dx=x2-x1||1e-6,k=(y2-y1)/dx,xe=P.R,ye=y2+k*(xe-x2);
      s+=`<line x1="${x1}" y1="${y1}" x2="${xe}" y2="${ye}" stroke="var(--draw)" stroke-width="1.4" stroke-dasharray="6 4" opacity=".55"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--draw)" stroke-width="1.8"/><circle cx="${x1}" cy="${y1}" r="3.5" fill="var(--draw)"/><circle cx="${x2}" cy="${y2}" r="3.5" fill="var(--draw)"/>`}}
  if(ctPend){s+=`<circle cx="${xt(ctPend.t)}" cy="${y(ctPend.v)}" r="5" fill="none" stroke="var(--draw)" stroke-width="2"/>`}
  s+='</g>';
  if(IND.rsi){const r=rsiOf(all,14).slice(si,si+arr.length),ry=v=>P.RB-(P.RB-P.RT)*v/100,lastR=[...r].reverse().find(v=>v!=null);let d='';
    r.forEach((v,i)=>{if(v==null)return;d+=(d?'L':'M')+x(i).toFixed(1)+' '+ry(v).toFixed(1)});
    s+=`<rect x="${P.L}" y="${P.RT}" width="${Math.max(0,P.R-P.L)}" height="${Math.max(0,P.RB-P.RT)}" fill="var(--rsibg)"/><rect x="${P.L}" y="${ry(70)}" width="${Math.max(0,P.R-P.L)}" height="${Math.max(0,ry(30)-ry(70))}" fill="var(--rsiband)"/>`+
      [30,70].map(v=>`<line x1="${P.L}" x2="${P.R}" y1="${ry(v)}" y2="${ry(v)}" stroke="var(--grid)" stroke-dasharray="3 4"/><text x="${P.R+6}" y="${ry(v)+4}" font-size="11" fill="var(--mut)">${v}</text>`).join('')+
      (d?`<path d="${d}" fill="none" stroke="var(--rsi)" stroke-width="1.5"/>`:'')+`<text x="${P.L+6}" y="${P.RB-6}" font-size="11" font-weight="700" fill="var(--rsi)">RSI 14 ${lastR!=null?lastR.toFixed(0):''}</text>`}
  return s;
}
function ctDown(e){
  const r=svg.getBoundingClientRect(),px=(e.clientX-r.left)*(G.W/r.width),py=(e.clientY-r.top)*(G.H/r.height);
  if(py<G.T||py>G.PB||px>G.R)return false;
  const v=G.lo+(G.PB-py)/(G.PB-G.T)*(G.hi-G.lo),i=G.arr.length-0.5-(G.R-px)/G.slot,secMs=(replaying()?300:TF[tf])*1000,t=G.arr[0].t+i*secMs;
  state.draw=state.draw||{};const list=state.draw[sel]||(state.draw[sel]=[]);
  e.preventDefault();e.stopPropagation();
  if(ctool==='level'){list.push({k:'h',v});ctool=null;save();renderTools();drawChart();tdEv({kind:'draw',k:'level'});toast('Level marked at '+dP(v)+'.');return true}
  if(ctool==='line'){if(!ctPend){ctPend={t,v};drawChart();return true}
    list.push({k:'l',t1:ctPend.t,v1:ctPend.v,t2:t,v2:v});ctPend=null;ctool=null;save();renderTools();drawChart();tdEv({kind:'draw',k:'line'});toast('Trend line drawn.');return true}
  return false;
}
function renderTools(){
  const IND=state.ind||(state.ind={vol:1}),bar=$('#ctools');if(!bar)return;
  for(const b of bar.querySelectorAll('[data-ct]'))b.setAttribute('aria-pressed',String(b.dataset.ct===ctool));
  for(const b of bar.querySelectorAll('[data-ind]'))b.setAttribute('aria-pressed',String(!!IND[b.dataset.ind]));
  const n=((state.draw||{})[sel]||[]).length;for(const b of bar.querySelectorAll('[data-ct=undo],[data-ct=clear]'))b.disabled=!n;
  const lines=[];if(ctool)lines.push(`<p class="ct-now"><i style="background:var(--draw)"></i>${esc(TOOL_INFO[ctool])}${ctool==='line'&&ctPend?' Now tap the second point.':''}</p>`);
  for(const k of ['ma20','ma50','rsi','vol'])if(IND[k]){const [t,c,d]=IND_INFO[k];lines.push(`<p><i style="background:${c}"></i><b>${t}</b> ${esc(d)}</p>`)}
  $('#ctHint').innerHTML=lines.join('');svg.classList.toggle('drawing',!!ctool);
}
{
  $('#ohlc').insertAdjacentHTML('beforebegin',`<div class="ctools" id="ctools" role="toolbar" aria-label="Chart tools">
    <div class="ct-g" role="group" aria-label="Draw"><button type="button" data-ct="line" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19 20 5"/><circle cx="4" cy="19" r="2"/><circle cx="20" cy="5" r="2"/></svg>Trend line</button><button type="button" data-ct="level" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18"/><path d="M3 6h4M3 18h4" opacity=".5"/></svg>Level</button><button type="button" data-ct="undo">Undo</button><button type="button" data-ct="clear">Clear</button></div>
    <div class="ct-g" role="group" aria-label="Indicators"><button type="button" data-ind="ma20" aria-pressed="false"><i style="background:var(--ma1)"></i>MA 20</button><button type="button" data-ind="ma50" aria-pressed="false"><i style="background:var(--ma2)"></i>MA 50</button><button type="button" data-ind="rsi" aria-pressed="false"><i style="background:var(--rsi)"></i>RSI</button><button type="button" data-ind="vol" aria-pressed="false"><i style="background:var(--mut)"></i>Volume</button></div>
  </div><div class="cthint" id="ctHint" aria-live="polite"></div>`);
  $('#ctools').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
    if(b.dataset.ind){const IND=state.ind||(state.ind={vol:1}),k=b.dataset.ind;IND[k]=IND[k]?0:1;save();renderTools();drawChart();tdEv({kind:'ind',ind:k,on:!!IND[k]});return}
    const k=b.dataset.ct;if(!k)return;
    if(k==='undo'){const l=(state.draw||{})[sel];if(l&&l.length){l.pop();save()}}
    else if(k==='clear'){if(state.draw)state.draw[sel]=[];save()}
    else{ctool=ctool===k?null:k;ctPend=null}
    renderTools();drawChart()});
  root.addEventListener('keydown',e=>{if(e.key==='Escape'&&ctool){ctool=null;ctPend=null;renderTools();drawChart()}});
}

/* ---------- Practice API: School's Try it opens Practice set up for a lesson ---------- */
let tryTask=null;
function renderTry(){
  let el=$('#tryBar');
  if(!tryTask){if(el)el.remove();return}
  if(!el){el=document.createElement('div');el.id='tryBar';el.className='trybar';$('#sTicket .ph').insertAdjacentElement('afterend',el);
    el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.tb==='x'){tryTask=null;renderTry()}if(b.dataset.tb==='back'){tryTask=null;renderTry();if(window.trShowTab)window.trShowTab('tab-school',true)}})}
  el.classList.toggle('done',!!tryTask.done);
  el.innerHTML=tryTask.done?`<span class="try-k">✓ Done</span><p>${esc(tryTask.text)}</p><div class="try-a"><button type="button" class="x" data-tb="back">Back to the lesson</button><button type="button" class="x" data-tb="x" aria-label="Close">×</button></div>`
    :`<span class="try-k">Try it · ${esc(tryTask.title||'')}</span><p>${esc(tryTask.text)}</p><div class="try-a"><button type="button" class="x" data-tb="x" aria-label="Close">×</button></div>`;
}
window.PD={
  setup(o={}){
    if(replaying()){toast('End the replay first, then try again.');return}
    const s=(o.sym||sel).toUpperCase();
    if(!COINS.find(c=>c[0]===s)&&typeof addCoin==='function'){try{addCoin(s,NaN)}catch(e){}}
    if(COINS.find(c=>c[0]===s)&&s!==sel){sel=s;off=0;hover=null;focusFeeds()}
    if(o.side)side=o.side;if(o.type)otype=o.type;sellAll='';
    $('#pv').hidden=true;$('#err').textContent='';$('#limit').value='';$('#stop').value='';
    if(o.exits!=null)$('#exits').checked=!!o.exits;
    if(o.amt!=null)$('#amt').value=String(o.amt);
    if(o.tp!=null)$('#tp').value=String(o.tp);if(o.sl!=null)$('#sl').value=String(o.sl);
    if(o.tf&&TF[o.tf])tf=o.tf;
    if(o.ind)state.ind=Object.assign(state.ind||{vol:1},o.ind);
    ctool=o.tool||null;ctPend=null;
    tryTask=o.task||null;
    renderAll();renderTools();renderTry();
    const p=last(sel);
    if(p>0&&otype==='limit'&&o.limitPct!=null)$('#limit').value=fmtP(p*(1+o.limitPct/100)).replace(/,/g,'');
    if(p>0&&otype==='stop'&&o.stopPct!=null){const st=p*(1+o.stopPct/100);$('#stop').value=fmtP(st).replace(/,/g,'');$('#limit').value=fmtP(st*(side==='sell'?0.995:1.005)).replace(/,/g,'')}
    hints();
    const t=$(o.focus==='chart'?'#sChart':'#sTicket');if(t)setTimeout(()=>t.scrollIntoView({block:'start',behavior:'smooth'}),60);
  },
  tryDone(){if(tryTask){tryTask.done=true;renderTry()}},
  toast:t=>toast(t),
  sym:()=>sel,
};

start({});
return {update:()=>{try{ingest()}catch(e){}},stop:()=>{clearInterval(amT);amT=null;if(replaying())endReplay(false,true);if(RP&&RP.wait)clearInterval(RP.wait);stopFeed();ro.disconnect();lab.disconnect();clearTimeout(saveT);if(dirty)flush()}};
  }
  dash.draw('practice-app', {
    mount: (el) => run(el),
    update: (el, made) => { if (made) made.update(); },
    unmount: (el, made) => { if (made) made.stop(); },
  });
})();
