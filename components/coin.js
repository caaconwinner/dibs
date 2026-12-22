'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { curve, phase, DURATION, fmtSol } from '@/lib/curve';
const hue = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const tints = [['#FFD23F', '#7A2E00'], ['#F2654B', '#fff'], ['#1C7C54', '#fff'], ['#FFF', '#12335B'], ['#12335B', '#FFD23F'], ['#F7A9C4', '#5B1230']];
export function Face({ c, size = 56 }) {
  if (c.image) return <img className="face" src={c.image} alt="" width={size} height={size} style={{ width: size, height: size }} />;
  const [bg, fg] = tints[hue(c.symbol) % tints.length];
  return <span className="face" aria-hidden="true" style={{ width: size, height: size, background: bg, color: fg, fontSize: size * .42 }}>{c.symbol.slice(0, 2)}</span>;
}
export const left = c => { const s = Math.max(0, Math.round(c.created + DURATION - Date.now() / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : m ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`; };
export const words = { open: 'Live', completed: 'Migrating', migrated: 'Migrated', failed: "Didn't migrate", closed: 'Closed by admin' };

// The box is the rule: 2 hours wide, finish line on top. The line has to touch the top before the right edge.
export function Flight({ c, trades, big, mine }) {
  const W = big ? 860 : 300, H = big ? 470 : 130, top = big ? 34 : 8, bot = big ? 30 : 8, k = useMemo(() => curve(c.target), [c.target]), ph = phase(c), [at, setAt] = useState(null), [zoom, setZoom] = useState(false);
  const hi = zoom ? Math.max(1.02, ...trades.map(t => k.rise(t.r))) * 1.03 : k.top, span = zoom ? Math.max(120, (ph === 'open' ? Date.now() / 1000 : trades.at(-1)?.t ?? c.created) - c.created) * 1.04 : DURATION;
  const x = t => Math.min(1, Math.max(0, (t - c.created) / span)) * W, y = r => H - bot - (k.rise(r) - 1) / (hi - 1) * (H - top - bot);
  const pts = useMemo(() => { const l = [{ t: c.created, r: 0 }, ...trades]; if (ph === 'open') l.push({ t: Date.now() / 1000, r: c.reserve }); return l; }, [trades, c, ph]);
  const d = pts.map((p, i) => (i ? 'H' + x(p.t).toFixed(1) + 'V' : 'M' + x(p.t).toFixed(1) + ' ') + y(p.r).toFixed(1)).join(''), end = pts.at(-1), dead = ph === 'failed' || ph === 'closed';
  const move = e => { const b = e.currentTarget.getBoundingClientRect(), t = c.created + (e.clientX - b.left) / b.width * span; setAt(pts.findLast(p => p.t <= t) ?? null); };
  return <figure className={'flight ' + (big ? 'big ' : '') + (dead ? 'dead' : ph === 'open' ? '' : 'home')}>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Price chart. ${fmtSol(c.reserve)} of ${fmtSol(c.target)} SOL collected.`} onPointerMove={big ? move : undefined} onPointerLeave={() => setAt(null)}>
      {big && !zoom && [1, 2, 3].map(i => <g key={i}><line x1={W * i / 4} x2={W * i / 4} y1={top} y2={H - bot} className="grid" /><text x={W * i / 4} y={H - 9} textAnchor="middle">{['30m', '1h', '1h 30m'][i - 1]}</text></g>)}
      {!zoom && <line x1="0" x2={W} y1={top} y2={top} className="goal" />}
      {big && !zoom && <text x="12" y={top - 11} className="goaltxt">Finish line: {fmtSol(c.target)} SOL collected</text>}
      <path d={d + `V${H - bot}H0Z`} className="area" /><path d={d} className="line" />
      {big && trades.filter(t => mine(t)).map((t, i) => <circle key={i} cx={x(t.t)} cy={y(t.r)} r="6" className={t.buy ? 'mb' : 'ms'} />)}
      <circle cx={x(end.t)} cy={y(end.r)} r={big ? 8 : 5} className="tip" />
      {at && <g><line x1={x(at.t)} x2={x(at.t)} y1={top} y2={H - bot} className="cross" /><circle cx={x(at.t)} cy={y(at.r)} r="5" className="tip" /></g>}
    </svg>{big && <button className="zoom" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? 'Show full 2 hours' : 'Zoom in'}</button>}{big && <figcaption>{at ? `Market cap ${fmtSol(k.cap(at.r), 1).replace(/,/g, '')} SOL` : ''}</figcaption>}</figure>;
}
// One coin in the feed: who, what, live chart, then one tap to act.
export function Post({ c, trades = [], pos }) {
  const ph = phase(c), k = curve(c.target), href = '/coin/' + c.id, up = ph === 'open' || ph === 'completed' || ph === 'migrated';
  return <article className="post"><Link href={href} tabIndex={-1} aria-hidden="true"><Face c={c} size={42} /></Link><div className="grow">
    <p className="who"><Link href={href}><b>{c.name}</b></Link> <span className="muted">{ph === 'open' ? left(c) + ' left' : words[ph]}</span></p>{c.description && <p>{c.description}</p>}
    <Link href={href} className="embed"><span className="row"><span className="grow"><b>{c.symbol}</b><span className={'chip ' + ph}>{fmtSol(c.reserve, 1)} of {fmtSol(c.target, 1)} SOL</span></span><span className="gain"><b className={up ? 'up' : 'muted'}>{k.rise(c.reserve).toFixed(2)}x</b><span className="muted">since launch</span></span></span>
      {trades.length > 0 ? <Flight c={c} trades={trades} /> : <span className="fill"><i style={{ width: c.reserve / c.target * 100 + '%' }} /></span>}</Link>
    <div className="row acts"><span className="grow muted">{pos ? pos.owed >= 0 ? <><b>{fmtSol(pos.owed)} SOL</b> locked</> : <><b>{fmtSol(-pos.owed)} SOL</b> pending profit</> : `Market cap ${k.cap(c.reserve).toFixed(0)} SOL`}</span>{ph === 'open' ? <Link href={href} className="btn">{pos ? 'Trade' : 'Buy'}</Link> : <Link href={href} className="btn soft">See result</Link>}</div></div></article>;
}
