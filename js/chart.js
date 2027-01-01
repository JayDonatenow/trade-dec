/* Trade Desk: candle chart (canvas). Candles + volume, price axis, crosshair with a readout,
   and labelled lines for where you bought, your target, your stop and any limit orders.
   Scroll to zoom, drag to look back. The last candle moves with every live price. */
(() => {
  const fmt = (p) => {
    if (!isFinite(p)) return '—';
    const a = Math.abs(p);
    const d = a >= 1000 ? 2 : a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.1 ? 4 : a >= 0.01 ? 5 : a >= 0.001 ? 6 : 8;
    return p.toLocaleString('en-US', { minimumFractionDigits: Math.min(d, 2), maximumFractionDigits: d });
  };
  const volFmt = (v) => (v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(v >= 10 ? 0 : 2));

  function TDChart(host, opts = {}) {
    host.classList.add('cx');
    host.innerHTML = '<canvas class="cx-cv" aria-hidden="true"></canvas><div class="cx-read" aria-live="off"></div><div class="cx-empty"></div>';
    const cv = host.querySelector('canvas'), read = host.querySelector('.cx-read'), empty = host.querySelector('.cx-empty');
    const ctx = cv.getContext('2d');
    const S = { c: [], lines: [], gran: 3600, show: 0, zoom: 0, off: 0, hover: null, W: 0, H: 0, msg: 'Loading chart…', map: null };
    const AX = 70, TB = 22;
    let TOP = 10; // the readout sits in a band above the candles, so it never covers them or your lines

    function colors() {
      const cs = getComputedStyle(host);
      const v = (n, d) => (cs.getPropertyValue(n).trim() || d);
      return {
        up: v('--color-ok', '#2ebd85'), dn: v('--color-bad', '#ef5f67'), grid: v('--cx-grid', 'rgba(148,163,184,.08)'),
        text: v('--color-fg-muted', '#94a0b2'), fg: v('--color-fg', '#e7ecf3'), acc: v('--tr-accent', '#4f8cff'),
        warn: v('--color-warn', '#e5b547'), alert: v('--cx-alert', '#b48cff'), bg: v('--cx-bg', '#10141b'), cross: v('--cx-cross', 'rgba(148,163,184,.45)'),
      };
    }
    function size() {
      const r = host.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      S.W = Math.max(200, Math.floor(r.width)); S.H = Math.max(160, Math.floor(r.height));
      cv.width = S.W * dpr; cv.height = S.H * dpr; cv.style.width = S.W + 'px'; cv.style.height = S.H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const plotW = () => S.W - AX;
    function visible() {
      const n = S.c.length;
      if (!n) return { list: [], from: 0 };
      const fit = Math.max(20, Math.floor(plotW() / 7));
      // S.zoom is only set once you zoom; until then the chart fits its width (it may be measured while hidden)
      const show = Math.max(15, Math.min(n, S.zoom || fit));
      S.show = show;
      S.off = Math.max(0, Math.min(S.off, n - show));
      const to = n - S.off, from = Math.max(0, to - show);
      return { list: S.c.slice(from, to), from, show };
    }

    function draw() {
      if (!S.W) size();
      const col = colors();
      ctx.clearRect(0, 0, S.W, S.H);
      TOP = read.offsetHeight ? read.offsetHeight + 14 : 10;
      const { list, show } = visible();
      empty.textContent = list.length ? '' : S.msg;
      empty.hidden = !!list.length;
      if (!list.length) { read.innerHTML = ''; return; }
      const volH = Math.round((S.H - TOP - TB) * 0.16), priceH = S.H - TOP - TB - volH - 6;
      let lo = Infinity, hi = -Infinity, vmax = 0;
      for (const k of list) { lo = Math.min(lo, k.l); hi = Math.max(hi, k.h); vmax = Math.max(vmax, k.v || 0); }
      const span0 = hi - lo || hi * 0.01 || 1;
      // bring lines into view when they're near the candles
      for (const L of S.lines) if (L.price > 0 && L.price > lo - span0 * 0.6 && L.price < hi + span0 * 0.6) { lo = Math.min(lo, L.price); hi = Math.max(hi, L.price); }
      const pad = (hi - lo || span0) * 0.08; lo -= pad; hi += pad;
      // keep the scale still while a line is being dragged, so it stays under your finger
      if (lineDrag && lineDrag.map) { lo = lineDrag.map.lo; hi = lineDrag.map.hi; }
      const Y = (p) => TOP + (hi - p) / (hi - lo) * priceH;
      S.map = { lo, hi, priceH };
      const slot = plotW() / show, bw = Math.max(1, Math.min(14, slot * 0.68));
      const X = (i) => (i + 0.5) * slot + (show - list.length) * slot;

      // the tags on the price axis (your lines and the last price), spread out so none overlap
      const last = list[list.length - 1];
      const clampY = (y) => Math.max(TOP + 9, Math.min(TOP + priceH - 9, y));
      const axis = [];
      for (const L of S.lines) if (L.price > 0) axis.push({ y: clampY(Y(L.price)), text: fmt(L.price), bg: lineColor(L, col) });
      if (S.off === 0) axis.push({ y: clampY(Y(last.c)), text: fmt(last.c), bg: last.c >= last.o ? col.up : col.dn, last: true });
      spread(axis, 19, TOP + 9, TOP + priceH - 9);
      // grid + price axis (a grid number is skipped when one of your tags sits on it)
      ctx.font = '11px Inter, system-ui, sans-serif'; ctx.textBaseline = 'middle';
      const steps = 5;
      ctx.strokeStyle = col.grid; ctx.lineWidth = 1; ctx.fillStyle = col.text; ctx.textAlign = 'left';
      for (let i = 0; i <= steps; i++) {
        const p = lo + (hi - lo) * (i / steps), y = Math.round(Y(p)) + 0.5;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(plotW(), y); ctx.stroke();
        if (!axis.some((a) => Math.abs(a.y - y) < 13)) ctx.fillText(fmt(p), plotW() + 8, y);
      }
      // time axis
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const every = Math.max(1, Math.round(110 / slot));
      for (let i = list.length - 1; i >= 0; i -= every) {
        const x = Math.round(X(i)) + 0.5;
        ctx.strokeStyle = col.grid; ctx.beginPath(); ctx.moveTo(x, TOP); ctx.lineTo(x, TOP + priceH + volH + 6); ctx.stroke();
        ctx.fillStyle = col.text; ctx.fillText(tlabel(list[i].t), x, S.H - 6);
      }
      // volume
      const vTop = TOP + priceH + 6;
      list.forEach((k, i) => {
        if (!vmax || !k.v) return;
        const h = Math.max(1, (k.v / vmax) * volH);
        ctx.fillStyle = (k.c >= k.o ? col.up : col.dn) + '40';
        ctx.fillRect(X(i) - bw / 2, vTop + volH - h, bw, h);
      });
      // candles
      list.forEach((k, i) => {
        const up = k.c >= k.o, x = Math.round(X(i)) + 0.5;
        ctx.strokeStyle = ctx.fillStyle = up ? col.up : col.dn;
        ctx.beginPath(); ctx.moveTo(x, Y(k.h)); ctx.lineTo(x, Y(k.l)); ctx.stroke();
        const top = Y(Math.max(k.o, k.c)), h = Math.max(1, Y(Math.min(k.o, k.c)) - top);
        ctx.fillRect(Math.round(x - bw / 2), top, Math.max(1, Math.round(bw)), h);
      });
      // your lines (draggable ones show a grip; while dragging, the old spot stays faint)
      const left = [];
      for (const L of S.lines) {
        if (!(L.price > 0)) continue;
        const c = lineColor(L, col);
        const moving = lineDrag && lineDrag.L === L;
        if (moving) {
          const y0 = Y(lineDrag.from);
          ctx.save(); ctx.strokeStyle = c; ctx.globalAlpha = .35; ctx.setLineDash([2, 4]);
          ctx.beginPath(); ctx.moveTo(0, Math.round(y0) + 0.5); ctx.lineTo(plotW(), Math.round(y0) + 0.5); ctx.stroke(); ctx.restore();
        }
        let y = Y(L.price), off = '';
        if (y < TOP) { y = TOP + 8; off = ' ↑'; } else if (y > TOP + priceH) { y = TOP + priceH - 8; off = ' ↓'; }
        ctx.save(); ctx.strokeStyle = c; ctx.setLineDash(off ? [2, 4] : L.draft ? [3, 3] : [6, 4]); ctx.lineWidth = moving || (hoverLine === L) ? 2 : 1.25;
        if (L.draft && !moving) ctx.globalAlpha = .8;
        ctx.beginPath(); ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(plotW(), Math.round(y) + 0.5); ctx.stroke(); ctx.restore();
        left.push({ y, text: `${L.drag && !off ? '⇕ ' : ''}${L.label} ${fmt(L.price)}${off}`, bg: c });
      }
      // last price
      if (S.off === 0) {
        const c = last.c >= last.o ? col.up : col.dn, y = Y(last.c);
        ctx.save(); ctx.strokeStyle = c; ctx.globalAlpha = .55; ctx.setLineDash([1, 3]);
        ctx.beginPath(); ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(plotW(), Math.round(y) + 0.5); ctx.stroke(); ctx.restore();
      }
      spread(left, 21, TOP + 9, TOP + priceH - 9);
      for (const t of left) tag(t.text, 8, t.y, t.bg, 'left');
      for (const t of axis) tag(t.text, plotW() + 2, t.y, t.bg, 'axis');
      // crosshair
      const hv = S.hover;
      let k = last;
      if (hv && hv.x < plotW() && hv.y > TOP && hv.y < TOP + priceH + volH + 6) {
        const i = Math.max(0, Math.min(list.length - 1, Math.floor(hv.x / slot - (show - list.length))));
        k = list[i] || last;
        const x = Math.round(X(i)) + 0.5;
        ctx.save(); ctx.strokeStyle = col.cross; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(x, TOP); ctx.lineTo(x, TOP + priceH + volH + 6); ctx.stroke();
        if (hv.y <= TOP + priceH) { ctx.beginPath(); ctx.moveTo(0, Math.round(hv.y) + 0.5); ctx.lineTo(plotW(), Math.round(hv.y) + 0.5); ctx.stroke(); }
        ctx.restore();
        if (hv.y <= TOP + priceH) tag(fmt(hi - (hv.y - TOP) / priceH * (hi - lo)), plotW() + 2, hv.y, col.cross, 'axis', col.fg);
      }
      const chg = k.o ? (k.c / k.o - 1) * 100 : 0;
      const rh = read.offsetHeight;
      read.innerHTML = `<span>${tlabel(k.t, true)}</span><span>O <b>${fmt(k.o)}</b></span><span>H <b>${fmt(k.h)}</b></span><span>L <b>${fmt(k.l)}</b></span><span>C <b class="${k.c >= k.o ? 'up' : 'dn'}">${fmt(k.c)}</b></span><span class="${chg >= 0 ? 'up' : 'dn'}">${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%</span>${k.v ? `<span>Vol <b>${volFmt(k.v)}</b></span>` : ''}`;
      if (read.offsetHeight !== rh) redraw();

      function tag(text, x, y, bg, mode, fg) {
        ctx.font = '600 11px Inter, system-ui, sans-serif';
        const w = ctx.measureText(text).width + 12, h = 18;
        const left = mode === 'axis' ? x : x;
        const top = Math.round(Math.max(TOP, Math.min(S.H - TB - h, y - h / 2)));
        ctx.fillStyle = bg; roundRect(left, top, mode === 'axis' ? AX - 4 : w, h, 4); ctx.fill();
        ctx.fillStyle = fg || '#0a0d12'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        ctx.fillText(text, left + 6, top + h / 2 + 0.5);
        ctx.font = '11px Inter, system-ui, sans-serif';
      }
    }
    function lineColor(L, col) { return L.kind === 'target' ? col.up : L.kind === 'stop' ? col.dn : L.kind === 'limit' ? col.warn : L.kind === 'alert' ? col.alert : col.acc; }
    // nudge labels apart (kept in order) so each one can be read
    function spread(a, gap, min, max) {
      a.sort((x, y) => x.y - y.y);
      for (let i = 1; i < a.length; i++) if (a[i].y - a[i - 1].y < gap) a[i].y = a[i - 1].y + gap;
      if (a.length && a[a.length - 1].y > max) { a[a.length - 1].y = max; for (let i = a.length - 2; i >= 0; i--) if (a[i + 1].y - a[i].y < gap) a[i].y = a[i + 1].y - gap; }
      for (const t of a) t.y = Math.max(min, t.y);
    }
    function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    function tlabel(t, full) {
      const d = new Date(t);
      if (S.gran >= 86400) return d.toLocaleDateString([], { month: 'short', day: 'numeric', ...(full ? { year: 'numeric' } : {}) });
      const tm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      return full || S.gran >= 21600 ? d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + tm : tm;
    }

    let raf = 0;
    const redraw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
    new ResizeObserver(() => { size(); redraw(); }).observe(host);

    // hover, zoom and drag; grab a line marked drag:true to move it (opts.onDrag / opts.onDrop)
    let drag = null, lineDrag = null, hoverLine = null;
    const pos = (e) => { const r = cv.getBoundingClientRect(); const p = e.touches ? e.touches[0] : e; return { x: p.clientX - r.left, y: p.clientY - r.top }; };
    const priceAt = (y) => { const m = S.map; return m ? m.hi - (y - TOP) / m.priceH * (m.hi - m.lo) : NaN; };
    function hit(p, touch) {
      const m = S.map; if (!m || !S.c.length) return null;
      const tol = touch ? 18 : 7;
      let best = null, bd = tol + 1;
      for (const L of S.lines) {
        if (!L.drag || !(L.price > 0)) continue;
        const y = TOP + (m.hi - L.price) / (m.hi - m.lo) * m.priceH;
        if (y < TOP || y > TOP + m.priceH) continue;
        const d = Math.abs(p.y - y);
        if (d < bd) { bd = d; best = L; }
      }
      return best;
    }
    cv.addEventListener('pointermove', (e) => {
      const p = pos(e);
      if (lineDrag) {
        const pr = priceAt(Math.max(TOP, Math.min(TOP + S.map.priceH, p.y)));
        if (pr > 0) { lineDrag.L.price = pr; lineDrag.moved = lineDrag.moved || Math.abs(p.y - lineDrag.y0) > 3; if (opts.onDrag) opts.onDrag(lineDrag.L, pr); }
        S.hover = null; redraw(); return;
      }
      if (drag) { const slot = plotW() / (S.show || 1); const moved = Math.round((p.x - drag.x) / slot); S.off = Math.max(0, drag.off + moved); }
      const h = e.pointerType === 'mouse' && !drag ? hit(p, false) : null;
      if (h !== hoverLine) { hoverLine = h; cv.style.cursor = h ? 'ns-resize' : ''; }
      S.hover = p; redraw();
    });
    const endLine = (ok) => {
      const ld = lineDrag; lineDrag = null;
      if (!ld) return;
      if (ok && ld.moved && opts.onDrop) opts.onDrop(ld.L, ld.L.price, ld.from);
      else ld.L.price = ld.from;
      redraw();
    };
    cv.addEventListener('pointerleave', () => { S.hover = null; drag = null; if (hoverLine) { hoverLine = null; cv.style.cursor = ''; } redraw(); });
    cv.addEventListener('pointerdown', (e) => {
      const p = pos(e), L = hit(p, e.pointerType !== 'mouse');
      if (L) { lineDrag = { L, from: L.price, y0: p.y, moved: false, map: { ...S.map } }; cv.setPointerCapture(e.pointerId); e.preventDefault(); return; }
      if (e.pointerType === 'mouse') { drag = { x: p.x, off: S.off }; cv.setPointerCapture(e.pointerId); }
    });
    cv.addEventListener('pointerup', () => { drag = null; endLine(true); });
    cv.addEventListener('pointercancel', () => { drag = null; endLine(false); });
    // on touch screens, holding a line stops the page from scrolling so the line can move
    cv.addEventListener('touchstart', (e) => { if (e.touches.length === 1 && hit(pos(e), true)) e.preventDefault(); }, { passive: false });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && lineDrag) endLine(false); });
    cv.addEventListener('wheel', (e) => {
      if (!S.c.length) return;
      e.preventDefault();
      const f = e.deltaY > 0 ? 1.15 : 1 / 1.15;
      S.zoom = S.show = Math.round(Math.max(15, Math.min(S.c.length, (S.show || 60) * f)));
      redraw();
    }, { passive: false });
    cv.addEventListener('dblclick', () => { S.zoom = 0; S.off = 0; redraw(); });

    return {
      set({ candles, gran, lines, msg } = {}) {
        if (gran) S.gran = gran;
        if (candles) { const keepView = S.c.length && candles.length && S.c[0].t === candles[0].t; S.c = candles; if (!keepView) { S.zoom = 0; S.off = 0; } }
        if (lines && !lineDrag) S.lines = lines;
        if (msg !== undefined) S.msg = msg;
        redraw();
      },
      // a live price: move the last candle, or start a new one when its time is up
      tick(price, t = Date.now(), size = 0) {
        if (!(price > 0) || !S.c.length) return;
        const g = S.gran * 1000, last = S.c[S.c.length - 1];
        if (t >= last.t + g) {
          const start = last.t + Math.floor((t - last.t) / g) * g;
          S.c.push({ t: start, o: last.c, h: Math.max(last.c, price), l: Math.min(last.c, price), c: price, v: size });
          if (S.c.length > 400) S.c.shift();
        } else {
          last.c = price; last.h = Math.max(last.h, price); last.l = Math.min(last.l, price); last.v = (last.v || 0) + size;
        }
        redraw();
      },
      redraw,
      dragging: () => !!lineDrag,
      // where a price sits on the chart, in CSS pixels from the top (NaN before the first draw)
      yOf: (p) => (S.map ? TOP + (S.map.hi - p) / (S.map.hi - S.map.lo) * S.map.priceH : NaN),
    };
  }
  window.TDChart = TDChart;
  window.TDFmt = { px: fmt, vol: volFmt };
})();
