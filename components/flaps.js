'use client';
import { useEffect, useRef, useState } from 'react';
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// One split-flap tile. When its letter changes, the top half falls over the old one, like on a departure board.
function Flap({ ch, spin, delay }) {
  const [s, set] = useState({ a: spin ? ' ' : ch, b: null, n: 0 }), cur = useRef(spin ? ' ' : ch);
  useEffect(() => {
    if (cur.current === ch) return; if (calm()) { cur.current = ch; set(x => ({ a: ch, b: null, n: x.n + 1 })); return; }
    const steps = [...Array.from({ length: spin ?? 0 }, () => AZ[Math.random() * 26 | 0]), ch], timers = [];
    steps.forEach((x, i) => timers.push(setTimeout(() => { const old = cur.current; cur.current = x; set(q => ({ a: x, b: old, n: q.n + 1 })); }, (delay ?? 0) + i * 110)));
    return () => timers.forEach(clearTimeout);
  }, [ch, spin, delay]);
  return <span className="flap"><i className="t"><b>{s.a}</b></i><i className="b" key={'b' + s.n}><b>{s.b ?? s.a}</b></i>{s.b !== null && <><i className="t ft" key={'x' + s.n}><b>{s.b}</b></i><i className="b fb" key={'y' + s.n}><b>{s.a}</b></i></>}</span>;
}
export function Flaps({ text, className = '', spin, label }) {
  return <span className={'flaps ' + className} role="img" aria-label={label ?? text}>{[...text].map((ch, i) => ch === ':' ? <span key={i} className="colon">:</span> : <Flap key={i} ch={ch} spin={spin ? spin + i * 2 : 0} delay={spin ? i * 90 : 0} />)}</span>;
}
