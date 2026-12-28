'use client';
import { useEffect, useRef, useState } from 'react';
import { fmtTok } from '@/lib/curve';
import { Icon } from './ui';
const F = '"Archivo Variable",system-ui,sans-serif', P = { ink: '#F4F4F0', mute: '#A3A9AE', line: '#2E3336', tile: '#1D2022', up: '#26C97A', down: '#FF4D5E', bond: '#FF6B1A', paper: '#F6EAD2', dark: '#17181A', grey: '#7B8287' };
const clamp = x => Math.max(0, Math.min(1, x)), ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
// price between the fixed points, with a little life in it that is always zero at the points themselves
function price(pts, x) { let i = 1; while (i < pts.length - 1 && pts[i][0] < x) i++; const [a, v] = pts[i - 1], [b, w] = pts[i], u = clamp((x - a) / (b - a)); return v + (w - v) * ease(u) + Math.sin(u * Math.PI * 5) * Math.sin(u * Math.PI) * (v === w ? 0 : .13) * Math.min(2, Math.max(v, w) - .6); }
function draw(g, W, H, c, time) {
  let i = c.steps.findLastIndex(q => q.s <= time); if (i < 0) i = 0; const s = c.steps[i], before = c.steps[i - 1] ?? { ...s, x: 0 }, u = clamp((time - s.s) / s.d), X = before.x + (s.x - before.x) * ease(u / .92), last = i === c.steps.length - 1;
  const bh = 74, by = H - bh, top = 26, bot = by - 34, L = 4, x = q => L + q * (W - L * 2), y = v => bot - (v - .5) / (c.high - .5) * (bot - top), font = (w, z, st = 100) => { g.font = `${w} ${z}px ${F}`; g.fontStretch = st < 100 ? 'semi-condensed' : 'normal'; };
  g.clearRect(0, 0, W, H); g.textBaseline = 'middle'; g.lineCap = g.lineJoin = 'round';
  if (c.hold && X >= c.end - .001) { g.fillStyle = 'rgba(38,201,122,.1)'; g.fillRect(x(c.end), 0, W - x(c.end), bot + 4); font(650, 13); g.fillStyle = P.up; g.textAlign = 'right'; g.fillText('On Raydium', W - 10, bot - 10); const k = last ? ease(u / .2) : 0; if (k) { g.save(); g.globalAlpha = k; g.translate((x(c.end) + W) / 2, bot / 2 + Math.sin(time * 3) * 3); g.scale(.6 + .4 * k, .6 + .4 * k); g.textAlign = 'center'; g.fillStyle = P.ink; font(800, Math.min(130, bot * .62)); g.fillText('?', 0, 0); g.restore(); } }
  g.strokeStyle = P.line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, bot + 4); g.lineTo(W - L, bot + 4); g.stroke();
  const B = y(c.top); g.strokeStyle = P.bond; g.lineWidth = 2; g.setLineDash([7, 6]); g.beginPath(); g.moveTo(L, B); g.lineTo(c.hold ? x(c.end) : W - L, B); g.stroke(); g.setLineDash([]); font(650, 13); g.textAlign = 'left'; g.fillStyle = P.bond; g.fillText('85 SOL: it bonds', L, B + 15);
  g.fillStyle = P.mute; font(500, 12.5); g.fillText('Launch', L, bot + 17); if (!c.hold) { g.textAlign = 'right'; g.fillText('2 hours', W - L, bot + 17); }
  const dead = !c.bonds && X >= .999, won = c.bonds && X >= c.end - .001, col = dead ? P.grey : won ? P.up : P.ink, pts = []; for (let q = 0; q < X; q += .006) pts.push([x(q), y(price(c.pts, q))]); pts.push([x(X), y(price(c.pts, X))]); const [tx, ty] = pts.at(-1);
  g.beginPath(); pts.forEach((q, n) => n ? g.lineTo(...q) : g.moveTo(...q)); g.strokeStyle = col; g.lineWidth = 2.5; g.stroke(); g.lineTo(tx, bot + 3); g.lineTo(L, bot + 3); g.closePath(); g.globalAlpha = .12; g.fillStyle = col; g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(tx, ty, 5, 0, 7); g.fillStyle = col; g.fill();
  const mark = (q, t, C, n) => { const k = i > n ? 1 : i === n ? ease(u / .18) : 0; if (!k) return; const a = x(q), b = y(price(c.pts, q)); g.globalAlpha = k; g.fillStyle = C; font(750, 12.5); const w = g.measureText(t).width + 14; const l = Math.max(L, Math.min(W - w - L, a - w / 2)); g.beginPath(); g.roundRect(l, b - 34, w, 21, 3); g.fill(); g.beginPath(); g.moveTo(a - 5, b - 13.5); g.lineTo(a + 5, b - 13.5); g.lineTo(a, b - 7); g.fill(); g.fillStyle = P.dark; g.textAlign = 'center'; g.fillText(t, l + w / 2, b - 23); g.globalAlpha = 1; };
  mark(c.xb, 'You buy', P.up, 1); if (c.sellAt) mark(c.sellAt, 'You sell', P.down, c.steps.findIndex(q => q.text.startsWith('You sell')));
  // where the money is
  const gap = 8, bw = (W - gap * 2) / 3, val = key => { const a = before[key], b = s[key]; return a + (b - a) * ease(b < a ? u / .16 : (u - .4) / .16); }, wait = s.p > .005 || before.p > .005, coins = val('c'), locked = val('l'), profit = val('p'), small = bw < 104;
  const box = (n, label, text, C) => { const a = n * (bw + gap); g.fillStyle = P.tile; g.beginPath(); g.roundRect(a, by, bw, bh, 4); g.fill(); g.fillStyle = '#0C0D0E'; g.fillRect(a, by + bh / 2 + 9, bw, 1); g.textAlign = 'center'; g.fillStyle = P.mute; font(550, small ? 12 : 13); g.fillText(label, a + bw / 2, by + 17); g.globalAlpha = text === '0' ? .4 : 1; g.fillStyle = C ?? P.ink; font(700, small ? 16.5 : 23, 80); g.fillText(text, a + bw / 2, by + 46); g.globalAlpha = 1; };
  box(0, 'Your wallet', val('w').toFixed(2) + ' SOL', last && !c.hold ? (c.net > .05 ? P.up : c.net < -.05 ? P.down : undefined) : undefined); box(1, 'Locked', locked > .004 ? locked.toFixed(2) + ' SOL' : '0', locked > .004 ? P.bond : undefined);
  if (c.hold && i >= c.steps.length - 2) box(2, c.coins + ' tokens', '~' + c.worth.toFixed(2) + ' SOL', P.up); else box(2, wait ? 'Profit waiting' : c.hold && i >= 3 ? 'Your tokens' : 'Your bag', wait ? (profit > .004 ? '+' + profit.toFixed(2) : '0') : coins > 1e6 ? fmtTok(coins) : '0', wait ? P.up : undefined);
  const spot = { wallet: [bw / 2, by + 6], locked: [bw * 1.5 + gap, by + 6], third: [bw * 2.5 + gap * 2, by + 6], chart: [tx, ty] };
  s.fly.forEach(([a, b, t], n) => { const q = (u - .06 - n * .07) / .42; if (q <= 0 || q >= 1) return; const e = ease(q), [x0, y0] = spot[a], [x1, y1] = spot[b], cx = x0 + (x1 - x0) * e, cy = y0 + (y1 - y0) * e - Math.sin(q * Math.PI) * (a === 'chart' || b === 'chart' ? 14 : 44), bad = t.startsWith('−'); font(750, 13.5); const w = g.measureText(t).width + 18, z = Math.max(w / 2, Math.min(W - w / 2, cx)); g.globalAlpha = Math.min(1, q * 6, (1 - q) * 6); g.fillStyle = bad ? P.down : P.paper; g.beginPath(); g.roundRect(z - w / 2, cy - 13, w, 26, 3); g.fill(); g.fillStyle = P.dark; g.textAlign = 'center'; g.fillText(t, z, cy + .5); g.globalAlpha = 1; });
  return i;
}
export default function Clip({ c, children }) {
  const cv = useRef(), bar = useRef(), S = useRef({ t: 0, on: false, held: false }).current, [i, setI] = useState(0), [on, setOn] = useState(false), paint = useRef(() => {});
  useEffect(() => {
    const el = cv.current, g = el.getContext('2d'); let W = 0, H = 0, id, prev = 0; S.t = 0; S.held = false; if (matchMedia('(prefers-reduced-motion: reduce)').matches) { S.held = true; S.t = c.total - .1; }
    paint.current = () => { if (W) { setI(draw(g, W, H, c, S.t)); bar.current.style.transform = `scaleX(${S.t / c.total})`; } };
    const ro = new ResizeObserver(() => { const b = el.parentElement.getBoundingClientRect(), q = Math.min(devicePixelRatio || 1, 2.5); W = b.width; H = b.height; el.width = W * q; el.height = H * q; g.setTransform(q, 0, 0, q, 0, 0); paint.current(); }); ro.observe(el.parentElement); document.fonts?.ready.then(() => paint.current());
    const frame = ms => { id = requestAnimationFrame(frame); const dt = Math.min(.1, (ms - prev) / 1000); prev = ms; if (!S.on || S.held) return; S.t = Math.min(c.total - .01, S.t + dt); paint.current(); if (S.t >= c.total - .02) { S.held = true; setOn(false); } }; id = requestAnimationFrame(frame);
    const io = new IntersectionObserver(e => { S.on = e[0].isIntersecting; setOn(S.on && !S.held); }, { threshold: .45 }); io.observe(el);
    return () => { cancelAnimationFrame(id); ro.disconnect(); io.disconnect(); };
  }, [c, S]);
  const end = S.t >= c.total - .05, tap = () => { if (S.on && !S.held) S.held = true; else { if (end) S.t = 0; S.held = false; S.on = true; } setOn(!S.held); paint.current(); };
  const jump = n => { S.t = c.steps[n].s + c.steps[n].d * .9; S.held = true; setOn(false); paint.current(); };
  return <div className="sim"><button className="screen" onClick={tap} aria-label={on ? 'Pause' : 'Play'}><canvas ref={cv} aria-hidden="true" />{!on && <span className="playbtn" aria-hidden="true"><Icon n="play" /></span>}</button><div className="seek" aria-hidden="true"><i ref={bar} /></div>
    <div className="said"><ol className="steps">{c.steps.map((q, n) => <li key={q.s} className={n === i ? 'on' : n < i ? 'past' : ''}><button onClick={() => jump(n)}>{q.text}</button></li>)}</ol>{children}</div></div>;
}
