'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useApp, useDemo, stepLabel } from './app';
import { quoteBuy, quoteSell, fmtSol, fmtTok, SOL, FEE } from '@/lib/curve';
import { act } from '@/lib/demo';
import { Mark } from './ui';
const plus = x => Math.max(x, 0);
// What a bag turns into, both ways. owed is the SOL you have put in and not got back yet; below zero it is profit that is waiting.
export const ends = (tokens, owed) => ({ tokens, profit: plus(-owed), lost: tokens ? 0 : plus(owed), back: plus(owed) });
export function useTrade(c, held, reload, quiet) {
  const a = useApp(), [busy, setBusy] = useState(false);
  const wrap = f => async () => { if (a.step !== 'ready') { a.next(); return null; } setBusy(true); try { const r = await f(); if (a.live) reload?.(); setBusy(false); return r; } catch (e) { a.say(e.message, true); setBusy(false); return null; } };
  const buy = sol => wrap(async () => { const q = quoteBuy(c, sol, held); if (!q.tokens) throw new Error(q.capped ? 'You already hold the 2.5% maximum' : 'Enter an amount'); if (a.live) await a.run('buy', { coin: c.id, sol: q.sol, min: Math.floor(q.tokens * (q.capped ? .97 : .95)) }); else act.buy(c.id, sol); if (!quiet) a.say(`Bought ${fmtTok(q.tokens)} ${c.symbol}. ${fmtSol(q.sol, 2)} SOL is locked.`); return { buy: true, sol: q.sol }; })();
  const sell = tokens => wrap(async () => { const out = quoteSell(c, tokens); if (!tokens) throw new Error('Enter how much to sell'); if (a.live) await a.run('sell', { coin: c.id, tokens, min: Math.floor(out * .95) }); else act.sell(c.id, tokens); if (!quiet) a.say(`Sold ${fmtTok(tokens)} ${c.symbol} for ${fmtSol(out, 2)} SOL.`); return { buy: false, sol: out }; })();
  return { a, busy, buy, sell };
}
export function Ticket({ c, pos, reload, side, setSide }) {
  const d = useDemo(), held = pos?.tokens ?? 0, owed = pos?.owed ?? 0, { a, busy, buy: doBuy, sell: doSell } = useTrade(c, held, reload, true), buy = side === 'buy', [amt, setAmt] = useState({ buy: '0.5', sell: '100' }), [stamp, setStamp] = useState(null), hide = useRef(), v = amt[side], x = Number(v.replace(',', '.')) || 0, set = s => setAmt({ ...amt, [side]: s });
  useEffect(() => () => clearTimeout(hide.current), []);
  const purse = a.live ? a.mine?.sol ?? 0 : d?.sol ?? 0, q = quoteBuy(c, x * SOL, held), n = Math.min(held, Math.floor(held * Math.min(x, 100) / 100)), out = quoteSell(c, n), lock = plus(owed + q.sol) - plus(owed), backNow = plus(owed) - plus(owed - out), e = ends(held - n, owed - out);
  const go = async () => { const r = await (buy ? doBuy(x * SOL) : doSell(n)); if (!r) return; setStamp(null); requestAnimationFrame(() => setStamp(r)); clearTimeout(hide.current); hide.current = setTimeout(() => setStamp(null), 1700); };
  const bonds = buy ? `${fmtTok(q.tokens)} ${c.symbol}` : e.profit > 0 ? `+${fmtSol(e.profit, 3)} SOL profit` : e.lost > 0 ? `${fmtSol(e.lost, 3)} SOL lost` : e.tokens ? `${fmtTok(e.tokens)} ${c.symbol}` : 'Nothing more', fails = buy ? `${fmtSol(lock, 3)} SOL back` : e.back > 0 ? `${fmtSol(e.back, 3)} SOL back` : e.profit > 0 ? 'Profit cancelled' : 'Nothing more';
  return <section className={'ticket plate ' + side} aria-label="Buy or sell">
    <div className="band"><div className="seg" role="group" aria-label="Buy or sell"><button aria-pressed={buy} onClick={() => setSide('buy')}>Buy</button><button aria-pressed={!buy} onClick={() => setSide('sell')}>Sell</button></div><span className="hold num">{held > 0 ? <>You hold <b>{fmtTok(held)}</b></> : `${fmtSol(purse, 2)} SOL free`}</span></div>
    <div className="in"><label className="field"><span className="sr">{buy ? 'SOL to spend' : 'Percent of your bag to sell'}</span><input inputMode="decimal" value={v} onChange={ev => set(ev.target.value)} /><i>{buy ? 'SOL' : '%'}</i></label>
      <div className="quick">{(buy ? ['0.1', '0.5', '1'] : ['25', '50', '75', '100']).map(s => <button key={s} aria-pressed={v === s} onClick={() => set(s)}>{s}{buy ? '' : '%'}</button>)}{buy && <button onClick={() => set(String(Math.max(0, Math.floor(Math.min(purse / 1.01, quoteBuy(c, c.target, held).sol) / 1e6) / 1e3)))}>Max</button>}</div></div>
    <dl className="outcomes">{!buy && <div className="now"><dt>Back now</dt><dd className="num">{fmtSol(backNow, 3)} SOL</dd></div>}<div className="yes"><dt>If it bonds</dt><dd className="num">{bonds}</dd></div><div className="no"><dt>If it doesn’t</dt><dd className="num">{fails}</dd></div></dl>
    <p className="fee num">{buy && q.capped && q.sol > 0 ? `Cut to the 2.5% limit: ${fmtSol(q.sol, 3)} SOL. ` : ''}Fee {fmtSol((buy ? q.sol : out) * FEE, 4)} SOL, always kept</p>
    <button className={'btn wide ' + (buy ? 'buy' : 'sell')} disabled={busy || a.step === 'wait' || (!buy && !held && a.step === 'ready')} onClick={go}>{busy ? 'Waiting for Solana…' : a.step !== 'ready' ? stepLabel[a.step] : buy ? `Buy ${c.symbol}` : held ? `Sell ${c.symbol}` : 'Nothing to sell'}</button>
    <span role="status">{stamp && (stamp.buy ? <span className="board pop"><Mark /><b className="num">{fmtSol(stamp.sol, 2)} SOL locked</b></span> : <span className="board pop sold"><b className="num">Sold for {fmtSol(stamp.sol, 2)} SOL</b></span>)}</span></section>;
}
export function Result({ c, ph, pos, id, reload }) {
  const a = useApp(), [busy, setBusy] = useState(false), r = pos?.done, dead = ph === 'failed' || ph === 'closed';
  const get = async () => { setBusy(true); try { await a.run(dead ? 'refund' : 'claim', { coin: id }); a.say(dead ? 'Your SOL is back in your wallet' : 'Claimed to your wallet'); reload(); } catch (e) { a.say(e.message, true); } setBusy(false); };
  return <section className={'result ' + (dead ? 'back' : 'win')}><img src={dead ? '/back.jpg' : '/bond.jpg'} alt={dead ? 'A folded lawn chair leaning on the snow, with a SOL coin in front of it' : 'A lawn chair full of gold coins with question marks on them'} width="1280" height="860" /><div className="plate"><h2>{ph === 'completed' ? 'It bonded. Moving to Raydium…' : ph === 'migrated' ? 'It bonded' : ph === 'closed' ? 'Closed by an admin' : 'It didn’t bond'}</h2>
    {c.reason && <p>Reason: {c.reason}</p>}
    {r && (r.won ? <p>{r.tokens > 0 && <>You got <b>{fmtTok(r.tokens)} {c.symbol}</b>. </>}{r.back > 0 && <>Your profit of <b>{fmtSol(r.back, 3)} SOL</b> was paid out.</>}{!r.tokens && !r.back && 'You had sold everything before it bonded.'}</p> : <p><b>{fmtSol(r.back, 3)} SOL</b> came back to you.{r.lost > 0 && ` Your waiting profit of ${fmtSol(r.lost, 3)} SOL was cancelled.`}</p>)}
    {!r && !pos && <p>{dead ? 'Everyone’s locked SOL goes back to their wallet.' : 'Holders get their tokens, and sellers get their profit.'}</p>}
    {a.live && pos && ph !== 'completed' && <><p>{dead ? <><b>{fmtSol(plus(pos.owed), 3)} SOL</b> is on its way back to you.</> : <>{fmtTok(pos.tokens)} {c.symbol}{pos.owed < 0 && ` and ${fmtSol(-pos.owed, 3)} SOL profit`} on the way to you.</>} You can also collect it yourself.</p><button className="btn wide buy" disabled={busy} onClick={get}>{busy ? 'Waiting for Solana…' : dead ? 'Get my SOL back' : 'Claim'}</button></>}
    <p className="more"><Link href={dead ? '/' : '/wallet'}>{dead ? 'Find another coin' : 'Open your wallet'}</Link></p></div></section>;
}
