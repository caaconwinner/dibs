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
  return <main className="wrap page"><header className="top"><h1>{good ? 'Bonded' : 'Didn’t bond'}</h1><p>{good ? 'These collected 85 SOL in time. Holders got their tokens, and the coin moved to Raydium. From there the price can go anywhere, also to zero.' : 'These ran out of time or were closed. The SOL went back to the people who bought.'}</p></header>
    <div className="tabsrow big" role="group" aria-label="Show"><button aria-pressed={good} onClick={() => setShow('bonded')}>Bonded <span className="num">{won.length}</span></button><button aria-pressed={!good} onClick={() => setShow('refunded')}>Didn’t bond <span className="num">{back.length}</span></button>{!good && back.length > 0 && <span className="sum num"><b className="amber">{fmtSol(sum, 1)} SOL</b> went back to buyers</span>}</div>
    {!coins ? <p className="empty">{err ?? 'Loading…'}</p> : list.length ? <table className="pastlist"><thead><tr><th>Coin</th><th className="xs">2 hours</th><th>{good ? 'Bonded in' : 'Collected'}</th><th className={good ? 'xs' : ''}>{good ? 'Market cap then' : 'Sent back'}</th><th className="xs">Finished</th><th className="n">You</th></tr></thead><tbody>{list.map(c => { const d = pos[c.id]?.done; return <tr key={c.id}><td><Link href={'/coin/' + c.id} className="who"><Face c={c} size={44} /><span><b className="tick">{c.symbol}</b><span className="mute name">{c.name}</span></span></Link></td><td className="xs">{c.trades && <Spark c={c} trades={c.trades} w={190} h={46} />}</td>
      <td className="num">{good ? c.completed ? lasted(c.completed - c.created) : '–' : `${fmtSol(c.reserve, 1)} of 85`}</td><td className={'num ' + (good ? 'xs' : 'amber')}>{good ? <Cap c={c} usd={a.usd} /> : `${fmtSol(c.reserve, 1)} SOL`}</td><td className="xs num mute">{c.completed ? ago(c.completed) + ' ago' : '–'}</td><td className="n num">{d ? d.tokens > 0 ? `got ${fmtTok(d.tokens)}` : `got ${fmtSol(d.back, 2)} SOL` : <span className="mute">–</span>}</td></tr>; })}</tbody></table> : <p className="empty">{good ? 'Nothing has bonded yet.' : 'No refunds yet.'} <Link href="/">See live coins</Link></p>}</main>;
}
