'use client';
import { useMemo, useState } from 'react';
import { curve, phase, DURATION, SOL, fmtSol } from '@/lib/curve';
const hue = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), tints = ['#E8B64C', '#D9D4C5', '#7FB8A4', '#C98A8A', '#A9B26B', '#8EA3C4'];
export function Face({ c, size = 40 }) {
  const [bad, setBad] = useState(null), st = { width: size, height: size }; // a logo that will not load falls back to letters
  if (c.image && bad !== c.image) return <img className="face" src={c.image} alt="" onError={() => setBad(c.image)} referrerPolicy="no-referrer" width={size} height={size} style={st} />;
  return <span className="face" aria-hidden="true" style={{ ...st, background: tints[hue(c.symbol) % tints.length], fontSize: size * .4 }}>{c.symbol.slice(0, 2)}</span>;
}
export const secsLeft = c => Math.max(0, Math.round(c.created + DURATION - Date.now() / 1000));
const two = n => String(n).padStart(2, '0');
// 1:42 h while there is time, 09:58 min when it gets close
export const clock = s => s >= 600 ? { t: `${Math.floor(s / 3600)}:${two(Math.floor(s % 3600 / 60))}`, u: 'h' } : { t: `${two(Math.floor(s / 60))}:${two(s % 60)}`, u: 'min' };
export const long = s => `${Math.floor(s / 3600)}:${two(Math.floor(s % 3600 / 60))}:${two(s % 60)}`;
export const lasted = s => { const m = Math.max(1, Math.round(s / 60)); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };
export const ago = t => { const s = Math.max(0, Date.now() / 1000 - t); return s < 60 ? `${s | 0}s` : s < 3600 ? `${s / 60 | 0}m` : `${s / 3600 | 0}h`; };
// one word for where a coin stands
export function status(c) {
  const p = phase(c), f = c.reserve / c.target, s = secsLeft(c), age = Date.now() / 1000 - c.created;
  if (p === 'migrated' || p === 'completed') return { k: 'bonded', w: p === 'completed' ? 'Bonding' : 'Bonded' };
  if (p === 'failed') return { k: 'refund', w: 'Refunded' }; if (p === 'closed') return { k: 'refund', w: 'Closed' };
  if (f >= .65) return { k: 'hot', w: 'Nearly there' }; if (s < 900) return { k: 'last', w: 'Last call' }; if (age < 900) return { k: 'new', w: 'New' }; return { k: 'open', w: 'Open' };
}
export const Status = ({ c }) => { const s = status(c); return <span className={'status ' + s.k}>{s.w}</span>; };
export function Fill({ c, words }) { const f = Math.min(1, c.reserve / c.target); return <span className="fillbar"><span className="num"><b>{fmtSol(c.reserve, 1)}</b> <span className="mute">of {fmtSol(c.target, 0)} SOL{words}</span></span><span className="track"><i style={{ width: f * 100 + '%' }} /></span></span>; }
// Two hours wide, bond line at the top.
export function Spark({ c, trades, w = 150, h = 40 }) {
  const end = phase(c) === 'open' ? 0 : c.completed || c.created + DURATION, n = trades.length;
  const d = useMemo(() => { const k = curve(c.target), y = r => h - 2 - (k.rise(r) - .6) / (k.top - .6) * (h - 6), x = t => Math.min(1, (t - c.created) / DURATION) * w, N = 60, stop = end || Date.now() / 1000; let i = 0, r = 0, s = `M0 ${y(0).toFixed(1)}`, lx = 0;
    for (let j = 1; j <= N; j++) { const t = c.created + DURATION * j / N; if (t > stop) break; while (i < n && trades[i].t <= t) r = trades[i++].r; s += `L${(lx = x(t)).toFixed(1)} ${y(r).toFixed(1)}`; } const ex = x(stop); if (ex > lx) s += `L${ex.toFixed(1)} ${y(c.reserve).toFixed(1)}`; return { s, x: ex, y: y(c.reserve) }; }, [c.id, c.created, c.reserve, end, n, w, h]); // eslint-disable-line
  const s = status(c).k; return <svg className={'spark ' + s} viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true"><line x1="0" x2={w} y1="4" y2="4" className="bond" /><path d={d.s + `V${h}H0Z`} className="area" /><path d={d.s} className="line" /><circle cx={Math.min(d.x, w - 3)} cy={d.y} r="2.6" /></svg>;
}
const P = { live: 'M4 6h16M4 12h16M4 18h10', bonded: 'M5 12.5l4.5 4.5L19 7.5', launch: 'M12 5v14M5 12h14', how: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.5 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.7M12 16.6v.1', wallet: 'M4 7h15v12H4zM4 7l11-3v3M15.5 13h.1', back: 'M15 5l-7 7 7 7', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l4 4', play: 'M8 5v14l11-7z', pause: 'M8 5v14M16 5v14' };
export const Icon = ({ n }) => <svg viewBox="0 0 24 24" className="ico" aria-hidden="true"><path d={P[n]} /></svg>;

// A win or a loss in SOL. Less than the last digit shown counts as even.
export function Gain({ v, d = 2, bare }) { const n = Math.abs(v / 1e9), z = n < .5 / 10 ** d, t = n.toLocaleString('en-US', { maximumFractionDigits: d }); return <b className={'num ' + (z ? '' : v > 0 ? 'up' : 'down')}>{z ? '' : v > 0 ? '+' : '−'}{z ? 0 : t}{bare ? '' : ' SOL'}</b>; }

// DIBS the way people write it on cardboard: by hand, with a fat marker.
const strokes = ['M31 20C27 58 27 100 31 140', 'M15 27C70 10 116 40 113 80C110 124 64 146 18 136', 'M154 22C150 60 151 100 156 139', 'M203 20C198 60 199 100 203 141', 'M188 27C230 8 264 25 259 52C255 74 228 79 203 79', 'M203 79C250 70 278 90 273 114C268 141 224 148 187 137', 'M378 41C360 12 313 15 313 47C313 77 378 74 380 108C381 147 322 151 303 117'];
export const Mark = ({ className = '' }) => <svg viewBox="0 2 396 156" className={'mark ' + className} role="img" aria-label="Dibs">{strokes.map((d, i) => <path key={i} d={d} />)}</svg>;
// The cardboard tag on every coin you are in.
export const Tag = () => <span className="tag" title="You are in this one"><Mark /></span>;
