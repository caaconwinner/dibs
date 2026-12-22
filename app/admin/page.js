'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useApp, api, useTick, Bar } from '@/components/app';
import { phase, fmtSol } from '@/lib/curve';
import { left } from '@/components/coin';
export default function Admin() {
  const a = useApp(), [list, setList] = useState([]), [busy, setBusy] = useState(''); useTick();
  const load = () => api('coins').then(setList).catch(e => a.say(e.message, true)); useEffect(() => { if (a.live) load(); }, [a.live]); // eslint-disable-line
  if (!a.live) return <div className="mid"><Bar title="Admin" /><p className="pad">Admin tools work once the site is live. In the demo, use the controls on a coin’s page.</p></div>;
  if (a.wallet !== a.cfg.admin) return <div className="mid"><Bar title="Admin" /><p className="pad">Connect the admin wallet to use this page.</p></div>;
  const now = Date.now() / 1000, act = async (action, c, x) => { setBusy(c.id); try { await a.run(action, { coin: c.id, ...x }); a.say('Done'); if (action !== 'announceClose') await api('crank', { coin: c.id }).catch(() => {}); load(); } catch (e) { a.say(e.message, true); } setBusy(''); };
  return <div className="mid"><Bar title="Admin" /><p className="pad">Closing a coin sends all locked SOL back and cancels pending profits. Fees are kept.</p>
    <ul className="admin">{list.filter(c => phase(c) === 'open').map(c => { const quiet = now - c.highAt, dead = c.reserve < c.target / 85 * 40 && quiet >= 1800;
      return <li key={c.id} className="panel"><div className="grow"><Link href={'/coin/' + c.id}><b>{c.name}</b></Link><p className="muted">{fmtSol(c.reserve)} of {fmtSol(c.target)} SOL, {left(c)} left, last new high {quiet / 60 | 0} min ago</p></div>
        {c.closeAt ? <button className="btn soft" disabled={busy === c.id || now < c.closeAt} onClick={() => act('finishClose', c)}>{now < c.closeAt ? `Close in ${Math.ceil((c.closeAt - now) / 60)} min` : 'Close now'}</button> : <button className="btn soft" disabled={busy === c.id || !dead} title={dead ? '' : 'Needs under 40/85 of the target and 30 minutes without a new high'} onClick={() => act('announceClose', c)}>Close dead coin</button>}
        <button className="btn sell" disabled={busy === c.id} onClick={() => { const reason = prompt('Emergency close. Reason (public):'); if (reason) act('emergencyClose', c, { reason }); }}>Emergency close</button></li>; })}</ul></div>;
}
