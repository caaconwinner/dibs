'use client';
import Link from 'next/link';
import { use, useCallback, useEffect, useRef, useState } from 'react';
import { useApp, useDemo, useTick, api, stepLabel, Bar } from '@/components/app';
import Chart from '@/components/chart';
import { Face, left, words } from '@/components/coin';
import { curve, phase, quoteBuy, quoteSell, fmtSol, fmtTok, short, SOL, FEE, MAX_BAG } from '@/lib/curve';
import { act } from '@/lib/demo';
export default function CoinPage({ params }) {
  const { id } = use(params), a = useApp(), d = useDemo(), [data, setData] = useState(null), [err, setErr] = useState(null), cranked = useRef(0), [side, setSide] = useState('buy'), panel = useRef(); useTick();
  const toSell = useCallback(() => { setSide('sell'); requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); }, []);
  useEffect(() => { if (!location.search.includes('side=sell')) scrollTo(0, 0); }, [id]); // the sticky bar stops Next from doing this
  const ready = !!(a.live ? data : d); useEffect(() => { if (ready && new URLSearchParams(location.search).get('side') === 'sell') toSell(); }, [ready, toSell]);
  const load = useCallback(() => api(`coin?id=${id}${a.wallet ? '&wallet=' + a.wallet : ''}`).then(x => { setData(x); setErr(null); }).catch(e => setErr(e.message)), [id, a.wallet]);
  useEffect(() => { if (!a.live) return; let busy = false; const f = () => { if (busy || document.hidden) return; busy = true; load().finally(() => { busy = false; }); }; f(); const i = setInterval(f, 1000); return () => clearInterval(i); }, [a.live, load]);
  const dc = d?.coins.find(c => c.id === id), c = a.live ? data?.coin : dc, trades = (a.live ? data?.trades : dc?.trades) ?? [], pos = (a.live ? data?.position : d?.pos[id]) ?? null, ph = c && phase(c);
  // Whoever has the page open when a coin finishes triggers the payouts for everyone.
  useEffect(() => { if (a.live && ph && ph !== 'open' && Date.now() - cranked.current > 30000 && (pos || ph === 'completed')) { cranked.current = Date.now(); api('crank', { coin: id }).then(load).catch(() => {}); } });
  if (!c) return <div className="mid"><Bar title="Coin" back /><p className="pad">{err ?? (a.live || !d ? 'Loading coin…' : 'No coin at this address. The demo may have restarted.')}</p></div>;
  const k = curve(c.target), mine = t => a.live ? t.who === a.wallet : t.who === 'You';
  return <><div className="mid split"><Bar title={c.symbol} back />
      <header className="row coinhead"><Face c={c} size={56} /><div className="grow"><h2>{c.name}</h2>{c.description && <p>{c.description}</p>}</div><div className="clock">{ph === 'open' ? <><b>{left(c)}</b><span className="muted">left to migrate</span></> : <span className={'chip ' + ph}>{words[ph]}</span>}</div></header>
      <Chart c={c} trades={trades} mine={mine} />
      <dl className="stats"><div><dt>Price since start</dt><dd>{k.rise(c.reserve).toFixed(2)}x</dd></div>{c.real ? <div><dt>Not launched on Dibs</dt><dd><a href={`https://pump.fun/coin/${c.real}`} target="_blank" rel="noreferrer">See the real coin</a></dd></div> : <div><dt>Creator</dt><dd>X verified, anonymous</dd></div>}</dl>
      {ph === 'migrated' && a.live && <p className="pad"><a className="btn" href={`https://raydium.io/swap/?inputMint=sol&outputMint=${c.mint}`} target="_blank" rel="noreferrer">Trade on Raydium</a></p>}
      <section className="trades"><h3 className="sub">Trades</h3>{trades.length ? <table><thead><tr><th>Who</th><th>Side</th><th className="n">SOL</th><th className="n">Tokens</th><th className="n">When</th></tr></thead><tbody>{trades.slice(-25).reverse().map((t, i) => <tr key={t.t + '' + i}><td>{mine(t) ? 'You' : a.live ? short(t.who) : t.who.slice(0, 4) + '…'}</td><td className={t.buy ? 'up' : 'down'}>{t.buy ? 'Buy' : 'Sell'}</td><td className="n">{fmtSol(t.sol)}</td><td className="n">{fmtTok(t.tokens)}</td><td className="n">{ago(t.t)}</td></tr>)}</tbody></table> : <p className="pad muted">No trades yet. The first 10 SOL all sell at the same price.</p>}</section>
    </div><aside className="side">
      {ph === 'open' ? <div ref={panel} className="tradebox"><Trade key={side} side={side} setSide={setSide} c={c} pos={pos} reload={load} /></div> : <Result c={c} ph={ph} pos={pos} id={id} reload={load} />}
      {ph === 'open' && <p className="small docknote">If it fails, you get your SOL back minus fees. If it migrates, you own the token and its risk. <Link href="/how">See how it works</Link></p>}
      {ph === 'open' && pos && (pos.tokens > 0 || pos.owed !== 0) && <Position c={c} pos={pos} onSell={side === 'buy' ? toSell : null} />}
      {!a.live && ph === 'open' && <div className="panel tools"><h3>Demo controls</h3><p>Skip the wait and see both endings.</p><button className="btn soft wide" onClick={() => { act.skip(id, true); scrollTo({ top: 0 }); }}>Make it migrate</button><button className="btn soft wide" onClick={() => { act.skip(id, false); scrollTo({ top: 0 }); }}>Let the 2 hours run out</button><button className="btn soft wide" onClick={() => { act.close(id, 'Closed in the demo'); scrollTo({ top: 0 }); }}>Close it as admin</button></div>}
    </aside></>;
}
const ago = t => { const s = Math.max(0, Date.now() / 1000 - t); return s < 60 ? `${s | 0}s` : s < 3600 ? `${s / 60 | 0}m` : `${s / 3600 | 0}h`; };
function Trade({ c, pos, reload, side, setSide }) {
  const a = useApp(), d = useDemo(), [v, setV] = useState(side === 'buy' ? '0.5' : '100'), [busy, setBusy] = useState(false), held = pos?.tokens ?? 0, x = Number(v.replace(',', '.')) || 0;
  const purse = a.live ? a.mine?.sol ?? 0 : d.sol, buy = side === 'buy', q = buy ? quoteBuy(c, x * SOL, held) : null, tokens = Math.min(held, Math.floor(held * Math.min(x, 100) / 100)), out = buy ? 0 : quoteSell(c, tokens);
  const go = async () => { if (a.step !== 'ready') return a.next(); setBusy(true);
    try { if (buy) { if (!q.tokens) throw new Error(q.capped ? 'You already hold the 2.5% maximum' : 'Enter an amount'); if (a.live) await a.run('buy', { coin: c.id, sol: q.sol, min: Math.floor(q.tokens * (q.capped ? .97 : .95)) }); else act.buy(c.id, x * SOL); a.say(`Bought ${fmtTok(q.tokens)} ${c.symbol}`); }
      else { if (!tokens) throw new Error('Enter how much to sell'); if (a.live) await a.run('sell', { coin: c.id, tokens, min: Math.floor(out * .95) }); else act.sell(c.id, tokens); a.say(`Sold ${fmtTok(tokens)} ${c.symbol}`); }
      if (a.live) reload(); } catch (e) { a.say(e.message, true); } setBusy(false); };
  const pick = setSide;
  return <div className="panel"><div className="seg" role="group" aria-label="Buy or sell"><button aria-pressed={buy} onClick={() => pick('buy')}>Buy</button><button aria-pressed={!buy} onClick={() => pick('sell')}>Sell</button></div>
    <label className="field"><span>{buy ? 'SOL to spend' : 'Percent of your bag'}</span><input inputMode="decimal" value={v} onChange={e => setV(e.target.value)} /><i>{buy ? 'SOL' : '%'}</i></label>
    <div className="row quick">{(buy ? ['0.1', '0.5', '1'] : ['25', '50', '100']).map(s => <button key={s} onClick={() => setV(s)}>{s}{buy ? '' : '%'}</button>)}{buy && <button onClick={() => setV(String(Math.floor(Math.min(purse / 1.01, quoteBuy(c, c.target, held).sol) / 1e6) / 1e3))}>Max bag</button>}</div>
    <p className="brief">{buy ? <><span>You get <b>{fmtTok(q.tokens)}</b></span><span>{q.capped && q.sol > 0 ? `2.5% limit: ${fmtSol(q.sol, 2)} SOL` : `Fee ${fmtSol(q.sol * FEE)}, not refunded`}</span></>
      : <><span>Back now <b>{fmtSol(Math.max(pos?.owed ?? 0, 0) - Math.max((pos?.owed ?? 0) - out, 0))} SOL</b></span><span>{out > Math.max(pos?.owed ?? 0, 0) && `+${fmtSol(out - Math.max(pos?.owed ?? 0, 0), 2)} if migrated, `}Fee {fmtSol(out * FEE, 3)}</span></>}</p>
    <dl className="lines">{buy ? <><div><dt>You get</dt><dd>{fmtTok(q.tokens)} {c.symbol}</dd></div><div><dt>Fee, non-refundable</dt><dd>{fmtSol(q.sol * FEE)} SOL</dd></div>{q.capped && q.sol > 0 && <div className="warn"><dt>Cut to the 2.5% limit</dt><dd>{fmtSol(q.sol)} SOL</dd></div>}</>
      : <><div><dt>Sells for</dt><dd>{fmtSol(out)} SOL</dd></div><div><dt>Back now</dt><dd>{fmtSol(Math.max(pos?.owed ?? 0, 0) - Math.max((pos?.owed ?? 0) - out, 0))} SOL</dd></div><div><dt>Pending, paid if it migrates</dt><dd>{fmtSol(Math.max(0, out - Math.max(pos?.owed ?? 0, 0)))} SOL</dd></div><div><dt>Fee, non-refundable</dt><dd>{fmtSol(out * FEE)} SOL</dd></div></>}</dl>
    <button className={'btn wide ' + (buy ? '' : 'sell')} disabled={busy || a.step === 'wait' || (!buy && !held && a.step === 'ready')} onClick={go}>{busy ? 'Waiting for Solana…' : a.step !== 'ready' ? stepLabel[a.step] : buy ? `Buy ${c.symbol}` : held ? `Sell ${c.symbol}` : 'Nothing to sell'}</button>
    <p className="muted small">If it fails, you get your SOL back minus fees. If it migrates, you own the token and its risk.</p></div>;
}
function Position({ c, pos, onSell }) {
  const worth = quoteSell(c, pos.tokens), gain = worth - pos.owed;
  return <div className="panel"><h3>Your position</h3><dl className="lines"><div><dt>You hold</dt><dd>{fmtTok(pos.tokens)} ({(pos.tokens / 1e13).toFixed(2)}%)</dd></div><div><dt>SOL locked</dt><dd>{fmtSol(Math.max(pos.owed, 0))}</dd></div><div><dt>{gain >= 0 ? 'Pending profit' : 'Down right now'}</dt><dd className={gain >= 0 ? 'up' : 'down'}>{fmtSol(gain)} SOL</dd></div></dl><p className="muted small">Profit is paid only if the coin migrates. If it doesn’t, your locked SOL comes back.</p>{onSell && pos.tokens > 0 && <button className="btn sell wide" style={{ marginTop: 14 }} onClick={onSell}>Sell {c.symbol}</button>}</div>;
}
function Result({ c, ph, pos, id, reload }) {
  const a = useApp(), [busy, setBusy] = useState(false), r = pos?.done, dead = ph === 'failed' || ph === 'closed';
  const get = async () => { setBusy(true); try { await a.run(dead ? 'refund' : 'claim', { coin: id }); a.say(dead ? 'Your SOL is back in your wallet' : 'Claimed to your wallet'); reload(); } catch (e) { a.say(e.message, true); } setBusy(false); };
  return <div className={'panel result ' + (dead ? 'back' : 'win')}><h2>{ph === 'completed' ? 'It made it. Moving to Raydium…' : ph === 'migrated' ? 'It made it.' : ph === 'closed' ? 'An admin closed this coin.' : 'It didn’t make it.'}</h2>
    {c.reason && <p>Reason: {c.reason}</p>}
    {r && (r.won ? <p>{r.tokens > 0 && <>You received <b>{fmtTok(r.tokens)} {c.symbol}</b>. </>}{r.back > 0 && <>Your profit of <b>{fmtSol(r.back)} SOL</b> was paid out. </>}</p> : <p><b>{fmtSol(r.back)} SOL</b> came back to you.{r.lost > 0 && ` Your pending profit of ${fmtSol(r.lost)} SOL was cancelled.`}</p>)}
    {!r && !pos && <p>{dead ? 'Everyone’s locked SOL goes back to their wallet.' : 'Holders get their tokens and profits.'}</p>}
    {a.live && pos && ph !== 'completed' && <><p>{dead ? <><b>{fmtSol(Math.max(pos.owed, 0))} SOL</b> is on its way back to you.</> : <>{fmtTok(pos.tokens)} {c.symbol}{pos.owed < 0 && ` and ${fmtSol(-pos.owed)} SOL profit`} on the way to you.</>} You can also collect it yourself.</p><button className="btn wide" disabled={busy} onClick={get}>{busy ? 'Waiting for Solana…' : dead ? 'Get my SOL back' : 'Claim'}</button></>}</div>;
}
