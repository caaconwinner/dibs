import { curve, SOL } from './curve';
const now = () => Date.now() / 1000;
// index of the first trade at or after t (trades are in time order)
const from = (tr, t) => { let a = 0, b = tr.length; while (a < b) { const m = a + b >> 1; tr[m].t < t ? a = m + 1 : b = m; } return a; };
export function change(c, trades, secs = 300) { // price change over the last few minutes, in percent
  if (!trades?.length) return null; const k = curve(c.target), i = from(trades, now() - secs), before = i > 0 ? trades[i - 1].r : 0; return (k.rise(c.reserve) / k.rise(before) - 1) * 100;
}
export const volume = trades => (trades ?? []).reduce((s, t) => s + t.sol, 0);
export function holders(trades) { const m = new Map(); for (const t of trades) m.set(t.who, (m.get(t.who) ?? 0) + (t.buy ? t.tokens : -t.tokens)); return [...m].filter(x => x[1] > 1e10).sort((a, b) => b[1] - a[1]); }
export function entry(trades, mine) { // average price you paid, as a market cap in SOL
  let s = 0, n = 0; for (const t of trades) if (mine(t) && t.buy) { s += t.sol; n += t.tokens; } return n ? s / n * 1e15 / SOL : null;
}
// Candles straight from the trades on the bonding curve. Values are the market cap in SOL. Quiet minutes are filled in, quiet seconds are left out, the way trading charts do it.
export function candles(c, trades, step, end) {
  const k = curve(c.target), out = [], fill = step >= 60; let last = k.cap(0), b = null;
  const open = time => { b = { time, open: last, high: last, low: last, close: last, vol: 0, up: 0 }; out.push(b); };
  open(Math.floor(c.created / step) * step);
  const move = t => { const s = Math.floor(t / step) * step; if (s <= b.time) return; if (fill) while (b.time + step < s) open(b.time + step); open(s); };
  for (const t of trades) { move(t.t); const p = k.cap(t.r); b.close = last = p; if (p > b.high) b.high = p; if (p < b.low) b.low = p; b.vol += t.sol / SOL; if (t.buy) b.up += t.sol / SOL; }
  if (fill && end) move(end); return out;
}
