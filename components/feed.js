'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useApp, useDemo, useTick, api, Bar, Mark } from '@/components/app';
import { Post } from '@/components/coin';
import { phase, fmtSol, SOL } from '@/lib/curve';
import { act } from '@/lib/demo';
export default function Feed({ mine }) {
  const a = useApp(), d = useDemo(), [list, setList] = useState(null), [err, setErr] = useState(null), [tab, setTab] = useState('Hot'); useTick(1000);
  useEffect(() => { if (!a.live) return; const f = () => api('coins').then(x => { setList(x); setErr(null); }).catch(e => setErr(e.message)); f(); const i = setInterval(f, 5000); return () => clearInterval(i); }, [a.live]);
  const coins = a.live ? list : d?.coins, pos = a.live ? a.mine?.positions ?? [] : Object.entries(d?.pos ?? {}).filter(([, p]) => p.done || p.tokens || p.owed).map(([coin, p]) => ({ coin, ...p })), of = c => pos.find(p => p.coin === c.id), going = c => ['open', 'completed'].includes(phase(c));
  const show = coins && (mine ? coins.filter(of) : tab === 'Hot' ? coins.filter(going).sort((x, y) => y.reserve / y.target - x.reserve / x.target) : tab === 'New' ? coins.filter(going).sort((x, y) => y.created - x.created) : coins.filter(c => !going(c)).sort((x, y) => y.created - x.created));
  return <><div className="mid"><Bar title={mine ? 'Your coins' : 'Home'} />
    {!mine && <div className="tabs" role="group" aria-label="Which coins">{['Hot', 'New', 'Finished'].map(t => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>}
    {err && <p className="pad down">{err}</p>}{!show && !err && <p className="pad muted">Loading coins…</p>}
    {show && !show.length && <p className="pad">{mine ? <>You don’t hold any coins yet. <Link href="/">Find one to buy.</Link></> : tab === 'Finished' ? 'No coins have finished yet.' : <>No live coins right now. <Link href="/launch">Launch the first one.</Link></>}</p>}
    {show?.map(c => <Post key={c.id} c={c} trades={c.trades} pos={of(c)?.done ? null : of(c)} />)}
  </div><aside className="side"><Pitch target={a.live ? a.cfg.target : 85 * SOL} />{!a.live && <button className="link" onClick={() => act.reset()}>Restart the demo with 10 play SOL</button>}</aside></>;
}
export function Pitch({ target, short }) {
  return <><section className="ink"><Mark eyes /><h2>Call dibs. Pay only if it makes it.</h2><p>Your SOL is locked until the coin reaches Raydium. If it doesn’t, it comes back, minus the 1% trading fee.</p><Link href="/launch" className="btn">Launch a coin</Link></section>
    {!short && <section className="panel"><h2>How it works</h2><ol className="steps"><li><b>Buy in</b>Your SOL is locked, not spent. Max bag is 2.5% per X account.</li><li><b>2 hours on the clock</b>The coin has to collect {fmtSol(target)} SOL before time runs out.</li><li><b>It makes it, or you get it back</b>Migrated: you get your tokens and profits. Failed: you get your SOL back.</li></ol><p className="more"><Link href="/how">Watch what happens to your SOL</Link></p></section>}
    <section className="panel pale"><h2>Your SOL</h2><ul className="checks"><li>Sell any time and your own SOL is released straight away.</li><li>You can collect a refund yourself, without logging in with X.</li><li>Your X handle is never shown.</li><li>The refund maths is formally proven. <a href="https://github.com/caaconwinner/dibs/tree/main/proofs" target="_blank" rel="noreferrer">Check it yourself</a></li></ul></section>
    <p className="fine">1% fee per trade, non-refundable. After a coin migrates it trades freely and can lose all its value.</p></>;
}
