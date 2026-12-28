'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useApp, useDemo, api, useTick } from './app';
import { Face, Fill, Icon, Tag, secsLeft, clock, ago, lasted } from './ui';
import { useTrade } from './trade';
import { curve, phase, fmtSol, fmtTok, fmtUsd, SOL } from '@/lib/curve';
import { change, volume, holders } from '@/lib/stats';
export function useCoins() { // the same list for the demo and the real thing
  const a = useApp(), d = useDemo(), [list, setList] = useState(null), [err, setErr] = useState(null);
  useEffect(() => { if (!a.live) return; const f = () => { if (!document.hidden) api('coins').then(x => { setList(x); setErr(null); }).catch(e => setErr(e.message)); }; f(); const i = setInterval(f, 5000); return () => clearInterval(i); }, [a.live]);
  const pos = a.live ? Object.fromEntries((a.mine?.positions ?? []).map(p => [p.coin, p])) : d?.pos ?? {}; return { coins: a.live ? list : d?.coins, err, pos };
}
export const Cap = ({ c, usd }) => { const cap = curve(c.target).cap(c.reserve), t = usd ? fmtUsd(cap * usd) : `${cap.toFixed(0)} SOL`; return <b className="num">{t}</b>; };
export const Delta = ({ v }) => v === null ? <span className="mute">–</span> : <span className={'num ' + (v >= 0 ? 'up' : 'down')}>{v >= 0 ? '+' : '−'}{Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)}%</span>;
const sorts = { fill: ['SOL collected', c => -c.reserve], time: ['Time left', c => secsLeft(c)], chg: ['5 min change', c => -(change(c, c.trades) ?? -1e9)], vol: ['Volume', c => -volume(c.trades)], age: ['Newest', c => -c.created] };
export function Board() {
  const { coins, err, pos } = useCoins(), a = useApp(), [lane, setLane] = useState('late'), [sort, setSort] = useState('fill'), [find, setFind] = useState(''), [quick, setQuick] = useState('0.5'); useTick(1000);
  useEffect(() => { try { setQuick(localStorage.getItem('dibs-quick') || '0.5'); } catch {} }, []);
  const word = find.trim().toLowerCase(), hit = c => !word || (c.name + ' ' + c.symbol).toLowerCase().includes(word), live = (coins ?? []).filter(c => phase(c) === 'open'), beat = Math.floor(Date.now() / 12000), seen = live.map(c => c.id).join();
  const order = useMemo(() => [...live].sort((x, y) => sorts[sort][1](x) - sorts[sort][1](y)).map(c => c.id), [beat, sort, seen]); // eslint-disable-line -- rows only change places every 12 seconds
  const open = order.map(id => live.find(c => c.id === id)).filter(c => c && hit(c)), over = f => (coins ?? []).filter(c => f.includes(phase(c)) && hit(c)).sort((x, y) => y.completed - x.completed), won = over(['migrated', 'completed']), back = over(['failed', 'closed']);
  const fresh = open.filter(c => secsLeft(c) > 3600), late = open.filter(c => secsLeft(c) <= 3600), row = c => <Row key={c.id} c={c} usd={a.usd} quick={quick} held={pos[c.id]?.tokens ?? 0} />, none = t => <p className="empty">{!coins ? err ?? 'Loading…' : word ? 'No coin with that name here.' : t}</p>;
  const signs = [['fresh', 'First hour', fresh.length], ['late', 'Last hour', late.length], ['done', 'Finished', won.length + back.length]];
  return <section className="street" aria-label="Coins"><div className="kit">
      <label className="find"><Icon n="search" /><span className="sr">Find a coin</span><input value={find} onChange={e => setFind(e.target.value)} placeholder="Find a coin" /></label>
      <label className="pickone"><span>Sort by</span><select value={sort} onChange={e => setSort(e.target.value)}>{Object.entries(sorts).map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <label className="qb"><span>Quick buy</span><input inputMode="decimal" value={quick} onChange={e => { setQuick(e.target.value); try { localStorage.setItem('dibs-quick', e.target.value); } catch {} }} /><i>SOL</i></label></div>
    <div className="lanepick" role="group" aria-label="Show">{signs.map(([k, t, n]) => <button key={k} className={'sign ' + k} aria-pressed={lane === k} onClick={() => setLane(k)}>{t}<span className="num">{n}</span></button>)}</div>
    <div className={'lanes at-' + lane}>
      <section className="lane fresh"><header><h2 className="sign">First hour</h2><p>More than 1 h left</p></header>{fresh.length ? fresh.map(row) : none(<>No new coins. <Link href="/launch">Launch one</Link></>)}</section>
      <section className="lane late"><header><h2 className="sign red">Last hour</h2><p>Bond soon or go home</p></header>{late.length ? late.map(row) : none('Nothing in its last hour.')}</section>
      <section className="lane done"><header><h2 className="sign">Bonded</h2><p>Holders got the tokens</p></header>{won.length ? won.map(c => <Past key={c.id} c={c} usd={a.usd} p={pos[c.id]} />) : none('Nothing has bonded yet.')}
        <header className="second"><h2 className="sign red">Didn’t bond</h2><p>Buyers got their SOL back</p></header>{back.length ? back.map(c => <Past key={c.id} c={c} usd={a.usd} p={pos[c.id]} dead />) : none('No refunds yet.')}</section></div></section>;
}
export function Row({ c, usd, quick, held, still }) {
  const s = still ? 7200 : secsLeft(c), k = clock(s), href = '/coin/' + c.id, tr = c.trades, last = tr?.at(-1), { busy, buy } = useTrade(c, held), was = useRef(c.reserve), dir = c.reserve >= was.current ? 'u' : 'd', n = useMemo(() => tr ? holders(tr).length : 0, [tr?.length, c.id]); // eslint-disable-line
  useEffect(() => { was.current = c.reserve; });
  return <article className="bay"><span className="pic"><Face c={c} size={64} />{held > 0 && <Tag />}</span>
    <div className="info"><h3>{still ? c.symbol : <Link href={href}>{c.symbol}</Link>}<span>{c.name}</span></h3>
      <p className="bits"><span className={s < 900 ? 'soon' : ''}><b className="num">{k.t}</b> {k.u} left</span>{tr && !still && <><span><i>Vol</i> <span className="num">{fmtSol(volume(tr), 0)}</span></span><span><i>Holders</i> <span className="num">{n}</span></span></>}</p>
      <Fill c={c} /></div>
    <div className="nums"><span key={last?.t} className={tr && !still ? 'blip ' + dir : ''}><Cap c={c} usd={usd} /></span><Delta v={still ? null : change(c, tr)} />{!still && <button className="btn buy small" disabled={busy} aria-label={`Buy ${quick} SOL of ${c.symbol}`} onClick={() => buy((Number(quick.replace(',', '.')) || 0) * SOL)}>{busy ? '…' : <>Buy <span className="num">{quick || '0'}</span></>}</button>}</div></article>;
}
function Past({ c, usd, p, dead }) {
  const d = p?.done; return <article className="bay past"><span className="pic"><Face c={c} size={44} />{d && <Tag />}</span>
    <div className="info"><h3><Link href={'/coin/' + c.id}>{c.symbol}</Link><span>{c.name}</span></h3><p className="bits"><span>{dead ? phase(c) === 'closed' ? 'closed by an admin' : 'time ran out' : c.completed ? `in ${lasted(c.completed - c.created)}` : 'on Raydium'}</span>{c.completed > 0 && <span>{ago(c.completed)} ago</span>}</p></div>
    <div className="nums">{dead ? <b className="num">{fmtSol(c.reserve, 1)} SOL</b> : <Cap c={c} usd={usd} />}<span className="mute">{d ? d.tokens > 0 ? `you got ${fmtTok(d.tokens)}` : `you got ${fmtSol(d.back, 2)} SOL` : dead ? 'sent back' : 'when it bonded'}</span></div></article>;
}
