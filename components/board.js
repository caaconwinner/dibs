'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useApp, useDemo, api, useTick } from './app';
import { Face, Status, Fill, Spark, Icon, status, secsLeft, clock } from './ui';
import { Flaps } from './flaps';
import { useTrade } from './trade';
import { curve, phase, fmtSol, fmtUsd, SOL } from '@/lib/curve';
import { change, volume } from '@/lib/stats';
export function useCoins() { // the same list for the demo and the real thing
  const a = useApp(), d = useDemo(), [list, setList] = useState(null), [err, setErr] = useState(null);
  useEffect(() => { if (!a.live) return; const f = () => { if (!document.hidden) api('coins').then(x => { setList(x); setErr(null); }).catch(e => setErr(e.message)); }; f(); const i = setInterval(f, 5000); return () => clearInterval(i); }, [a.live]);
  const pos = a.live ? Object.fromEntries((a.mine?.positions ?? []).map(p => [p.coin, p])) : d?.pos ?? {}; return { coins: a.live ? list : d?.coins, err, pos };
}
export const Cap = ({ c, usd }) => { const cap = curve(c.target).cap(c.reserve), t = usd ? fmtUsd(cap * usd) : `${cap.toFixed(0)} SOL`; return <b className="num">{t}</b>; };
export const Delta = ({ v }) => v === null ? <span className="mute">–</span> : <span className={'num ' + (v >= 0 ? 'up' : 'down')}>{v >= 0 ? '+' : '−'}{Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)}%</span>;
const tabs = [['all', 'All live'], ['new', 'New'], ['hot', 'Almost bonded'], ['last', 'Last call']];
const cols = [['time', 'Time left'], ['cap', 'Market cap'], ['chg', '5 min'], ['fill', 'SOL collected'], ['vol', 'Volume']];
const val = { time: c => secsLeft(c), cap: c => -c.reserve, fill: c => -c.reserve, chg: c => -(change(c, c.trades) ?? -1e9), vol: c => -volume(c.trades), age: c => -c.created };
export function Board() {
  const { coins, err, pos } = useCoins(), a = useApp(), [tab, setTab] = useState('all'), [sort, setSort] = useState('fill'), [find, setFind] = useState(''), [quick, setQuick] = useState('0.5'); useTick(1000);
  useEffect(() => { try { setQuick(localStorage.getItem('dibs-quick') || '0.5'); } catch {} }, []);
  const live = (coins ?? []).filter(c => phase(c) === 'open'), beat = Math.floor(Date.now() / 12000), seen = live.map(c => c.id).join();
  const order = useMemo(() => [...live].sort((x, y) => val[sort](x) - val[sort](y)).map(c => c.id), [beat, sort, seen]); // eslint-disable-line -- rows only change places every 12 seconds
  const word = find.trim().toLowerCase(), rows = order.map(id => live.find(c => c.id === id)).filter(c => c && (tab === 'all' || status(c).k === tab) && (!word || (c.name + ' ' + c.symbol).toLowerCase().includes(word)));
  const n = k => live.filter(c => status(c).k === k).length;
  return <section className="board" aria-label="Live coins">
    <div className="boardbar"><div className="tabsrow" role="group" aria-label="Show">{tabs.map(([k, t]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t} <span className="num">{k === 'all' ? live.length : n(k)}</span></button>)}</div>
      <label className="find"><Icon n="search" /><span className="sr">Find a coin</span><input value={find} onChange={e => setFind(e.target.value)} placeholder="Find a coin" /></label>
      <label className="qb"><span>Quick buy</span><input inputMode="decimal" value={quick} onChange={e => { setQuick(e.target.value); try { localStorage.setItem('dibs-quick', e.target.value); } catch {} }} /><i>SOL</i></label></div>
    <div className="rows"><div className="cols" role="group" aria-label="Sort by"><span>Coin</span>{cols.map(([k, t]) => <button key={k} className={'c-' + k} aria-pressed={sort === k} onClick={() => setSort(k)}>{t}</button>)}<span className="c-spark">2 hours</span><span className="c-st">Status</span><span /></div>
      {!coins ? <p className="empty">{err ?? 'Loading the board…'}</p> : rows.length ? rows.map(c => <Row key={c.id} c={c} usd={a.usd} quick={quick} held={pos[c.id]?.tokens ?? 0} />) : <p className="empty">{word ? 'No live coin with that name.' : tab === 'all' ? <>No live coins right now. <Link href="/launch">Launch the first one.</Link></> : 'Nothing here right now.'}</p>}</div></section>;
}
function Row({ c, usd, quick, held }) {
  const s = secsLeft(c), k = clock(s), href = '/coin/' + c.id, tr = c.trades, last = tr?.at(-1), { busy, buy } = useTrade(c, held), was = useRef(c.reserve), dir = c.reserve >= was.current ? 'u' : 'd'; useEffect(() => { was.current = c.reserve; });
  return <article className={'crow ' + status(c).k}>
    <Link href={href} className="who"><Face c={c} size={42} /><span><b className="tick">{c.symbol}</b><span className="mute name">{c.name}</span></span></Link>
    <span className={'c-time' + (s < 900 ? ' soon' : '')}><Flaps text={k.t} label={`${k.t} ${k.u} left`} /><small>{k.u}</small></span>
    <span className="c-cap"><span key={last?.t} className={tr ? 'blip ' + dir : ''}><Cap c={c} usd={usd} /></span></span><span className="c-chg"><Delta v={change(c, tr)} /></span>
    <span className="c-fill"><Fill c={c} /></span><span className="c-vol num">{tr ? fmtSol(volume(tr), 0) + ' SOL' : '–'}</span>
    <span className="c-spark">{tr && <Spark c={c} trades={tr} />}</span><span className="c-st"><Status c={c} />{held > 0 && <span className="held">You’re in</span>}</span>
    <button className="btn buy small qbuy" disabled={busy} onClick={() => buy((Number(quick.replace(',', '.')) || 0) * SOL)}>{busy ? '…' : <>Buy <span className="num">{quick || '0'}</span></>}</button></article>;
}
