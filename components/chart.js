'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { curve, phase, DURATION, SOL, fmtSol, fmtUsd } from '@/lib/curve';
import { useApp } from '@/components/app';
// Live chart, drawn on a canvas so it can glide instead of jump. Height is market cap on the curve.
// It is flat for the first 10/85 of the target, which all sells at one price; the chart says so.
const INK = '#0F2A4A', MUTE = '#5B7694', GRID = '#DDEBF8', UP = '#12935F', DOWN = '#E04A33', BLUE = '#2B7FD4', GREY = '#8398AF', FONT = '"Plus Jakarta Sans Variable",system-ui,sans-serif';
const D = 'M9 4h9c12 0 19 6.5 19 16s-7 16-19 16H9c-3.5 0-5-1.5-5-5V9c0-3.5 1.5-5 5-5Z';
const STEPS = [['1s', 1, 90, '1 second'], ['1m', 60, 60, '1 minute'], ['10m', 600, 12, '10 minutes']]; // label, seconds per candle, most candles on screen, spoken label. 10m fits the whole 2 hours
const nice = x => { const p = 10 ** Math.floor(Math.log10(x)), n = x / p; return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p; };
const clock = t => new Date(t * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
const mix = (a, b, k) => a + (b - a) * k;
function smooth(g, p) { // monotone curve: rounds the corners, never overshoots a real value
  const n = p.length; if (n < 3) { p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); return; }
  const d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / Math.max(1e-6, p[i + 1][0] - p[i][0]));
  m[0] = d[0]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]); m[n - 1] = d[n - 2];
  g.moveTo(...p[0]); for (let i = 0; i < n - 1; i++) { const h = (p[i + 1][0] - p[i][0]) / 3; g.bezierCurveTo(p[i][0] + h, p[i][1] + m[i] * h, p[i + 1][0] - h, p[i + 1][1] - m[i + 1] * h, p[i + 1][0], p[i + 1][1]); }
}
export default function Chart({ c, trades, mine }) {
  const { usd } = useApp(), [unit, setUnit] = useState('usd'), rate = unit === 'usd' && usd ? usd : 0, ph = phase(c), over = ph !== 'open', [pick, setPick] = useState(null), [past, setPast] = useState(false), [kind, setKind] = useState('line'), [tip, setTip] = useState(null);
  const r = STEPS[pick ?? (over ? 2 : 1)], pin = useRef(null), k = useMemo(() => curve(c.target), [c.target]), cv = useRef(), box = useRef(), now = useRef({}); now.current = { c, trades, mine, ph, over, r, kind, k, rate };
  const show = (cap, d) => rate ? fmtUsd(cap * rate) : cap.toFixed(d) + ' SOL'; // cap in SOL
  const since = Date.now() / 1000 - 600, before = k.cap(trades.findLast(t => t.t <= since)?.r ?? 0), cap = k.cap(c.reserve), diff = (cap / before - 1) * 100;
  const live = () => { pin.current = null; setPast(false); };
  useEffect(live, [pick, c.id]);
  useEffect(() => {
    const el = cv.current, g = el.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches, path = new Path2D(D); let raf, W = 0, H = 0, seen = true, view = null, hover = null, drag = null, win = null, last = null, pops = [], tilt = 0, prev = 0;
    const size = () => { const b = box.current.getBoundingClientRect(), q = Math.min(devicePixelRatio || 1, 2.5); W = b.width; H = b.height; el.width = W * q; el.height = H * q; g.setTransform(q, 0, 0, q, 0, 0); };
    const ro = new ResizeObserver(size); ro.observe(box.current); size();
    const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; }); io.observe(el);
    const at = e => { const X = e.clientX - el.getBoundingClientRect().left; if (!drag || !win) { hover = X; return; } if (Math.abs(X - drag.X) < 5 && !drag.on) return; drag.on = true; hover = null; setTip(null);
      const to = drag.end - (X - drag.X) * win.per, old = !win.full && to < win.end - win.per * 4; pin.current = old ? Math.max(to, win.first) : null; setPast(old); }; // drag right to look back
    const down = e => { at(e); if (win && !win.full && e.button === 0) { drag = { X: hover, end: pin.current ?? win.end }; el.setPointerCapture?.(e.pointerId); } }, up = () => { drag = null; }, off = () => { hover = null; drag = null; setTip(null); };
    el.addEventListener('pointermove', at); el.addEventListener('pointerdown', down); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
    const frame = ms => {
      raf = requestAnimationFrame(frame); if (!seen || W < 40) return; const dt = Math.min(.1, (ms - prev) / 1000 || .016); prev = ms;
      const { c, trades, mine, ph, over, r, kind, k, rate } = now.current, M = r => k.cap(r) * SOL * (rate || 1), goal = M(c.target), base = M(0), full = r[1] === 600, T = Date.now() / 1000, dead = ph === 'failed' || ph === 'closed', won = ph === 'migrated' || ph === 'completed';
      const R = 62, endT = over ? (trades.at(-1)?.t ?? c.created) : T, stop = dead && full ? c.created + DURATION : endT, wide = r[1] * Math.min(r[2], Math.round((W - R) / 6.5)), old = !full && pin.current !== null;
      const w1 = full ? c.created + DURATION : old ? pin.current : endT, w0 = full ? c.created : Math.max(w1 - wide, Math.min(c.created, w1 - wide / 4)); // a young coin gets fewer, wider candles
      const B = 26, top = full ? 40 : 22, vh = Math.min(54, H * .15), bot = H - B, gap = full ? 0 : 30, PW = W - R, x = t => (t - w0) / (w1 - w0) * (PW - gap), inv = X => w0 + X / (PW - gap) * (w1 - w0); win = { full, end: endT, per: (w1 - w0) / (PW - gap), first: Math.min(endT, c.created + wide * .8) };
      // candles and line points share fixed time slots, so nothing shimmers while time moves on
      const step = full && kind === 'line' ? 120 : r[1], a0 = full ? w0 : Math.floor(w0 / step) * step; let i = trades.findIndex(t => t.t >= a0), v = M(i > 0 ? trades[i - 1].r : i === 0 ? 0 : trades.at(-1)?.r ?? 0); if (i < 0) i = trades.length;
      const bars = []; for (let t = a0; t <= Math.min(stop, w1) || !bars.length; t += step) { if (t + step <= c.created) continue; const b = { t, o: v, h: v, l: v, c: v, up: 0, dn: 0 }; while (i < trades.length && trades[i].t < t + step) { const q = trades[i++]; v = M(q.r); b.h = Math.max(b.h, v); b.l = Math.min(b.l, v); q.buy ? b.up += q.sol : b.dn += q.sol; } b.c = v; bars.push(b); }
      const val = M(c.reserve); let lo = base * .35, hi = goal * 1.04;
      if (!full) { lo = Math.min(...bars.map(b => b.l)); hi = Math.max(...bars.map(b => b.h)); const pad = Math.max((hi - lo) * .14, base * .02); lo = Math.max(0, lo - pad); hi += pad * 1.5; }
      const key = c.id + r[0] + (rate ? '$' : ''); if (!view || view.key !== key || still) view = { key, lo, hi, cur: !!rate, v: view && view.cur === !!rate && !still ? view.v : val }; const e = still ? 1 : 1 - Math.exp(-dt * 7); view.lo = mix(view.lo, lo, e); view.hi = mix(view.hi, hi, e); view.v = still ? val : mix(view.v, val, 1 - Math.exp(-dt * 11));
      const y = s => bot - vh * .75 - (s - view.lo) / (view.hi - view.lo) * (bot - vh * .75 - top), col = dead ? GREY : won ? UP : BLUE, tx = x(Math.min(stop, w1)), cur = y(view.v), ty = old ? y(bars.at(-1).c) : cur;
      const lt = trades.at(-1); if (last && lt && lt !== last && (lt.t !== last.t || lt.r !== last.r) && !still && !over && !old) pops.push({ s: ms, buy: lt.buy, sol: lt.sol, me: mine(lt) }); last = lt ?? last ?? {}; pops = pops.filter(p => ms - p.s < 1500).slice(-4);
      g.clearRect(0, 0, W, H); g.textBaseline = 'middle'; g.lineJoin = g.lineCap = 'round';
      // axes
      const st = nice((view.hi - view.lo) / (H > 330 ? 5 : 4)), big = view.hi / SOL >= 1e6 ? 1e6 : view.hi / SOL >= 1e3 ? 1e3 : 1, dec = Math.max(0, Math.min(4, Math.ceil(-Math.log10(st / SOL / (rate ? big : 1)) - 1e-9))), lab = s => rate ? (big > 1 && s / SOL >= big / 10 ? `$${(s / SOL / big).toFixed(dec)}${big === 1e6 ? 'M' : 'K'}` : `$${(s / SOL).toFixed(big > 1 ? 0 : dec)}`) : (s / SOL).toFixed(dec); g.font = `600 12.5px ${FONT}`; g.lineWidth = 1;
      for (let s = Math.ceil(view.lo / st) * st; s < view.hi; s += st) { const Y = y(s); if (Y < top - 6 || Y > bot - 6) continue; g.strokeStyle = GRID; g.beginPath(); g.moveTo(0, Y); g.lineTo(PW, Y); g.stroke(); if (Math.abs(Y - cur) > 17 && Math.abs(Y - y(goal)) > 24) { g.fillStyle = MUTE; g.textAlign = 'left'; g.fillText(lab(s), PW + 10, Y); } }
      g.textAlign = 'center'; g.fillStyle = MUTE; if (full) for (const q of [.25, .5, .75]) { g.strokeStyle = GRID; g.beginPath(); g.moveTo(PW * q, top); g.lineTo(PW * q, bot); g.stroke(); g.fillText(['30m', '1h', '1h 30m'][q * 4 - 1], PW * q, H - B / 2 + 1); }
      else { const ts = [5, 10, 15, 30, 60, 120, 300, 600, 900].find(q => q / (w1 - w0) * PW > 78) ?? 1800; for (let t = Math.ceil(w0 / ts) * ts; t < w1; t += ts) { const X = x(t); if (X > 24 && X < PW - 30) g.fillText(ts < 60 ? new Date(t * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : clock(t), X, H - B / 2 + 1); } }
      if (full && !over) { const X = x(T); g.fillStyle = 'rgba(142,197,245,.13)'; g.fillRect(X, top, PW - X, bot - top); }
      // how much was bought and sold
      const mv = Math.max(c.target * .004, ...bars.map(b => Math.max(b.up, b.dn))), bw = Math.max(2, (x(w0 + step) - x(w0)) * .62);
      for (const b of bars) { const X = x(b.t + step / 2); if (X < -bw || X > PW) continue; const h1 = b.up / mv * vh * .8, h2 = b.dn / mv * vh * .8; g.fillStyle = dead ? 'rgba(131,152,175,.3)' : 'rgba(18,147,95,.3)'; if (h1) { g.beginPath(); g.roundRect(X - bw / 2, bot - h1, bw / 2 - .5, h1, [2, 2, 0, 0]); g.fill(); } g.fillStyle = dead ? 'rgba(131,152,175,.3)' : 'rgba(224,74,51,.3)'; if (h2) { g.beginPath(); g.roundRect(X + .5, bot - h2, bw / 2 - .5, h2, [2, 2, 0, 0]); g.fill(); } }
      g.save(); g.beginPath(); g.rect(0, 0, PW, bot); g.clip();
      let pts = [];
      if (kind === 'line') {
        pts = bars.map(b => [x(Math.min(b.t + step, stop)), y(b.c)]); if (bars[0].t <= c.created) pts.unshift([x(c.created), y(base)]); pts.pop(); const L = pts.at(-1); if (!L || tx - L[0] > 1) pts.push([tx, ty]); else L[1] = ty; if (pts.length < 2) pts.unshift([Math.max(0, x(c.created)), ty]);
        g.beginPath(); smooth(g, pts); g.lineTo(tx, bot); g.lineTo(pts[0][0], bot); g.closePath(); const f = g.createLinearGradient(0, top, 0, bot); f.addColorStop(0, col + '66'); f.addColorStop(.6, col + '22'); f.addColorStop(1, col + '00'); g.fillStyle = f; g.fill();
        g.beginPath(); smooth(g, pts); g.strokeStyle = col; g.lineWidth = 3; if (!dead) { g.shadowColor = col + '77'; g.shadowBlur = 12; g.shadowOffsetY = 5; } g.stroke(); g.shadowColor = 'transparent'; g.shadowBlur = g.shadowOffsetY = 0;
      } else for (const [n, b] of bars.entries()) { const X = x(b.t + step / 2), live = n === bars.length - 1 && !old, cl = live ? view.v : b.c, u = cl >= b.o, C = dead ? GREY : u ? UP : DOWN, a = y(Math.max(b.o, cl)), z = y(Math.min(b.o, cl)); if (!b.up && !b.dn) { g.fillStyle = 'rgba(91,118,148,.4)'; g.fillRect(X - bw / 2, y(b.c) - .75, bw, 1.5); continue; } g.strokeStyle = g.fillStyle = C; g.lineWidth = 1.6; g.beginPath(); g.moveTo(X, y(Math.max(b.h, cl))); g.lineTo(X, y(Math.min(b.l, cl))); g.stroke(); g.beginPath(); g.roundRect(X - bw / 2, a, bw, Math.max(2.5, z - a), Math.min(3, bw / 3)); g.fill(); }
      g.restore();
      // finish line
      const F = y(goal); if (F > top - 14) { g.strokeStyle = INK; g.lineWidth = 2; g.setLineDash([7, 6]); g.beginPath(); g.moveTo(0, F); g.lineTo(PW, F); g.stroke(); g.setLineDash([]); g.font = `750 13px ${FONT}`; g.textAlign = 'left'; g.fillStyle = INK; for (let q = 0; q < 6; q++) if ((q % 3 + (q / 3 | 0)) % 2 === 0) g.fillRect(8 + (q % 3) * 5, F + 9 + (q / 3 | 0) * 5, 5, 5); g.strokeStyle = INK; g.lineWidth = 1; g.strokeRect(8, F + 9, 15, 10); g.fillText(`Finish line: ${fmtSol(c.target)} SOL collected`, 30, F + 15); g.fillText(rate ? fmtUsd(goal / SOL) : fmtSol(goal, goal < 20 * SOL ? 1 : 0), PW + 10, F); }
      if (!over && !old && c.reserve <= c.target * 10 / 85) { g.font = `650 13px ${FONT}`; g.textAlign = 'left'; g.fillStyle = MUTE; g.fillText(`Same price until ${fmtSol(c.target * 10 / 85, 2)} SOL is collected`, 12, Math.min(ty + 26, bot - 12)); }
      // your trades
      for (const q of trades) if (q.t >= w0 && q.t <= w1 && mine(q)) { const X = x(q.t), Y = y(M(q.r)); g.beginPath(); g.arc(X, Y, 9, 0, 7); g.fillStyle = q.buy ? UP : DOWN; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.font = `800 10.5px ${FONT}`; g.textAlign = 'center'; g.fillText(q.buy ? 'B' : 'S', X, Y + .5); }
      // current value
      g.strokeStyle = col; g.globalAlpha = .55; g.lineWidth = 1.2; g.setLineDash([3, 4]); if (cur > top - 10 && cur < bot) { g.beginPath(); g.moveTo(old ? 0 : Math.min(tx, PW), cur); g.lineTo(PW, cur); g.stroke(); } g.setLineDash([]); g.globalAlpha = 1;
      if ((Math.abs(F - cur) > 20 || F < top) && cur > top - 10 && cur < bot) { g.fillStyle = col; g.beginPath(); g.roundRect(PW + 3, cur - 12, R - 6, 24, 8); g.fill(); g.fillStyle = '#fff'; g.font = `750 12.5px ${FONT}`; g.textAlign = 'center'; g.fillText(rate ? fmtUsd(view.v / SOL, view.v / SOL >= 1000 ? 2 : undefined) : (view.v / SOL).toFixed(goal < 20 * SOL ? 3 : 1), PW + R / 2, cur + .5); }
      // the D rides the line and leans with it
      if (old) ; else if (kind === 'line') { const P = pts.findLast(p => p[0] < tx - 26) ?? pts[0], lean = Math.max(-.42, Math.min(.42, Math.atan2(ty - P[1], Math.max(24, tx - P[0])) * .6)); tilt = still ? lean : mix(tilt, lean, 1 - Math.exp(-dt * 6)); const s = W < 480 ? .74 : .92, bob = over || still ? 0 : Math.sin(ms / 420) * 1.4, X = Math.min(tx, PW - 17 * s); g.save(); g.translate(X, ty - 3 + bob); g.rotate(tilt); g.scale(s, s); g.translate(-20.5, -36); g.shadowColor = 'rgba(15,42,74,.28)'; g.shadowBlur = 9; g.shadowOffsetY = 4; g.fillStyle = dead ? '#5B7088' : INK; g.fill(path); g.shadowColor = 'transparent'; g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 2; const wink = !over && ms % 3400 < 130;
        for (const E of [17, 27]) { g.beginPath(); if (won || tilt < -.16) { g.arc(E, 18.5, 2.7, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); } else if (dead) { g.moveTo(E - 2.2, 15.8); g.lineTo(E + 2.2, 20.2); g.moveTo(E + 2.2, 15.8); g.lineTo(E - 2.2, 20.2); g.stroke(); } else { g.ellipse(E, 18, 2.7, wink ? .5 : 2.7, 0, 0, 7); g.fill(); } } if (!over && tilt > .16) { g.beginPath(); g.arc(22, 27.5, 2.6, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); } g.restore(); }
      else if (!over) { const q = still ? 0 : ms % 1600 / 1600; g.fillStyle = col; g.globalAlpha = .3 * (1 - q); g.beginPath(); g.arc(PW, ty, 4 + q * 11, 0, 7); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(PW, ty, 3.5, 0, 7); g.fill(); }
      // each new trade floats up
      for (const p of pops) { const q = (ms - p.s) / 1500, C = p.buy ? UP : DOWN; g.globalAlpha = 1 - q ** 2; g.strokeStyle = C; g.lineWidth = 2; g.beginPath(); g.arc(Math.min(tx, PW), ty, 6 + (1 - (1 - q) ** 3) * 34, 0, 7); g.globalAlpha *= .5; g.stroke(); g.globalAlpha = 1 - q ** 2; g.font = `800 ${p.me ? 16 : 14}px ${FONT}`; g.textAlign = 'right'; g.fillStyle = C; g.fillText((p.buy ? '+' : '−') + fmtSol(p.sol, 2), Math.min(tx, PW) - 24, Math.max(14, ty - 20 - (1 - (1 - q) ** 2) * 34)); g.globalAlpha = 1; }
      if (hover !== null && hover < PW) { const t = inv(hover), b = bars.findLast(b => b.t <= t); if (b && t >= c.created && t <= stop + step) { const got = trades.findLast(q => q.t <= (kind === 'line' ? t : b.t + step))?.r ?? 0, q = kind === 'line' ? M(got) : b.c, X = kind === 'line' ? hover : x(b.t + step / 2), Y = y(q); g.strokeStyle = INK; g.globalAlpha = .4; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(X, top); g.lineTo(X, bot); g.moveTo(0, Y); g.lineTo(PW, Y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; g.beginPath(); g.arc(X, Y, 5, 0, 7); g.fillStyle = col; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); setTip(o => o && o.v === q / (rate || 1) && o.x === X ? o : { x: X, w: W, v: q / (rate || 1), got, t: kind === 'line' ? t : b.t, b: kind === 'line' ? null : { h: b.h / (rate || 1), l: b.l / (rate || 1) } }); } else setTip(null); }
    };
    raf = requestAnimationFrame(frame); return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); el.removeEventListener('pointermove', at); el.removeEventListener('pointerdown', down); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', off); el.removeEventListener('pointerleave', off); };
  }, []);
  const full = c.reserve / c.target;
  return <figure className={'chart ' + ph}>
    <figcaption><div className="grow heads"><div><span className="muted">SOL collected</span><p><b>{fmtSol(c.reserve, 2)}</b><span className="muted">of {fmtSol(c.target)}</span></p></div>
      <div><span className="muted">Market cap{!over && <span className={'delta ' + (diff > -.05 ? 'up' : 'down')}>{diff > -.05 ? '+' : '−'}{Math.abs(diff).toFixed(1)}% in 10 min</span>}</span><p><b>{rate ? fmtUsd(cap * usd) : cap.toFixed(cap < 20 ? 2 : 1)}</b><span className="muted">{rate ? cap.toFixed(cap < 20 ? 2 : 1) + ' SOL' : usd ? 'SOL, ' + fmtUsd(cap * usd) : 'SOL'}</span></p></div></div>
      <div className="tools2"><div className="views" role="group" aria-label="Candle size">{STEPS.map((q, i) => <button key={q[0]} aria-pressed={q === r} aria-label={q[3]} title={q[3] + ' per candle'} onClick={() => { live(); setPick(i); }}>{q[0]}</button>)}</div>
        {usd && <div className="views" role="group" aria-label="Currency"><button aria-pressed={!!rate} onClick={() => setUnit('usd')}>$</button><button aria-pressed={!rate} onClick={() => setUnit('sol')}>SOL</button></div>}
        <div className="views" role="group" aria-label="Chart style"><button aria-pressed={kind === 'line'} aria-label="Line" title="Line" onClick={() => setKind('line')}><svg viewBox="0 0 20 20"><path d="M2 14l5-5 4 3 7-8" /></svg></button><button aria-pressed={kind === 'candles'} aria-label="Candles" title="Candles" onClick={() => setKind('candles')}><svg viewBox="0 0 20 20"><path d="M6 2v3m0 8v4M4 5h4v8H4zM14 4v3m0 7v3M12 7h4v7h-4z" /></svg></button></div></div></figcaption>
    <div className="prog" role="img" aria-label={`${Math.round(full * 100)}% of the way to the finish line`}><i style={{ width: full * 100 + '%' }} /></div>
    <div className="plot" ref={box}><canvas ref={cv} role="img" aria-label={`Market cap chart. Now ${cap.toFixed(1)} SOL. ${fmtSol(c.reserve)} of ${fmtSol(c.target)} SOL so far.`} />
      {past && <button className="golive" onClick={live}>{over ? 'Back to the end' : 'Back to live'}</button>}
      {tip && <div className="tip2" style={tip.x > tip.w / 2 ? { right: tip.w - tip.x + 14 } : { left: tip.x + 14 }}><span className="muted">{new Date(tip.t * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}</span><b>Market cap {show(tip.v / SOL, 1)}</b><span>{fmtSol(tip.got, 2)} SOL collected</span>{tip.b && <span>High {show(tip.b.h / SOL, 1)}, low {show(tip.b.l / SOL, 1)}</span>}</div>}</div>
  </figure>;
}
