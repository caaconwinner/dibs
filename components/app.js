'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ConnectionProvider, WalletProvider, useWallet } from '@solana/wallet-adapter-react';
import { Transaction } from '@solana/web3.js';
import { SOL, fmtSol, short } from '@/lib/curve';
import { Icon, Mark, Face } from './ui';
import * as demo from '@/lib/demo';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
const none = []; // wallets announce themselves to the page, so no list is needed
export async function api(path, body) {
  const r = await fetch('/api/' + path, body ? { method: 'POST', ...(body instanceof FormData ? { body } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) } : undefined);
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'The site did not answer. Try again.'); return j;
}
export function useTick(ms = 1000) { const [, f] = useState(0); useEffect(() => { const i = setInterval(() => f(x => x + 1), ms); return () => clearInterval(i); }, [ms]); }

export function Providers({ children }) {
  return <ConnectionProvider endpoint="https://api.mainnet-beta.solana.com"><WalletProvider wallets={none} autoConnect><Inner>{children}</Inner></WalletProvider></ConnectionProvider>;
}
function Inner({ children }) {
  const [cfg, setCfg] = useState(null), [me, setMe] = useState({ x: false }), [mine, setMine] = useState(null), [toast, setToast] = useState(null), [picker, setPicker] = useState(false);
  const w = useWallet(), wallet = w.publicKey?.toBase58(), hide = useRef();
  const say = useCallback((text, bad) => { setToast({ text, bad }); clearTimeout(hide.current); hide.current = setTimeout(() => setToast(null), 6000); }, []);
  useEffect(() => { api('config').then(setCfg).catch(e => setCfg({ mode: 'error', error: e.message }));
    const e = new URLSearchParams(location.search).get('login'); if (e) { say({ young: 'Your X account must be at least 1 month old.', cancelled: 'X login was cancelled.', failed: 'X login did not work. Try again.' }[e] ?? 'X login did not work.', true); history.replaceState(null, '', location.pathname); } }, [say]);
  const [usd, setUsd] = useState(null); // dollars per SOL; everything falls back to SOL without it
  useEffect(() => { const f = () => { if (!document.hidden) api('price').then(p => setUsd(p.usd || null)).catch(() => {}); }; f(); const i = setInterval(f, 60000); return () => clearInterval(i); }, []);
  const live = cfg?.mode === 'live';
  const refresh = useCallback(async () => { if (!live) return; const x = await api('x/me'); setMe(x); setMine(wallet ? await api('mine?wallet=' + wallet) : null); }, [live, wallet]);
  useEffect(() => { refresh().catch(() => {}); const i = setInterval(() => refresh().catch(() => {}), 15000); return () => clearInterval(i); }, [refresh]);
  const run = useCallback(async (action, body = {}) => { // build on the server, sign in the wallet, send
    if (!wallet) throw new Error('Connect a wallet first');
    const b = await api('tx', { action, wallet, ...body }); let signed;
    try { signed = await w.signTransaction(Transaction.from(Uint8Array.from(atob(b.tx), c => c.charCodeAt(0)))); } catch { throw new Error('You cancelled it in your wallet'); }
    await api('send', { tx: btoa(String.fromCharCode(...signed.serialize())) }); refresh().catch(() => {}); return b;
  }, [wallet, w, refresh]);
  const step = !live ? 'ready' : !wallet ? 'connect' : !me.x ? 'x' : !mine ? 'wait' : !mine.linked ? 'link' : !mine.linkedToMe ? 'mismatch' : 'ready';
  const next = async () => {
    if (step === 'connect') return setPicker(true);
    if (step === 'x') { location.href = '/api/x/login?back=' + encodeURIComponent(location.pathname); return; }
    if (step === 'link') try { await run('link'); say('Wallet linked. You can trade now.'); } catch (e) { say(e.message, true); }
    if (step === 'mismatch') say('This wallet is linked to a different X account. Log in with that account, or use another wallet.', true);
  };
  const v = useMemo(() => ({ cfg, live, usd, wallet, mine, step, next, run, say, refresh, disconnect: w.disconnect }), [cfg, live, usd, wallet, mine, step, run, refresh]); // eslint-disable-line
  const down = !cfg || cfg.mode === 'error';
  return <Ctx.Provider value={v}><Head />
    {down ? <main className="wrap"><p className={'empty ' + (cfg ? 'down' : '')}>{cfg?.error ?? 'Loading…'}</p></main> : children}
    <Tabs />{picker && <Picker close={() => setPicker(false)} />}
    <div className="toasts" role="status" aria-live="polite">{toast && <p className={'toast' + (toast.bad ? ' bad' : '')}>{toast.text}</p>}</div>
  </Ctx.Provider>;
}
export const stepLabel = { connect: 'Connect wallet', x: 'Log in with X', link: 'Link wallet to X', wait: 'Checking wallet…', mismatch: 'Wrong X account' };
const links = [['/', 'live', 'Live'], ['/bonded', 'bonded', 'Bonded'], ['/launch', 'launch', 'Launch'], ['/how', 'how', 'How it works'], ['/wallet', 'wallet', 'Wallet']];
const here = (path, href) => path === href ? 'page' : undefined;
function Head() {
  const a = useApp(), path = usePathname(), demo = a.cfg && !a.live && a.cfg.mode !== 'error';
  return <>{demo && <p className="demo"><span className="long">Demo with play money. The coins are real pump.fun coins, but every price and trade here is simulated.</span><span className="short">Demo: real pump.fun coins, simulated trading</span></p>}
    <header className="head"><Link href="/" className="logo" aria-label="Dibs, live coins"><img src="/chair.png" alt="" width="40" height="40" /><Mark /></Link>
      <nav aria-label="Main">{links.filter(l => l[0] !== '/launch').map(([h, , t]) => <Link key={h} href={h} aria-current={here(path, h)}>{t}</Link>)}{a.live && a.wallet === a.cfg.admin && <Link href="/admin" aria-current={here(path, '/admin')}>Admin</Link>}</nav>
      <Tape /><Link href="/launch" className="btn small launchbtn">Launch a coin</Link><Purse /></header></>;
}
// The newest trade anywhere on the street, one line, in the bar at the top.
function Tape() {
  const d = useDemo(), a = useApp(); if (a.live || !d) return <span className="tape" />; let t = null, c = null;
  for (const x of d.coins) { const l = x.trades.at(-1); if (l && !x.completed && (!t || l.t > t.t)) { t = l; c = x; } }
  return <span className="tape" aria-hidden="true">{t && <Link tabIndex={-1} key={t.t + t.who} href={'/coin/' + c.id}><Face c={c} size={20} /><b>{t.who.slice(0, 4)}</b> <i className={t.buy ? 'up' : 'down'}>{t.buy ? 'bought' : 'sold'}</i> <span className="num">{fmtSol(t.sol, 2)} SOL</span> of <b>{c.symbol}</b></Link>}</span>;
}
function Tabs() { const path = usePathname(); return <nav className="tabs" aria-label="Main">{links.map(([h, i, t]) => <Link key={h} href={h} aria-current={here(path, h)} className={i}><Icon n={i} /><span>{i === 'how' ? 'How' : t}</span></Link>)}</nav>; }
function Purse() {
  const a = useApp(), d = useDemo(); if (!a.cfg || a.cfg.mode === 'error') return null;
  if (!a.live) return <Link href="/wallet" className="purse"><b className="num">{fmtSol(d?.sol ?? 10 * SOL, 2)} SOL</b><span>play money</span></Link>;
  return a.step === 'ready' ? <button className="purse" onClick={() => a.disconnect()} title="Disconnect wallet"><b className="num">{fmtSol(a.mine.sol, 2)} SOL</b><span>{short(a.wallet)}</span></button> : <button className="btn small" disabled={a.step === 'wait'} onClick={a.next}>{stepLabel[a.step]}</button>;
}
export const useDemo = () => useSyncExternalStore(demo.subscribe, demo.snapshot, () => null);
function Picker({ close }) {
  const { wallets, select, connect, wallet } = useWallet(), a = useApp(), ref = useRef(), seen = wallets.filter(w => w.readyState === 'Installed' || w.readyState === 'Loadable');
  useEffect(() => { ref.current.showModal(); }, []);
  useEffect(() => { if (a.wallet) close(); }, [a.wallet, close]);
  useEffect(() => { if (wallet) connect().catch(() => {}); }, [wallet, connect]);
  return <dialog ref={ref} onClose={close} className="sheet"><h2>Connect a wallet</h2>
    {seen.length ? seen.map(w => <button key={w.adapter.name} className="btn line wide wal" onClick={() => select(w.adapter.name)}><img src={w.adapter.icon} alt="" width="24" height="24" />{w.adapter.name}</button>)
      : <p>No Solana wallet found in this browser. Install Phantom or Solflare. On a phone, open this page inside your wallet app.</p>}
    <button className="link" onClick={() => ref.current.close()}>Cancel</button></dialog>;
}
