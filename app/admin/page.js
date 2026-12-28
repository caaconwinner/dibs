'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useApp, api, useTick } from '@/components/app';
import { phase, fmtSol } from '@/lib/curve';
import { clock, secsLeft } from '@/components/ui';
export default function Admin() {
  const a = useApp(), [list, setList] = useState([]), [busy, setBusy] = useState(''); useTick();
  const load = () => api('coins').then(setList).catch(e => a.say(e.message, true)); useEffect(() => { if (a.live) load(); }, [a.live]); // eslint-disable-line
  if (!a.live) return <main className="wrap page"><header className="top"><h1>Admin</h1></header><p>Admin tools work once the site is live. In the demo, use the controls on a coin’s page.</p></main>;
  if (a.wallet !== a.cfg.admin) return <main className="wrap page"><header className="top"><h1>Admin</h1></header><p>Connect the admin wallet to use this page.</p></main>;
  const now = Date.now() / 1000, act = async (action, c, x) => { setBusy(c.id); try { await a.run(action, { coin: c.id, ...x }); a.say('Done'); if (action !== 'announceClose') await api('crank', { coin: c.id }).catch(() => {}); load(); } catch (e) { a.say(e.message, true); } setBusy(''); };
  return <main className="wrap page"><header className="top"><h1>Admin</h1></header><p>Closing a coin sends all locked SOL back and cancels pending profits. Fees are kept.</p>
    <ul className="admin">{list.filter(c => phase(c) === 'open').map(c => { const quiet = now - c.highAt, dead = c.reserve < c.target / 85 * 40 && quiet >= 1800;
      return <li key={c.id} className="panel"><div className="grow"><Link href={'/coin/' + c.id}><b>{c.name}</b></Link><p className="mute">{fmtSol(c.reserve)} of {fmtSol(c.target)} SOL, {clock(secsLeft(c)).t} left, last new high {quiet / 60 | 0} min ago</p></div>
        {c.closeAt ? <button className="btn line" disabled={busy === c.id || now < c.closeAt} onClick={() => act('finishClose', c)}>{now < c.closeAt ? `Close in ${Math.ceil((c.closeAt - now) / 60)} min` : 'Close now'}</button> : <button className="btn line" disabled={busy === c.id || !dead} title={dead ? '' : 'Needs under 40/85 of the target and 30 minutes without a new high'} onClick={() => act('announceClose', c)}>Close dead coin</button>}
        <button className="btn sell" disabled={busy === c.id} onClick={() => { const reason = prompt('Emergency close. Reason (public):'); if (reason) act('emergencyClose', c, { reason }); }}>Emergency close</button></li>; })}</ul></main>;
}
