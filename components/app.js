'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ConnectionProvider, WalletProvider, useWallet } from '@solana/wallet-adapter-react';
import { Transaction } from '@solana/web3.js';
import { NAME, SOL, fmtSol, short } from '@/lib/curve';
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
  return <Ctx.Provider value={v}>
    <div className="shell"><Rail />
      {!cfg || cfg.mode === 'error' ? <main className="page"><div className="mid"><p className={cfg ? 'pad down' : 'pad muted'}>{cfg?.error ?? 'Loading coins…'}</p></div></main> : <main className="page">{children}</main>}</div>
    {picker && <Picker close={() => setPicker(false)} />}
    <div className="toasts" role="status" aria-live="polite">{toast && <p className={'toast' + (toast.bad ? ' bad' : '')}>{toast.text}</p>}</div>
  </Ctx.Provider>;
}
export const stepLabel = { connect: 'Connect wallet', x: 'Log in with X', link: 'Link wallet to X', wait: 'Checking wallet…', mismatch: 'Wrong X account' };
export function Mark({ eyes }) { return <svg viewBox="0 0 40 40" aria-hidden="true" className="mark"><path d="M9 4h9c12 0 19 6.5 19 16s-7 16-19 16H9c-3.5 0-5-1.5-5-5V9c0-3.5 1.5-5 5-5Z" />{eyes && <g className="eyes"><circle cx="17" cy="18" r="2.6" /><circle cx="27" cy="18" r="2.6" /></g>}</svg>; }
const icons = { home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', how: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.5 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.7M12 16.6v.1', mine: 'M4 7h15v12H4zM4 7l11-3v3M15 13h1', admin: 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z', plus: 'M12 5v14M5 12h14' };
const Icon = ({ n }) => <svg viewBox="0 0 24 24" aria-hidden="true" className="ico"><path d={icons[n]} /></svg>;
function Rail() {
  const a = useApp(), path = usePathname(), link = (href, n, label) => <Link href={href} aria-label={label} title={label} aria-current={path === href ? 'page' : undefined} className={n === 'plus' ? 'add' : ''}><Icon n={n} /></Link>;
  return <nav className="rail" aria-label="Main"><Link href="/" className="brand" aria-label={NAME + ' home'}><Mark eyes /></Link>{link('/', 'home', 'Home')}{link('/how', 'how', 'How it works')}{link('/mine', 'mine', 'Your coins')}{a.live && a.wallet === a.cfg.admin && link('/admin', 'admin', 'Admin')}{link('/launch', 'plus', 'Launch a coin')}</nav>;
}
export function Bar({ title, back }) {
  const a = useApp();
  return <><header className="bar">{back && <Link href="/" className="round" aria-label="Back to all coins"><svg viewBox="0 0 24 24" className="ico" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></Link>}<h1>{title}</h1><Theme />
    {!a.live ? <DemoPurse /> : a.step === 'ready' ? <button className="purse" onClick={() => a.disconnect()} title="Disconnect wallet"><b>{fmtSol(a.mine.sol)} SOL</b><span>{short(a.wallet)}</span></button> : <button className="btn" disabled={a.step === 'wait'} onClick={a.next}>{stepLabel[a.step]}</button>}</header>
    {!a.live && <p className="demo"><span className="long">Demo: play money. Coins are real pump.fun coins, but prices and trades here are simulated.</span><span className="short">Demo: real pump.fun coins, simulated trading</span></p>}</>;
}
export const useDemo = () => useSyncExternalStore(demo.subscribe, demo.snapshot, () => null);
function Theme() { // follows the device until the visitor picks one
  const flip = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; document.querySelectorAll('meta[name=theme-color]').forEach(m => m.setAttribute('content', t === 'dark' ? '#07111D' : '#8EC5F5')); try { localStorage.setItem('dibs-theme', t); } catch {} };
  return <button className="theme" onClick={flip} aria-label="Switch between light and dark" title="Light or dark"><svg viewBox="0 0 24 24" className="ico moon" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" /></svg><svg viewBox="0 0 24 24" className="ico sun" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" /></svg></button>;
}
function DemoPurse() { const s = useDemo(); return <span className="purse"><b>{fmtSol(s?.sol ?? 10 * SOL)} SOL</b><span>play money</span></span>; }
function Picker({ close }) {
  const { wallets, select, connect, wallet } = useWallet(), a = useApp(), ref = useRef(), seen = wallets.filter(w => w.readyState === 'Installed' || w.readyState === 'Loadable');
  useEffect(() => { ref.current.showModal(); }, []);
  useEffect(() => { if (a.wallet) close(); }, [a.wallet, close]);
  useEffect(() => { if (wallet) connect().catch(() => {}); }, [wallet, connect]);
  return <dialog ref={ref} onClose={close} className="sheet"><h2>Connect a wallet</h2>
    {seen.length ? seen.map(w => <button key={w.adapter.name} className="btn soft wide wal" onClick={() => select(w.adapter.name)}><img src={w.adapter.icon} alt="" width="24" height="24" />{w.adapter.name}</button>)
      : <p>No Solana wallet found in this browser. Install Phantom or Solflare. On a phone, open this page inside your wallet app.</p>}
    <button className="link" onClick={() => ref.current.close()}>Cancel</button></dialog>;
}
