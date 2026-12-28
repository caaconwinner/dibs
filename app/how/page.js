'use client';
import { useState } from 'react';
import Link from 'next/link';
import Clip from '@/components/clip';
import { cases, same } from '@/lib/cases';
const does = [['hold', 'Hold'], ['up', 'Sell higher'], ['even', 'Sell for the same'], ['down', 'Sell lower']];
const says = { hold: { yes: ['You get the tokens', 'Worth about 2.16 SOL at that moment in this example. After that, nobody knows.'], no: ['−0.01 SOL', 'Your 1 SOL comes back. You only lose the fee.'] }, up: { yes: ['+1.00 SOL', 'Your own SOL comes back when you sell. The profit is paid when the coin bonds.'], no: ['−0.03 SOL', 'You keep your own SOL, but the profit is cancelled. You only lose the fees.'] }, even: { yes: ['−0.02 SOL', 'Your SOL comes back when you sell. You only pay the two fees.'], no: ['−0.02 SOL', 'Your SOL comes back when you sell. You only pay the two fees.'] }, down: { yes: ['−0.44 SOL', 'The part you lost goes into the coin. You take the loss.'], no: ['−0.02 SOL', 'The part you lost comes back too. You only lose the fees.'] } };
const rules = [['Time to bond', '2 hours'], ['SOL to collect', '85 SOL'], ['Fee on every buy and sell', '1%, always kept'], ['Biggest bag', '2.5% of the coin'], ['Start price', 'the same until 10 SOL is collected'], ['Accounts', 'one wallet per X account, at least 1 month old']];
const asks = [
  ['Do I have to do anything to get my SOL back?', 'No. When a coin runs out of time, locked SOL is sent back to the wallets it came from. You can also collect it yourself on the coin’s page, without logging in with X.'],
  ['Where is my SOL while a coin is live?', 'In an account that belongs to the Dibs program on Solana. It can only go two ways: back to you, or into the coin when it bonds. An admin can close a coin early, but that also sends the SOL back.'],
  ['Can I sell before the 2 hours are over?', 'Yes, at any moment. Your own SOL comes back right away, up to what you put in. Anything above that is profit, and it waits until the coin bonds.'],
  ['Why does profit have to wait?', 'Because everyone’s SOL has to be there for the refund. If sellers took profit out early, there would not be enough left to pay everybody back when a coin fails.'],
  ['What happens after a coin bonds?', 'It moves to Raydium with the SOL it collected, and trades like any other coin. There are no refunds any more, and the price can go to zero.'],
  ['Why do I need an X account?', 'It makes it harder for one person to buy with many wallets. Your X handle is never shown to anyone, also not when you launch a coin.'],
];
export default function How() {
  const [me, setMe] = useState('hold'), [it, setIt] = useState('no'), [big, why] = says[me][it], tone = big.startsWith('+') || big.startsWith('You') ? 'good' : Number(big.slice(1, 5)) > .05 ? 'bad' : '';
  return <main className="wrap page how"><header className="top"><h1>If it doesn’t bond, you get your SOL back</h1><p>That is the whole idea. On other launchpads your SOL is spent the moment you buy. On Dibs it is only locked, and it is spent only if the coin makes it.</p></header>
    <Route />
    <section className="try"><h2>Try it with 1 SOL</h2><p>Pick what you do and what the coin does. The numbers follow the real price curve.</p>
      <div className="pickers"><div><span className="lab">You</span><div className="seg" role="group" aria-label="What you do">{does.map(([k, t]) => <button key={k} aria-pressed={me === k} onClick={() => setMe(k)}>{t}</button>)}</div></div><div><span className="lab">The coin</span><div className="seg" role="group" aria-label="What the coin does"><button aria-pressed={it === 'no'} onClick={() => setIt('no')}>Doesn’t bond</button><button aria-pressed={it === 'yes'} onClick={() => setIt('yes')}>Bonds</button></div></div></div>
      <Clip key={me + it} c={cases[me][it]}><div className={'verdict ' + tone} aria-live="polite"><span>In the end</span><b className="num">{big}</b><p>{why}</p></div></Clip></section>
    <Compare />
    <section className="two rulesrow"><div><h2>The rules</h2><dl className="pairs rules">{rules.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl></div>
      <div><h2>Questions</h2>{asks.map(([q, t]) => <details key={q}><summary>{q}</summary><p>{t}</p></details>)}<p className="more"><a href="https://github.com/caaconwinner/dibs/tree/main/proofs" target="_blank" rel="noreferrer">The refund maths is formally proven. Check it yourself</a></p></div></section>
    <p className="cta"><Link href="/" className="btn buy">See live coins</Link></p></main>;
}
// The way of every coin, drawn like a line map: one track in, a switch after 2 hours, two ways out.
function Route() {
  return <figure className="route" aria-label="Every coin launches, trades for up to 2 hours, then either bonds and you get the tokens, or doesn’t bond and you get your SOL back.">
    <svg viewBox="0 0 1000 230" className="wide" aria-hidden="true"><path d="M40 105H560C640 105 640 45 720 45H960" className="rail ok" /><path d="M40 105H560C640 105 640 160 720 160H960" className="rail refund" /><path d="M40 105H560" className="rail" />
      {[[40, 105, ''], [300, 105, ''], [560, 105, ''], [960, 45, 'ok'], [960, 160, 'refund']].map(([x, y, k]) => <circle key={x + '-' + y} cx={x} cy={y} r="11" className={'stop ' + k} />)}</svg>
    <svg viewBox="0 0 60 460" className="tall" aria-hidden="true"><path d="M20 20V250C20 280 44 280 44 310V440" className="rail refund" /><path d="M20 20V345" className="rail ok" /><path d="M20 20V240" className="rail" />{[[20, 20, ''], [20, 130, ''], [20, 240, ''], [20, 345, 'ok'], [44, 440, 'refund']].map(([x, y, k]) => <circle key={x + '-' + y} cx={x} cy={y} r="9" className={'stop ' + k} />)}</svg>
    <ol><li className="r1"><b>You buy</b><span>Your SOL is locked, not spent.</span></li><li className="r2"><b>It trades for 2 hours</b><span>Buy and sell like on pump.fun.</span></li><li className="r3"><b>85 SOL collected?</b><span>This is where it splits.</span></li><li className="r4 ok"><b>Yes, it bonds</b><span>You get the tokens.</span></li><li className="r5 refund"><b>No, it doesn’t</b><span>You get your SOL back.</span></li></ol></figure>;
}
function Compare() {
  const W = 700, H = 230, y = v => H - 14 - (v - .6) / (same.top - .6) * (H - 34), x = q => 6 + q * (W - 12), d = same.path.map(([a, b], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join(''), at = same.path.find(q => q[0] === same.buyX);
  return <section className="compare"><div><h2>The same bad coin, on two launchpads</h2><p>You buy for 1 SOL while it is hot. It never reaches the bond line and fades away. Most coins end like this: <a href="https://solanacompass.com/news/pumpfun-launched-42000-tokens-in-one-day-fewer-than-2-will-ever-reach-a-dex" target="_blank" rel="noreferrer">fewer than 2 in 100 pump.fun coins have ever bonded</a>.</p>
    <svg viewBox={`0 0 ${W} ${H}`} className="fade" role="img" aria-label="Price of a coin that rises, never reaches the bond line, and falls back"><line x1="6" x2={W - 6} y1={y(same.top)} y2={y(same.top)} className="bond" /><text x="6" y={y(same.top) + 18} className="bondt">Bonds here</text><path d={d} className="line" /><circle cx={x(at[0])} cy={y(at[1])} r="5" className="buy" /><text x={x(at[0]) - 9} y={y(at[1]) - 7} textAnchor="end" className="buyt">You buy</text><text x={W - 6} y={y(same.path.at(-1)[1]) - 9} textAnchor="end" className="endt">Time runs out</text></svg></div>
    <div><div className="receipts"><article className="ticket receipt"><div className="band grey"><h3>pump.fun</h3></div><dl><div><dt>You buy</dt><dd className="num">−1 SOL, spent</dd></div><div><dt>It doesn’t bond</dt><dd>You are left holding the bag</dd></div><div><dt>If you can still sell</dt><dd className="num">about {same.left.toFixed(2)} SOL</dd></div></dl><p className="total"><span>You have left</span><b className="num">{same.left.toFixed(2)} SOL</b></p></article>
      <article className="ticket receipt"><div className="band"><h3>Dibs</h3></div><dl><div><dt>You buy</dt><dd className="num">−1 SOL, locked</dd></div><div><dt>It doesn’t bond</dt><dd>Your SOL is sent back</dd></div><div><dt>Fee, always kept</dt><dd className="num">0.01 SOL</dd></div></dl><p className="total"><span>You have left</span><b className="num">1.00 SOL</b></p><span className="stamp" aria-hidden="true"><b>Refunded</b>SOL went back</span></article></div>
    <p className="fair"><b>And the other side:</b> if you sell in profit and the coin never bonds, pump.fun lets you keep that profit. Dibs doesn’t, because that SOL goes back to the people who bought. The example uses the same price curve for both.</p></div></section>;
}
