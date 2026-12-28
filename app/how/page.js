'use client';
import { Bar } from '@/components/app';
import { Pitch } from '@/components/feed';
import Clip from '@/components/clip';
import { cases } from '@/lib/cases';
import { SOL } from '@/lib/curve';
const by = g => cases.filter(c => c.group === g);
export default function How() {
  return <><div className="mid how"><Bar title="How it works" />
    <section className="pad"><h2>What happens to your SOL</h2><p>A coin has 2 hours to collect 85 SOL. If it does, it migrates to Raydium. If it doesn’t, the locked SOL goes back.</p>
      <div className="tablebox"><table><thead><tr><th scope="col">You</th><th scope="col">It migrates</th><th scope="col">It doesn’t</th></tr></thead><tbody>
        <tr><th scope="row"><a href="#hold-fails">Hold</a></th><td>You own the coins. Then: ?</td><td>Your SOL comes back</td></tr>
        <tr><th scope="row"><a href="#profit-wins">Sell in profit</a></th><td className="up">SOL back, plus profit</td><td>SOL back, no profit</td></tr>
        <tr><th scope="row"><a href="#even">Sell even</a></th><td>Your SOL comes back</td><td>Your SOL comes back</td></tr>
        <tr><th scope="row"><a href="#loss-wins">Sell at a loss</a></th><td className="down">You take the loss</td><td>All your SOL comes back</td></tr></tbody></table></div>
      <p className="muted small">The 1% fee on every buy and sell is always kept.</p></section>
    <section className="clips"><h2>If you hold</h2>{by('hold').map(c => <Clip key={c.id} c={c} />)}</section>
    <section className="clips"><h2>If you sell before it migrates</h2>{by('sell').map(c => <Clip key={c.id} c={c} />)}</section>
    <p className="pad muted small">Each clip starts with 2 SOL and buys for 1 SOL. The numbers follow the real price curve. After migration nobody knows the price, and a coin can lose all its value.</p>
  </div><aside className="side"><Pitch target={85 * SOL} short /></aside></>;
}
