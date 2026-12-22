'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp, api, stepLabel, Bar } from '@/components/app';
import { act } from '@/lib/demo';
import { Pitch } from '@/components/feed';
import { fmtSol, SOL } from '@/lib/curve';
export default function Launch() {
  const a = useApp(), go = useRouter(), [f, setF] = useState({ name: '', symbol: '', description: '' }), [img, setImg] = useState(null), [busy, setBusy] = useState(false), pics = !a.live || a.cfg.uploads;
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const submit = async e => { e.preventDefault(); if (a.step !== 'ready') return a.next(); setBusy(true);
    try { let id; if (a.live) { let uri = ''; if (a.cfg.uploads) { const d = new FormData(); Object.entries(f).forEach(x => d.append(...x)); if (img) d.append('image', img.file); uri = (await api('upload', d)).uri; } id = (await a.run('create', { ...f, uri })).coin; }
      else id = act.create({ ...f, image: img?.url }); go.push('/coin/' + id); } catch (x) { a.say(x.message, true); setBusy(false); } };
  const pick = e => { const file = e.target.files[0]; if (!file) return; if (file.size > 2e6) return a.say('The picture must be under 2 MB', true); const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 160; const s = Math.min(i.width, i.height); c.getContext('2d').drawImage(i, (i.width - s) / 2, (i.height - s) / 2, s, s, 0, 0, 160, 160); setImg({ file, url: c.toDataURL('image/jpeg', .85) }); }; i.onerror = () => a.say('Could not open that picture', true); i.src = URL.createObjectURL(file); };
  return <><div className="mid"><Bar title="Launch a coin" /><form className="launch pad" onSubmit={submit}><p>It has 2 hours to collect {fmtSol(a.live ? a.cfg.target : 85 * SOL)} SOL. Your name and X handle are not shown.</p>
    <div>
      {pics && <label className="pic">{img ? <img src={img.url} alt="Your picture" /> : <span>Add a picture</span>}<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={pick} /></label>}
      <label className="field"><span>Name</span><input required maxLength={32} value={f.name} onChange={set('name')} /></label>
      <label className="field"><span>Ticker</span><input required maxLength={10} pattern="[A-Za-z0-9]+" title="Letters and numbers only" value={f.symbol} onChange={set('symbol')} style={{ textTransform: 'uppercase' }} /></label>
      {pics && <label className="field"><span>Description</span><input maxLength={120} value={f.description} onChange={set('description')} /></label>}
      <button className="btn wide" disabled={busy || a.step === 'wait'}>{busy ? 'Launching…' : a.step !== 'ready' ? stepLabel[a.step] : 'Launch coin'}</button>
      <p className="muted small">Name, ticker and picture can’t be changed later.</p></div></form></div><aside className="side"><Pitch target={a.live ? a.cfg.target : 85 * SOL} /></aside></>;
}
