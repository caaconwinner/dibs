'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp, api, stepLabel } from '@/components/app';
import { Flaps } from '@/components/flaps';
import { Face, Status, Fill } from '@/components/ui';
import { act } from '@/lib/demo';
import { fmtSol, SOL } from '@/lib/curve';
export default function Launch() {
  const a = useApp(), go = useRouter(), [f, setF] = useState({ name: '', symbol: '', description: '' }), [img, setImg] = useState(null), [busy, setBusy] = useState(false), pics = !a.live || a.cfg.uploads, target = a.live ? a.cfg.target : 85 * SOL;
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const submit = async e => { e.preventDefault(); if (a.step !== 'ready') return a.next(); setBusy(true);
    try { let id; if (a.live) { let uri = ''; if (a.cfg.uploads) { const d = new FormData(); Object.entries(f).forEach(x => d.append(...x)); if (img) d.append('image', img.file); uri = (await api('upload', d)).uri; } id = (await a.run('create', { ...f, uri })).coin; }
      else id = act.create({ ...f, image: img?.url }); go.push('/coin/' + id); } catch (x) { a.say(x.message, true); setBusy(false); } };
  const pick = e => { const file = e.target.files[0]; if (!file) return; if (file.size > 2e6) return a.say('The picture must be under 2 MB', true); const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 160; const s = Math.min(i.width, i.height); c.getContext('2d').drawImage(i, (i.width - s) / 2, (i.height - s) / 2, s, s, 0, 0, 160, 160); setImg({ file, url: c.toDataURL('image/jpeg', .85) }); }; i.onerror = () => a.say('Could not open that picture', true); i.src = URL.createObjectURL(file); };
  const c = { id: 'new', symbol: f.symbol.toUpperCase() || 'TICKER', name: f.name || 'Your coin', image: img?.url, status: 'open', target, reserve: 0, created: Date.now() / 1000 };
  return <main className="wrap page launch"><header className="top"><h1>Launch a coin</h1><p>It has 2 hours to collect {fmtSol(target)} SOL. If it doesn’t, everyone gets their SOL back. Your name and X handle are not shown.</p></header>
    <div className="launchgrid"><form onSubmit={submit}>
      {pics && <label className="pic">{img ? <img src={img.url} alt="Your picture" /> : <span>Add a picture</span>}<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={pick} /></label>}
      <label className="inp"><span>Name</span><input required maxLength={32} value={f.name} onChange={set('name')} /></label>
      <label className="inp"><span>Ticker</span><input required maxLength={10} pattern="[A-Za-z0-9]+" title="Letters and numbers only" value={f.symbol} onChange={set('symbol')} style={{ textTransform: 'uppercase' }} /></label>
      {pics && <label className="inp"><span>Description</span><input maxLength={120} value={f.description} onChange={set('description')} /></label>}
      <button className="btn buy wide" disabled={busy || a.step === 'wait'}>{busy ? 'Launching…' : a.step !== 'ready' ? stepLabel[a.step] : 'Launch coin'}</button><p className="hint">Name, ticker and picture can’t be changed later.</p></form>
      <div className="preview" aria-label="Preview"><h2>On the board</h2><div className="crow prev"><span className="who"><Face c={c} size={42} /><span><b className="tick">{c.symbol}</b><span className="mute name">{c.name}</span></span></span><span className="c-time"><Flaps text="2:00" /><small>h</small></span><span className="c-fill"><Fill c={c} /></span><span className="c-st"><Status c={c} /></span></div></div></div></main>;
}
