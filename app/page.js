'use client';
import Link from 'next/link';
import { Board, useCoins, Cap } from '@/components/board';
import { useApp } from '@/components/app';
import { Flaps } from '@/components/flaps';
import { Face, lasted } from '@/components/ui';
import { phase, fmtSol } from '@/lib/curve';
export default function Home() {
  return <main><section className="hero"><div className="wrap heroin">
      <div><h1><Flaps text="DIBS" spin={5} className="huge" /></h1></div>
      <div className="motto"><p className="big">Buy now. Pay only if it bonds.</p><p>Every coin gets 2 hours to collect 85 SOL. If it doesn’t make it, your SOL comes back.</p></div>
      <div className="ways"><dl><div><dt>It bonds</dt><dd className="yes">You get the tokens</dd></div><div><dt>It doesn’t</dt><dd className="no">You get your SOL back</dd></div></dl><p><Link href="/how">See how it works</Link><span>Only the 1% fee is kept</span></p></div>
    </div></section><div className="wrap"><Board /><Done /></div></main>;
}
function Done() {
  const { coins } = useCoins(), { usd } = useApp(), list = f => (coins ?? []).filter(f).sort((a, b) => b.completed - a.completed).slice(0, 3), won = list(c => phase(c) === 'migrated'), back = list(c => ['failed', 'closed'].includes(phase(c)));
  if (!won.length && !back.length) return null;
  const Item = ({ c, children }) => <li><Link href={'/coin/' + c.id}><Face c={c} size={36} /><span className="grow"><b className="tick">{c.symbol}</b><span className="mute">{children[0]}</span></span><span className="n num">{children[1]}</span></Link></li>;
  return <div className="two"><section><h2>Just bonded</h2><ul className="mini">{won.map(c => <Item key={c.id} c={c}>{[c.completed ? `in ${lasted(c.completed - c.created)}` : 'on Raydium', <Cap key="a" c={c} usd={usd} />]}</Item>)}{!won.length && <li className="empty">Nothing has bonded yet.</li>}</ul><Link href="/bonded">All bonded coins</Link></section>
    <section><h2>Didn’t bond, SOL went back</h2><ul className="mini">{back.map(c => <Item key={c.id} c={c}>{[phase(c) === 'closed' ? 'closed by an admin' : 'time ran out', <b key="a" className="amber">{fmtSol(c.reserve, 1)} SOL back</b>]}</Item>)}{!back.length && <li className="empty">No refunds yet.</li>}</ul><Link href="/bonded?show=refunded">All refunds</Link></section></div>;
}
