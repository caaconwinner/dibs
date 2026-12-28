'use client';
import { useEffect, useRef, useState } from 'react';
import { fmtTok } from '@/lib/curve';
const FONT = '"Plus Jakarta Sans Variable",system-ui,sans-serif', D = 'M9 4h9c12 0 19 6.5 19 16s-7 16-19 16H9c-3.5 0-5-1.5-5-5V9c0-3.5 1.5-5 5-5Z';
const LIGHT = { ink: '#0F2A4A', mute: '#4A6482', line: '#CFE3F5', box: '#E4F1FD', blue: '#2B7FD4', up: '#12935F', down: '#E04A33', grey: '#8398AF', body: '#0F2A4A', eye: '#fff', tint: 'rgba(18,147,95,.10)', card: '#fff' };
const DARK = { ink: '#EAF3FC', mute: '#9BB3CC', line: '#23394F', box: '#1B3049', blue: '#4C9FEA', up: '#2FBF86', down: '#F2614B', grey: '#7F95AD', body: '#BFE0FF', eye: '#0E1C2C', tint: 'rgba(47,191,134,.12)', card: '#0E1C2C' };
const clamp = x => Math.max(0, Math.min(1, x)), ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
// price between the fixed points, with a little life in it that is always zero at the points themselves
function price(pts, x) { let i = 1; while (i < pts.length - 1 && pts[i][0] < x) i++; const [a, v] = pts[i - 1], [b, w] = pts[i], u = clamp((x - a) / (b - a)); return v + (w - v) * ease(u) + Math.sin(u * Math.PI * 5) * Math.sin(u * Math.PI) * (v === w ? 0 : .13) * Math.min(2, Math.max(v, w) - .6); }
export function draw(g, W, H, c, time, P) {
  let i = c.steps.findLastIndex(q => q.s <= time); if (i < 0) i = 0; const s = c.steps[i], before = c.steps[i - 1] ?? { ...s, x: 0 }, u = clamp((time - s.s) / s.d), X = before.x + (s.x - before.x) * ease(u / .92);
  const pad = 12, bh = 62, by = H - bh - pad, top = 40, bot = by - 26, L = 16, R = W - 16, x = q => L + q * (R - L), y = v => bot - (v - .5) / (c.high - .5) * (bot - top), last = i === c.steps.length - 1;
  g.clearRect(0, 0, W, H); g.textBaseline = 'middle'; g.lineCap = g.lineJoin = 'round';
  // after migration the coin lives on Raydium
  if (c.hold && X >= c.end - .001) { g.fillStyle = P.tint; g.fillRect(x(c.end), 4, R - x(c.end), bot); g.fillStyle = P.up; g.font = `700 12.5px ${FONT}`; g.textAlign = 'right'; g.fillText('On Raydium', R - 8, bot - 8); const k = last ? ease(u / .2) : 0, m = (x(c.end) + R) / 2, h = (4 + bot) / 2; if (k) { g.save(); g.globalAlpha = k; g.translate(m, h - 6 + Math.sin(time * 3) * 3); g.scale(.6 + .4 * k, .6 + .4 * k); g.textAlign = 'center'; g.fillStyle = P.ink; g.font = `800 ${Math.min(130, (bot - 4) * .72)}px ${FONT}`; g.fillText('?', 0, 0); g.restore(); } }
  g.strokeStyle = P.line; g.lineWidth = 1.5; g.beginPath(); g.moveTo(L, bot + 4); g.lineTo(R, bot + 4); g.stroke();
  const F = y(c.top); g.strokeStyle = P.ink; g.lineWidth = 2; g.setLineDash([7, 6]); g.beginPath(); g.moveTo(L, F); g.lineTo(c.hold ? x(c.end) : R, F); g.stroke(); g.setLineDash([]); g.font = `700 12.5px ${FONT}`; g.textAlign = 'left'; g.fillStyle = P.ink; g.fillText('85 SOL: it migrates', L, F + 14);
  g.fillStyle = P.mute; g.font = `600 12px ${FONT}`; g.fillText('Start', L, bot + 15); if (!c.hold) { g.textAlign = 'right'; g.fillText('2 hours', R, bot + 15); }
  // price line
  const dead = !c.migrates && X >= .999, won = c.migrates && X >= c.end - .001, col = dead ? P.grey : won ? P.up : P.blue, pts = []; for (let q = 0; q < X; q += .006) pts.push([x(q), y(price(c.pts, q))]); pts.push([x(X), y(price(c.pts, X))]); const [tx, ty] = pts.at(-1);
  g.beginPath(); pts.forEach((q, n) => n ? g.lineTo(...q) : g.moveTo(...q)); g.strokeStyle = col; g.lineWidth = 3; g.stroke(); g.lineTo(tx, bot + 3); g.lineTo(L, bot + 3); g.closePath(); const f = g.createLinearGradient(0, top, 0, bot); f.addColorStop(0, col + '55'); f.addColorStop(1, col + '08'); g.fillStyle = f; g.fill();
  const mark = (q, t, C, n) => { const k = i > n ? 1 : i === n ? ease(u / .18) : 0; if (!k) return; const a = x(q), b = y(price(c.pts, q)); g.globalAlpha = k; g.beginPath(); g.arc(a, b, 11 * k, 0, 7); g.fillStyle = C; g.fill(); g.lineWidth = 2.5; g.strokeStyle = P.card; g.stroke(); g.fillStyle = '#fff'; g.font = `800 12px ${FONT}`; g.textAlign = 'center'; g.fillText(t, a, b + .5); g.globalAlpha = 1; };
  // the D, happy or sad
  const sad = dead || (!c.hold && i >= c.steps.length - 2 && c.net < -.05) || (s.x > before.x && price(c.pts, s.x) < price(c.pts, before.x)), glad = !sad && !(c.hold && last) && (won || (i > 1 && price(c.pts, s.x) > price(c.pts, before.x) + .05)), sc = .8; g.save(); g.translate(Math.min(tx, R - 14), ty - 15); g.rotate(glad ? -.16 : sad ? .16 : 0); g.scale(sc, sc); g.translate(-20.5, -36); g.fillStyle = dead ? P.grey : P.body; g.fill(new Path2D(D)); g.strokeStyle = g.fillStyle = P.eye; g.lineWidth = 2.2; for (const E of [17, 27]) { g.beginPath(); if (glad) { g.arc(E, 18.5, 2.8, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); } else { g.arc(E, 18, 2.6, 0, 7); g.fill(); } } if (sad) { g.beginPath(); g.arc(22, 27.5, 2.8, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); } g.restore();
  mark(c.xb, 'B', P.up, 1); if (c.sellAt) mark(c.sellAt, 'S', P.down, c.steps.findIndex(q => q.text.startsWith('You sell')));
  // three places money can be
  const gap = 8, bw = (W - pad * 2 - gap * 2) / 3, val = key => { const a = before[key], b = s[key]; return a + (b - a) * ease(b < a ? u / .16 : (u - .4) / .16); }, wait = s.p > .005 || before.p > .005, coins = val('c'), locked = val('l'), profit = val('p');
  const box = (n, label, text, on, C) => { const a = pad + n * (bw + gap); g.fillStyle = P.box; g.beginPath(); g.roundRect(a, by, bw, bh, 14); g.fill(); if (on) { g.strokeStyle = C ?? P.blue; g.lineWidth = 2; g.stroke(); } g.textAlign = 'center'; g.fillStyle = P.mute; g.font = `600 12.5px ${FONT}`; g.fillText(label, a + bw / 2, by + 18); g.fillStyle = C ?? P.ink; g.globalAlpha = text === '0' ? .45 : 1; g.font = `800 ${bw < 88 ? 14 : W < 420 ? 17 : 20}px ${FONT}`; g.fillText(text, a + bw / 2, by + 41); g.globalAlpha = 1; };
  const moved = key => Math.abs(s[key] - before[key]) > .004 && u < .85, wal = val('w');
  box(0, 'Your wallet', wal.toFixed(2) + ' SOL', moved('w') || (last && !c.hold), last && !c.hold ? (c.net > .05 ? P.up : c.net < -.05 ? P.down : undefined) : undefined);
  box(1, 'Locked', locked > .004 ? locked.toFixed(2) + ' SOL' : '0', moved('l'));
  if (c.hold && i >= c.steps.length - 2) box(2, c.coins + ' tokens', '~' + c.worth.toFixed(2) + ' SOL', true); else box(2, wait ? 'Profit waiting' : c.hold && i >= 3 ? 'Your tokens' : 'Your bag', wait ? (profit > .004 ? '+' + profit.toFixed(2) : '0') : coins > 1e6 ? fmtTok(coins) : '0', moved(wait ? 'p' : 'c'));
  // money on the move
  const spot = { wallet: [pad + bw / 2, by + 8], locked: [pad + bw * 1.5 + gap, by + 8], third: [pad + bw * 2.5 + gap * 2, by + 8], chart: [tx, ty] };
  s.fly.forEach(([a, b, t], n) => { const q = (u - .06 - n * .07) / .42; if (q <= 0 || q >= 1) return; const e = ease(q), [x0, y0] = spot[a], [x1, y1] = spot[b], cx = x0 + (x1 - x0) * e, cy = y0 + (y1 - y0) * e - Math.sin(q * Math.PI) * (a === 'chart' || b === 'chart' ? 14 : 46); g.font = `800 13px ${FONT}`; const w = g.measureText(t).width + 20, z = Math.max(4 + w / 2, Math.min(W - 4 - w / 2, cx)), al = Math.min(1, q * 6, (1 - q) * 6); g.globalAlpha = al; g.fillStyle = t.startsWith('−') ? P.down : '#FFD23F'; g.beginPath(); g.roundRect(z - w / 2, cy - 14, w, 28, 14); g.fill(); g.fillStyle = t.startsWith('−') ? '#fff' : '#0F2A4A'; g.textAlign = 'center'; g.fillText(t, z, cy + .5); g.globalAlpha = 1; });
  return i;
}
const seen = new Map(); // clips on screen: only the one nearest the middle plays
let raf = 0; const pick = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { let best = null, d = 1e9; for (const [el, f] of seen) { const b = el.getBoundingClientRect(), q = Math.abs(b.top + b.height / 2 - innerHeight * .45); if (q < d) { d = q; best = f; } } for (const f of seen.values()) f(f === best); }); };
export default function Clip({ c }) {
  const cv = useRef(), box = useRef(), st = useRef({ t: 0, on: false, held: false }), [i, setI] = useState(0), [on, setOn] = useState(false);
  useEffect(() => {
    const el = cv.current, g = el.getContext('2d'), S = st.current; let W = 0, H = 0, id, prev = 0, theme = ''; if (matchMedia('(prefers-reduced-motion: reduce)').matches) { S.held = true; S.t = c.total - .1; }
    const bar = box.current.querySelector('.seek i'), paint = () => { if (W) { setI(draw(g, W, H, c, S.t, theme === 'dark' ? DARK : LIGHT)); bar.style.width = S.t / c.total * 100 + '%'; } };
    const size = () => { const b = el.parentElement.getBoundingClientRect(), q = Math.min(devicePixelRatio || 1, 2.5); W = b.width; H = b.height; el.width = W * q; el.height = H * q; g.setTransform(q, 0, 0, q, 0, 0); paint(); };
    const ro = new ResizeObserver(size); ro.observe(el.parentElement);
    const frame = ms => { id = requestAnimationFrame(frame); const dt = Math.min(.1, (ms - prev) / 1000), now = document.documentElement.dataset.theme; prev = ms; const go = S.on && !S.held; if (!go && now === theme) return; theme = now; if (go) S.t = (S.t + dt) % c.total; paint(); };
    id = requestAnimationFrame(frame); document.fonts?.ready.then(paint);
    const turn = v => { if (S.on !== v) { S.on = v; setOn(v && !S.held); } };
    const io = new IntersectionObserver(e => { e[0].isIntersecting ? seen.set(el, turn) : (seen.delete(el), turn(false)); pick(); }, { threshold: .5 }); io.observe(el); addEventListener('scroll', pick, { passive: true });
    return () => { cancelAnimationFrame(id); ro.disconnect(); io.disconnect(); seen.delete(el); removeEventListener('scroll', pick); };
  }, [c]);
  const tap = () => { const S = st.current; if (S.on && !S.held) { S.held = true; setOn(false); return; } S.held = false; for (const f of seen.values()) f(false); S.on = true; setOn(true); };
  const jump = e => { const b = e.currentTarget.getBoundingClientRect(); st.current.t = clamp((e.clientX - b.left) / b.width) * (c.total - .05); if (!st.current.on || st.current.held) setI(draw(cv.current.getContext('2d'), cv.current.parentElement.clientWidth, cv.current.parentElement.clientHeight, c, st.current.t, document.documentElement.dataset.theme === 'dark' ? DARK : LIGHT)); box.current.querySelector('.seek i').style.width = st.current.t / c.total * 100 + '%'; };
  const net = c.net, tone = c.hold ? '' : net > .05 ? 'up' : net < -.05 ? 'down' : 'muted';
  return <article className="clip" id={c.id} ref={box}><header className="row"><h3 className="grow">{c.title}</h3><b className={tone}>{c.hold ? 'You get the tokens' : `${net < 0 ? '−' : '+'}${Math.abs(net).toFixed(2)} SOL`}</b></header>
    <button className="screen" onClick={tap} aria-label={(on ? 'Pause' : 'Play') + ': ' + c.title}><canvas ref={cv} aria-hidden="true" />{!on && <span className="playbtn" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" /></svg></span>}</button>
    <div className="seek" onClick={jump} aria-hidden="true"><span><i /></span></div>
    <p className="cap" aria-hidden="true">{c.steps[i].text}</p><ol className="sr">{c.steps.map(q => <li key={q.s}>{q.text}</li>)}</ol><p className="muted small">{c.note}</p></article>;
}
