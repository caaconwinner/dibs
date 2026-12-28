'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/app';
import { curve, phase, DURATION, fmtSol, fmtUsd } from '@/lib/curve';
const hue = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const tints = [['#FFD23F', '#7A2E00'], ['#F2654B', '#fff'], ['#1C7C54', '#fff'], ['#FFF', '#12335B'], ['#12335B', '#FFD23F'], ['#F7A9C4', '#5B1230']];
export function Face({ c, size = 56 }) {
  const [bad, setBad] = useState(null); // a logo that will not load falls back to the letters
  if (c.image && bad !== c.image) return <img className="face" src={c.image} alt="" onError={() => setBad(c.image)} referrerPolicy="no-referrer" width={size} height={size} style={{ width: size, height: size }} />;
  const [bg, fg] = tints[hue(c.symbol) % tints.length];
  return <span className="face" aria-hidden="true" style={{ width: size, height: size, background: bg, color: fg, fontSize: size * .42 }}>{c.symbol.slice(0, 2)}</span>;
}
export const left = c => { const s = Math.max(0, Math.round(c.created + DURATION - Date.now() / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : m ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`; };
export const words = { open: 'Live', completed: 'Migrating', migrated: 'Migrated', failed: "Didn't migrate", closed: 'Closed by admin' };

// Small chart for the feed: 2 hours wide, finish line on top. The line has to touch the top before the right edge.
export function Flight({ c, trades }) {
  const k = curve(c.target), lo = .55, y0 = r => (k.rise(r) - lo) / (k.top - lo); // market cap, from just under the opening price up to migration
  const ph = phase(c), W = 520, H = 170, top = 12, bot = 4, end = ph === 'open' ? Date.now() / 1000 : ph === 'failed' || ph === 'closed' ? c.created + DURATION : trades.at(-1)?.t ?? c.created, dead = ph === 'failed' || ph === 'closed';
  const x = t => Math.min(1, Math.max(0, (t - c.created) / DURATION)) * W, y = r => H - bot - y0(r) * (H - top - bot), N = 64, pts = [[0, y(0)]]; let i = 0, r = 0;
  for (let n = 1; n <= N; n++) { const t = c.created + DURATION * n / N; if (t >= end) break; while (i < trades.length && trades[i].t <= t) r = trades[i++].r; pts.push([x(t), y(r)]); }
  pts.push([x(end), y(c.reserve)]);
  const d = pts.map((p, n) => { if (!n) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`; const q = pts[n - 1], h = (p[0] - q[0]) / 2; return `C${(q[0] + h).toFixed(1)} ${q[1].toFixed(1)} ${(p[0] - h).toFixed(1)} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }).join(''), tip = pts.at(-1), id = 'f' + c.id;
  return <figure className={'flight ' + (dead ? 'dead' : ph === 'open' ? '' : 'home')}><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Market cap chart. ${fmtSol(c.reserve)} of ${fmtSol(c.target)} SOL so far.`}>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".42" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
    {[.25, .5, .75].map(f => <line key={f} x1={W * f} x2={W * f} y1={top} y2={H} className="grid" />)}<line x1="0" x2={W} y1={top} y2={top} className="goal" />
    <path d={d + `V${H}H0Z`} fill={`url(#${id})`} /><path d={d} className="line" />
    <circle cx={Math.min(tip[0], W - 9)} cy={tip[1]} r="13" className="halo" /><circle cx={Math.min(tip[0], W - 9)} cy={tip[1]} r="6.5" className="tip" /></svg></figure>;
}
// One coin in the feed: who, what, live chart, then one tap to act.
export function Post({ c, trades = [], pos }) {
  const { usd } = useApp(), ph = phase(c), k = curve(c.target), cap = k.cap(c.reserve), href = '/coin/' + c.id, up = ph === 'open' || ph === 'completed' || ph === 'migrated';
  return <article className="post"><Link href={href} tabIndex={-1} aria-hidden="true"><Face c={c} size={42} /></Link><div className="grow">
    <p className="who"><Link href={href}><b>{c.name}</b></Link> <span className="muted">{ph === 'open' ? left(c) + ' left' : words[ph]}</span></p>{c.description && <p>{c.description}</p>}
    <Link href={href} className="embed"><span className="row"><span className="grow"><b>{c.symbol}</b><span className={'chip ' + ph}>{fmtSol(c.reserve, 1)} of {fmtSol(c.target, 1)} SOL</span></span><span className="gain"><b className={up ? 'up' : 'muted'}>{k.rise(c.reserve).toFixed(2)}x</b><span className="muted">since launch</span></span></span>
      {trades.length > 0 ? <Flight c={c} trades={trades} /> : <span className="fill"><i style={{ width: c.reserve / c.target * 100 + '%' }} /></span>}</Link>
    <div className="row acts"><span className="grow muted">{pos ? pos.owed >= 0 ? <><b>{fmtSol(pos.owed)} SOL</b> locked</> : <><b>{fmtSol(-pos.owed)} SOL</b> pending profit</> : usd ? <>Market cap <b>{fmtUsd(cap * usd)}</b> ({cap.toFixed(0)} SOL)</> : `Market cap ${cap.toFixed(0)} SOL`}</span>{ph === 'open' ? <>{pos?.tokens > 0 && <Link href={href + '?side=sell'} className="btn sell">Sell</Link>}<Link href={href} className="btn">Buy</Link></> : <Link href={href} className="btn soft">See result</Link>}</div></div></article>;
}
