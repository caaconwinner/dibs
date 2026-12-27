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

// Height is SOL collected, so every trade moves the line, even while the first 10 SOL sell at one fixed price.
// Full view is the rule itself: 2 hours wide, finish line on top. Live view follows the last 10 minutes.
export function Flight({ c, trades, big, mine }) {
  const ph = phase(c), [at, setAt] = useState(null), [pick, setPick] = useState(null), k = useMemo(() => curve(c.target), [c.target]);
  const near = big && (pick ?? (ph === 'open' ? 'live' : 'full')) === 'live', now = Date.now() / 1000;
  const W = big ? 860 : 300, H = big ? 470 : 130, top = big ? 58 : 8, bot = big ? 30 : 8;
  // Not memoised: the demo adds trades to the same list, so a cached path would go stale.
  const all = [{ t: c.created, r: 0 }, ...trades]; if (ph === 'open') all.push({ t: now, r: c.reserve });
  const end = all.at(-1), t1 = near ? end.t : c.created + DURATION, t0 = near ? Math.max(c.created, t1 - 600) : c.created, span = Math.max(near ? 60 : 1, (t1 - t0) * (near ? 1.05 : 1));
  const from = near ? all.findLastIndex(p => p.t <= t0) : 0, pts = all.slice(Math.max(0, from)).map(p => p.t < t0 ? { ...p, t: t0 } : p);
  let lo = 0, hi = c.target;
  if (near) { const v = pts.map(p => p.r), a = Math.min(...v), b = Math.max(...v), pad = Math.max((b - a) * .15, c.target * .012); lo = Math.max(0, a - pad); hi = b + pad; }
  const x = t => Math.min(1, Math.max(0, (t - t0) / span)) * W, y = r => H - bot - (r - lo) / (hi - lo) * (H - top - bot), goal = c.target <= hi;
  const d = pts.map((p, i) => (i ? 'H' + x(p.t).toFixed(1) + 'V' : 'M' + x(p.t).toFixed(1) + ' ') + y(p.r).toFixed(1)).join(''), dead = ph === 'failed' || ph === 'closed';
  const move = e => { const b = e.currentTarget.getBoundingClientRect(), t = t0 + (e.clientX - b.left) / b.width * span; setAt(pts.findLast(p => p.t <= t) ?? null); };
  const show = at ?? end;
  return <figure className={'flight ' + (big ? 'big ' : '') + (dead ? 'dead' : ph === 'open' ? '' : 'home')}>
    {big && <figcaption><b>{fmtSol(show.r)} SOL</b> collected <span className="muted">Market cap {k.cap(show.r).toFixed(1)} SOL</span></figcaption>}
    {big && <div className="views" role="group" aria-label="Chart range"><button aria-pressed={near} onClick={() => setPick('live')}>Last 10 min</button><button aria-pressed={!near} onClick={() => setPick('full')}>Full 2 hours</button></div>}
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Chart of SOL collected. ${fmtSol(c.reserve)} of ${fmtSol(c.target)} SOL so far.`} onPointerMove={big ? move : undefined} onPointerLeave={() => setAt(null)}>
      {big && !near && [1, 2, 3].map(i => <g key={i}><line x1={W * i / 4} x2={W * i / 4} y1={top} y2={H - bot} className="grid" /><text x={W * i / 4} y={H - 9} textAnchor="middle">{['30m', '1h', '1h 30m'][i - 1]}</text></g>)}
      {near && [.25, .5, .75].map(f => { const r = lo + (hi - lo) * f; return <g key={f}><line x1="0" x2={W} y1={y(r)} y2={y(r)} className="grid" /><text x="10" y={y(r) - 6}>{(r / 1e9).toFixed(hi - lo > 2e9 ? 1 : c.target < 2e10 ? 3 : 2)}</text></g>; })}
      {goal && <line x1="0" x2={W} y1={y(c.target)} y2={y(c.target)} className="goal" />}
      {big && goal && <text x={W - 12} y={y(c.target) + 22} textAnchor="end" className="goaltxt">Finish line: {fmtSol(c.target)} SOL</text>}
      <path d={d + `V${H - bot}H0Z`} className="area" /><path d={d} className="line" />
      {big && trades.filter(t => t.t >= t0 && mine(t)).map((t, i) => <circle key={i} cx={x(t.t)} cy={y(t.r)} r="7" className={t.buy ? 'mb' : 'ms'} />)}
      <circle cx={x(end.t)} cy={y(end.r)} r={big ? 8 : 5} className="tip" />
      {at && <g><line x1={x(at.t)} x2={x(at.t)} y1={top} y2={H - bot} className="cross" /><circle cx={x(at.t)} cy={y(at.r)} r="5" className="tip" /></g>}
    </svg></figure>;
}
// One coin in the feed: who, what, live chart, then one tap to act.
export function Post({ c, trades = [], pos }) {
  const ph = phase(c), k = curve(c.target), href = '/coin/' + c.id, up = ph === 'open' || ph === 'completed' || ph === 'migrated';
  return <article className="post"><Link href={href} tabIndex={-1} aria-hidden="true"><Face c={c} size={42} /></Link><div className="grow">
    <p className="who"><Link href={href}><b>{c.name}</b></Link> <span className="muted">{ph === 'open' ? left(c) + ' left' : words[ph]}</span></p>{c.description && <p>{c.description}</p>}
    <Link href={href} className="embed"><span className="row"><span className="grow"><b>{c.symbol}</b><span className={'chip ' + ph}>{fmtSol(c.reserve, 1)} of {fmtSol(c.target, 1)} SOL</span></span><span className="gain"><b className={up ? 'up' : 'muted'}>{k.rise(c.reserve).toFixed(2)}x</b><span className="muted">since launch</span></span></span>
      {trades.length > 0 ? <Flight c={c} trades={trades} /> : <span className="fill"><i style={{ width: c.reserve / c.target * 100 + '%' }} /></span>}</Link>
    <div className="row acts"><span className="grow muted">{pos ? pos.owed >= 0 ? <><b>{fmtSol(pos.owed)} SOL</b> locked</> : <><b>{fmtSol(-pos.owed)} SOL</b> pending profit</> : `Market cap ${k.cap(c.reserve).toFixed(0)} SOL`}</span>{ph === 'open' ? <>{pos?.tokens > 0 && <Link href={href + '?side=sell'} className="btn sell">Sell</Link>}<Link href={href} className="btn">Buy</Link></> : <Link href={href} className="btn soft">See result</Link>}</div></div></article>;
}
