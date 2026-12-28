'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useApp } from '@/components/app';
import { useCoins, Cap } from '@/components/board';
import { Face, Spark, lasted, ago } from '@/components/ui';
import { phase, fmtSol, fmtTok } from '@/lib/curve';
export default function Bonded() {
  const { coins, err, pos } = useCoins(), a = useApp(), [show, setShow] = useState('bonded'); useEffect(() => { if (location.search.includes('refunded')) setShow('refunded'); }, []);
  const by = f => (coins ?? []).filter(f).sort((x, y) => y.completed - x.completed), won = by(c => ['migrated', 'completed'].includes(phase(c))), back = by(c => ['failed', 'closed'].includes(phase(c))), good = show === 'bonded', list = good ? won : back, sum = back.reduce((s, c) => s + c.reserve, 0);
  return <main className="wrap page"><header className="top"><h1>{good ? 'Bonded coins' : 'Refunded coins'}</h1><p>{good ? 'These collected 85 SOL in time. Holders got their tokens, and the coin moved to Raydium. From there the price can go anywhere, also to zero.' : 'These ran out of time or were closed. All SOL that was still locked went back to the buyers.'}</p></header>
    <div className="tabsrow big" role="group" aria-label="Show"><button aria-pressed={good} onClick={() => setShow('bonded')}>Bonded <span className="num">{won.length}</span></button><button aria-pressed={!good} onClick={() => setShow('refunded')}>Refunded <span className="num">{back.length}</span></button>{!good && back.length > 0 && <span className="sum num"><b className="amber">{fmtSol(sum, 1)} SOL</b> went back to buyers</span>}</div>
    {!coins ? <p className="empty">{err ?? 'Loading…'}</p> : list.length ? <ul className="cards">{list.map(c => { const p = pos[c.id], got = p?.done?.tokens ?? 0; return <li key={c.id} className={good ? 'won' : 'back'}><Link href={'/coin/' + c.id}><span className="cardtop"><Face c={c} size={44} /><span className="grow"><b className="tick">{c.symbol}</b><span className="mute name">{c.name}</span></span><span className={'status ' + (good ? 'bonded' : 'refund')}>{good ? 'Bonded' : 'Refunded'}</span></span>
        {c.trades && <Spark c={c} trades={c.trades} w={300} h={64} />}
        <dl>{good ? <><div><dt>Bonded in</dt><dd className="num">{c.completed ? lasted(c.completed - c.created) : '–'}</dd></div><div><dt>Market cap then</dt><dd><Cap c={c} usd={a.usd} /></dd></div></> : <><div><dt>Collected</dt><dd className="num">{fmtSol(c.reserve, 1)} of 85</dd></div><div><dt>SOL sent back</dt><dd className="num amber">{fmtSol(c.reserve, 1)} SOL</dd></div></>}<div><dt>Finished</dt><dd className="num">{c.completed ? ago(c.completed) + ' ago' : '–'}</dd></div></dl>
        {p?.done && <p className="mineline">{got > 0 ? <>You got <b className="num">{fmtTok(got)} {c.symbol}</b></> : <><b className="num">{fmtSol(p.done.back, 2)} SOL</b> came back to you</>}</p>}</Link></li>; })}</ul> : <p className="empty">{good ? 'Nothing has bonded yet.' : 'No refunds yet.'} <Link href="/">See live coins</Link></p>}</main>;
}
