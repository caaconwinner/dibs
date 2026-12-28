'use client';
import Link from 'next/link';
import { useApp, useDemo, useTick, Bar, stepLabel } from '@/components/app';
import { Pitch } from '@/components/feed';
import { Face, left, words } from '@/components/coin';
import { curve, phase, quoteSell, fmtSol, fmtTok, fmtUsd, SUPPLY, SOL } from '@/lib/curve';
import { act } from '@/lib/demo';
// demo only: what selling would bring right at migration, when the pool holds the whole target
const atMigration = (c, n) => { const t = Number(SUPPLY) - curve(c.target).tokens(c.target); return c.target * n / (t + n) * .9975; };
export default function Wallet() {
  const a = useApp(), d = useDemo(); useTick(1000); const have = a.live ? a.mine : d;
  const money = l => a.usd ? fmtUsd(l / SOL * a.usd) : null, side = <aside className="side"><Pitch target={a.live ? a.cfg.target : 85 * SOL} />{!a.live && <button className="link" onClick={() => act.reset()}>Restart the demo with 10 play SOL</button>}</aside>;
  if (a.live && !a.wallet) return <><div className="mid"><Bar title="Wallet" /><div className="pad"><p>Connect your wallet to see your SOL and your tokens.</p><button className="btn" style={{ marginTop: 14 }} onClick={a.next}>{stepLabel.connect}</button></div></div>{side}</>;
  if (!have) return <><div className="mid"><Bar title="Wallet" /><p className="pad muted">Loading your wallet…</p></div>{side}</>;
  const items = a.live ? have.items : Object.entries(d.pos).map(([id, p]) => ({ ...p, c: d.coins.find(c => c.id === id) })).filter(p => p.c && !p.done && (p.tokens || p.owed));
  const done = a.live ? [] : Object.entries(d.pos).map(([id, p]) => ({ ...p, c: d.coins.find(c => c.id === id) })).filter(p => p.c && p.done);
  const going = items.filter(p => ['open', 'completed'].includes(phase(p.c))), settling = items.filter(p => !going.includes(p));
  const tokens = a.live ? have.tokens : done.filter(p => p.done.won && p.done.tokens > 0).map(p => ({ c: p.c, tokens: p.done.tokens, worth: atMigration(p.c, p.done.tokens) })), past = done.filter(p => !(p.done.won && p.done.tokens > 0));
  const locked = items.reduce((s, p) => s + Math.max(p.owed, 0), 0), profit = going.reduce((s, p) => s + Math.max(-p.owed, 0), 0);
  return <><div className="mid"><Bar title="Wallet" />
    <section className="balance"><span>SOL balance</span><p><b>{fmtSol(have.sol)}</b> SOL{money(have.sol) && <i>{money(have.sol)}</i>}</p>
      <dl><div><dt>Locked in coins</dt><dd>{fmtSol(locked)} SOL</dd></div><div><dt>Profit waiting</dt><dd>{fmtSol(profit)} SOL</dd></div></dl></section>
    <h2 className="sub">Trading now</h2>{going.length ? <ul className="bags">{going.map(p => <Bag key={p.c.id} p={p} money={money} />)}</ul> : <p className="pad muted">You don’t hold any coins yet. <Link href="/">Find one to buy.</Link></p>}
    <h2 className="sub">Your tokens</h2>{tokens.length ? <ul className="bags">{tokens.map(t => <li key={t.c.id}><Link href={'/coin/' + t.c.id}><Face c={t.c} size={42} /><span className="grow"><b>{t.c.name}</b><span className="muted">{fmtTok(t.tokens)} {t.c.symbol}</span></span><span className="n">{t.worth === null ? <span className="muted">No price</span> : <><b>~{fmtSol(t.worth, 2)} SOL</b><span className="muted">{a.live ? money(t.worth) ?? 'on Raydium' : 'at migration'}</span></>}</span></Link></li>)}</ul> : <p className="pad muted">When a coin you hold migrates, you get the tokens and they show up here.</p>}
    {(settling.length > 0 || past.length > 0) && <><h2 className="sub">Finished</h2><ul className="bags">
      {settling.map(p => <li key={p.c.id}><Link href={'/coin/' + p.c.id}><Face c={p.c} size={42} /><span className="grow"><b>{p.c.name}</b><span className="muted">{words[phase(p.c)]}</span></span><span className="n"><b>{phase(p.c) === 'migrated' ? (p.tokens ? `${fmtTok(p.tokens)} ${p.c.symbol}` : `${fmtSol(Math.max(-p.owed, 0))} SOL`) : `${fmtSol(Math.max(p.owed, 0))} SOL`}</b><span className="muted">on its way to you</span></span></Link></li>)}
      {past.map(p => <li key={p.c.id}><Link href={'/coin/' + p.c.id}><Face c={p.c} size={42} /><span className="grow"><b>{p.c.name}</b><span className="muted">{words[phase(p.c)]}</span></span><span className="n"><b>{fmtSol(p.done.back)} SOL</b><span className="muted">{p.done.won ? 'profit paid' : 'came back'}</span></span></Link></li>)}</ul></>}
  </div>{side}</>;
}
function Bag({ p, money }) {
  const { c } = p, worth = quoteSell(c, p.tokens), gain = worth - p.owed, href = '/coin/' + c.id;
  return <li><Link href={href}><Face c={c} size={42} /><span className="grow"><b>{c.name}</b><span className="muted">{p.tokens ? `${fmtTok(p.tokens)} ${c.symbol}` : 'Sold'}, {phase(c) === 'open' ? left(c) + ' left' : 'migrating'}</span></span>
    <span className="n">{p.tokens ? <><b>{fmtSol(worth, 2)} SOL</b>{Math.abs(gain) < 5e6 ? <span className="muted">{money(worth) ?? 'no change'}</span> : <span className={gain > 0 ? 'up' : 'down'}>{gain > 0 ? '+' : '−'}{fmtSol(Math.abs(gain), 2)} SOL</span>}</> : p.owed > 0 ? <><b>{fmtSol(p.owed, 2)} SOL</b><span className="muted">still locked</span></> : <><b className="up">+{fmtSol(-p.owed, 2)} SOL</b><span className="muted">if it migrates</span></>}</span></Link>
    {p.tokens > 0 && phase(c) === 'open' && <Link href={href + '?side=sell'} className="btn sell">Sell</Link>}</li>;
}
