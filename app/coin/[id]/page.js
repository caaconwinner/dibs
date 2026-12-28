'use client';
import Link from 'next/link';
import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useDemo, useTick, api } from '@/components/app';
import Chart from '@/components/chart';
import { Flaps } from '@/components/flaps';
import { Face, Fill, Gain, Status, Icon, secsLeft, long, ago, lasted } from '@/components/ui';
import { Cap, Delta } from '@/components/board';
import { Ticket, Result, ends } from '@/components/trade';
import { curve, phase, quoteSell, fmtSol, fmtTok, short } from '@/lib/curve';
import { change, holders, volume } from '@/lib/stats';
import { act } from '@/lib/demo';
export default function CoinPage({ params }) {
  const { id } = use(params), a = useApp(), d = useDemo(), [data, setData] = useState(null), [err, setErr] = useState(null), cranked = useRef(0), [side, setSide] = useState('buy'), [tab, setTab] = useState('trades'); useTick();
  useEffect(() => { scrollTo(0, 0); if (new URLSearchParams(location.search).get('side') === 'sell') setSide('sell'); }, [id]);
  const load = useCallback(() => api(`coin?id=${id}${a.wallet ? '&wallet=' + a.wallet : ''}`).then(x => { setData(x); setErr(null); }).catch(e => setErr(e.message)), [id, a.wallet]);
  useEffect(() => { if (!a.live) return; let busy = false; const f = () => { if (busy || document.hidden) return; busy = true; load().finally(() => { busy = false; }); }; f(); const i = setInterval(f, 1000); return () => clearInterval(i); }, [a.live, load]);
  const dc = d?.coins.find(c => c.id === id), c = a.live ? data?.coin : dc, trades = (a.live ? data?.trades : dc?.trades) ?? [], pos = (a.live ? data?.position : d?.pos[id]) ?? null, ph = c && phase(c);
  // Whoever has the page open when a coin finishes triggers the payouts for everyone.
  useEffect(() => { if (a.live && ph && ph !== 'open' && Date.now() - cranked.current > 30000 && (pos || ph === 'completed')) { cranked.current = Date.now(); api('crank', { coin: id }).then(load).catch(() => {}); } });
  const mine = useCallback(t => a.live ? t.who === a.wallet : t.who === 'You', [a.live, a.wallet]), own = useMemo(() => holders(trades), [trades.length, id]); // eslint-disable-line
  if (!c) return <main className="wrap"><p className="empty">{err ?? (a.live || !d ? 'Loading coin…' : <>No coin at this address. The demo may have restarted. <Link href="/">Back to live coins</Link></>)}</p></main>;
  const open = ph === 'open', s = secsLeft(c), k = curve(c.target), has = pos && !pos.done && (pos.tokens > 0 || pos.owed !== 0), who = t => mine(t) ? 'You' : a.live ? short(t.who) : t.who.slice(0, 4) + '…', vol = volume(trades);
  const tabs = [['trades', 'Trades', trades.length], ['holders', 'Holders', own.length], ['bag', 'Your bag'], ['about', 'About']];
  return <main className={'coin' + (open ? ' open' : '')}><header className="strip">
      <Link href="/" className="backlink" aria-label="Back to live coins"><Icon n="back" /></Link><Face c={c} size={44} /><div className="id"><h1>{c.symbol}</h1><p className="mute">{c.name}</p></div>
      <div className={'timer' + (open && s < 900 ? ' soon' : '')}>{open ? <><Flaps text={long(s)} label={long(s) + ' left to bond'} /><small>left to bond</small></> : <><Status c={c} /><small>{c.completed ? `after ${lasted(c.completed - c.created)}` : ''}</small></>}</div>
      <dl className="facts"><div><dt>Market cap</dt><dd><Cap c={c} usd={a.usd} /></dd></div><div className="f-chg"><dt>5 min</dt><dd><Delta v={change(c, trades)} /></dd></div><div className="f-fill"><dt>SOL collected</dt><dd><Fill c={c} /></dd></div><div className="f-more"><dt>Volume</dt><dd className="num">{fmtSol(vol, 0)} SOL</dd></div><div className="f-more"><dt>Holders</dt><dd className="num">{own.length}</dd></div><div className="f-more"><dt>Since launch</dt><dd className="num">{k.rise(c.reserve).toFixed(2)}x</dd></div></dl></header>
    <div className="desk"><div className="left"><Chart key={c.id} c={c} trades={trades} mine={mine} />
      {!a.live && open && <div className="phoneonly panel skip"><h2>Skip the wait</h2><button className="btn line" onClick={() => { act.skip(id, true); scrollTo(0, 0); }}>Make it bond</button><button className="btn line" onClick={() => { act.skip(id, false); scrollTo(0, 0); }}>Let time run out</button></div>}
      <section className="below"><div className="tabsrow" role="group" aria-label="Details">{tabs.map(([v, t, n]) => <button key={v} aria-pressed={tab === v} onClick={() => setTab(v)}>{t}{n !== undefined && <span className="num"> {n.toLocaleString('en-US')}</span>}</button>)}</div>
        {tab === 'trades' && (trades.length ? <table className="data"><thead><tr><th>Time</th><th>Side</th><th className="n">SOL</th><th className="n">Tokens</th><th className="n">Wallet</th></tr></thead><tbody>{trades.slice(-40).reverse().map((t, i) => <tr key={trades.length - i} className={mine(t) ? 'me' : ''}><td className="num mute">{ago(t.t)}</td><td className={t.buy ? 'up' : 'down'}>{t.buy ? 'Buy' : 'Sell'}</td><td className="n num">{fmtSol(t.sol, 3)}</td><td className="n num">{fmtTok(t.tokens)}</td><td className="n num mute">{who(t)}</td></tr>)}</tbody></table> : <p className="empty">No trades yet. The first 10 SOL all sell at the same price.</p>)}
        {tab === 'holders' && (own.length ? <><p className="hint">Nobody can hold more than 2.5%. The 10 biggest hold {(own.slice(0, 10).reduce((x, h) => x + h[1], 0) / 1e13).toFixed(1)}%.</p><table className="data"><thead><tr><th>Wallet</th><th className="n">Tokens</th><th className="n">Share</th><th className="barcol"><span className="sr">Share of the 2.5% limit</span></th></tr></thead><tbody>{own.slice(0, 25).map(([w, n]) => <tr key={w} className={mine({ who: w }) ? 'me' : ''}><td className="num">{who({ who: w })}</td><td className="n num">{fmtTok(n)}</td><td className="n num">{(n / 1e13).toFixed(2)}%</td><td className="barcol"><span className="track"><i style={{ transform: `scaleX(${Math.min(1, n / 25e12)})` }} /></span></td></tr>)}</tbody></table></> : <p className="empty">Nobody holds this coin yet.</p>)}
        {tab === 'bag' && (has ? <Bag c={c} pos={pos} open={open} onSell={() => { setSide('sell'); scrollTo({ top: 0, behavior: 'smooth' }); }} /> : <p className="empty">{pos?.done ? 'This coin has finished. Your result is on the ticket.' : 'You don’t hold this coin.'}</p>)}
        {tab === 'about' && <div className="about">{c.description && <p>{c.description}</p>}{c.real ? <p>The real {c.symbol} was launched on pump.fun, not on Dibs. Everything traded here is simulated. <a href={`https://pump.fun/coin/${c.real}`} target="_blank" rel="noreferrer">See the real coin</a></p> : <p>The creator has a verified X account and stays anonymous.</p>}
          </div>}</section></div>
      <aside className="right">{open ? <div className="dock"><Ticket c={c} pos={pos} side={side} setSide={setSide} reload={load} /></div> : <Result c={c} ph={ph} pos={pos} id={id} reload={load} />}
        {ph === 'migrated' && a.live && <a className="btn line wide" href={`https://raydium.io/swap/?inputMint=sol&outputMint=${c.mint}`} target="_blank" rel="noreferrer">Trade on Raydium</a>}
        {open && has && <div className="deskonly panel"><h2>Your bag</h2><Bag c={c} pos={pos} open onSell={() => setSide('sell')} /></div>}
        {!a.live && open && <div className="deskonly panel democtl"><h2>Skip the wait</h2><p className="mute">This is a demo, so you can jump to either ending.</p><button className="btn line wide" onClick={() => act.skip(id, true)}>Make it bond</button><button className="btn line wide" onClick={() => act.skip(id, false)}>Let the 2 hours run out</button></div>}</aside></div></main>;
}
function Bag({ c, pos, open, onSell }) {
  const worth = quoteSell(c, pos.tokens), gain = worth - pos.owed, e = ends(pos.tokens, pos.owed);
  return <div className="bag"><dl className="pairs"><div><dt>You hold</dt><dd className="num">{pos.tokens ? `${fmtTok(pos.tokens)} (${(pos.tokens / 1e13).toFixed(2)}%)` : 'Sold'}</dd></div><div><dt>Worth now</dt><dd className="num">{fmtSol(worth, 3)} SOL</dd></div><div><dt>Up or down</dt><dd><Gain v={gain} d={3} /></dd></div>
    <div><dt>If it bonds</dt><dd className="num">{e.tokens ? `${fmtTok(e.tokens)} ${c.symbol}` : e.lost ? <span className="down">{fmtSol(e.lost, 3)} SOL lost</span> : ''}{e.profit > 0 && <>{e.tokens ? ', ' : ''}+{fmtSol(e.profit, 3)} SOL</>}</dd></div><div><dt>If it doesn’t</dt><dd className="num amber">{e.back > 0 ? `${fmtSol(e.back, 3)} SOL back` : 'Profit cancelled'}</dd></div></dl>{open && pos.tokens > 0 && <button className="btn line wide" onClick={onSell}>Sell</button>}</div>;
}
