'use client';
// Play-money version. Everything runs in the visitor's browser with the same price curve and rules.
import { curve, quoteBuy, quoteSell, phase, DURATION, SOL, FEE } from './curve';
const KEY = 'dibs-demo-1', now = () => Date.now() / 1000, T = 85 * SOL;
let S, subs = new Set(), timer;
const rnd = (a, b) => a + Math.random() * (b - a);
const fake = () => Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789'[Math.random() * 57 | 0]).join('');
const seeds = [['Sunscreen Granny', 'GRANNY', 'She thought SOL was sunscreen.', 5400, 1.12], ['Lost Umbrella', 'BROLLY', 'Left on a bus. Trades like it.', 3100, 0.42], ['Office Plant', 'FERN', 'Nobody waters it. Still alive.', 1500, 0.95], ['Third Sock', 'SOCK', 'There were only ever two.', 4300, 0.2], ['Night Tram', 'TRAM', 'Runs at 3 a.m. for no reason.', 500, 0.7], ['Polite Goose', 'GOOSE', 'Says sorry before it bites.', 7600, 1.4], ['Flat Tyre', 'PSSST', 'Going nowhere, slowly.', 7900, 0.3]];
function bot(c, t, pull) { // one simulated trade; `pull` is how keen the crowd is
  const mine = S.pos[c.id]?.tokens ?? 0, crowd = c.sold - mine;
  if (Math.random() < 0.34 / Math.max(pull, .3) && crowd > 1e12) {
    const k = Math.min(crowd, Math.floor(rnd(.005, .022) * 1e15 * rnd(.2, 1))), sol = quoteSell(c, k); push(c, false, sol, k, t, fake());
  } else { const q = quoteBuy(c, Math.max(2e7, rnd(.05, 1.6) * SOL * pull)); if (q.tokens > 0) push(c, true, q.sol, q.tokens, t, fake()); }
}
function push(c, buy, sol, tokens, t, who) {
  c.reserve += buy ? sol : -sol; c.sold += buy ? tokens : -tokens;
  if (c.reserve > c.high) { c.high = c.reserve; c.highAt = t; }
  c.trades.push({ t, r: c.reserve, buy, sol, tokens, who }); if (c.trades.length > 900) c.trades.splice(1, 1);
  if (c.reserve >= c.target) { c.status = 'migrated'; c.completed = t; settle(c); }
}
function run(c, from, to) { let t = from; while (c.status === 'open') { t += rnd(6, 60) / Math.max(c.pull, .4); if (t > to) break; bot(c, t, c.pull); } }
function settle(c) { // pay the player once a coin is finished
  const p = S.pos[c.id]; if (!p || p.done) return; const won = c.status === 'migrated', back = won ? Math.max(-p.owed, 0) : Math.max(p.owed, 0);
  S.sol += back; p.done = { won, back, tokens: won ? p.tokens : 0, lost: won ? 0 : Math.max(-p.owed, 0) };
}
const make = (name, symbol, description, age, pull, creator = fake()) => ({ id: fake() + fake(), name, symbol, description, creator, pull, status: 'open', target: T, reserve: 0, sold: 0, created: now() - age, completed: 0, high: 0, highAt: now() - age, closeAt: 0, trades: [] });
function reset() { S = { sol: 10 * SOL, pos: {}, coins: [] }; for (const s of seeds) { const c = make(...s); S.coins.push(c); run(c, c.created, Math.min(now(), c.created + DURATION)); } tidy(); save(); }
function tidy() { for (const c of S.coins) if (c.status === 'open' && phase(c) === 'failed') { c.status = 'failed'; settle(c); } }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const emit = () => { S = { ...S }; save(); subs.forEach(f => f()); };
export function start() {
  if (S) return; try { S = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (!S?.coins?.some(c => phase(c) === 'open')) { const old = S; reset(); if (old?.sol) S.sol = Math.max(old.sol, SOL); }
  for (const c of S.coins) if (c.status === 'open') run(c, Math.max(c.trades.at(-1)?.t ?? c.created, c.created), Math.min(now(), c.created + DURATION));
  tidy(); timer = setInterval(() => { if (document.hidden) return; let hit = false; for (const c of S.coins) if (phase(c) === 'open' && c.status === 'open' && Math.random() < .11 * Math.max(c.pull, .4)) { bot(c, now(), c.pull); hit = true; } tidy(); if (hit) emit(); }, 1000);
}
export const subscribe = f => { start(); subs.add(f); return () => subs.delete(f); };
export const snapshot = () => { start(); return S; };
const get = id => { const c = S.coins.find(c => c.id === id); if (!c) throw new Error('No coin at this address'); return c; };
export const act = {
  buy(id, sol) { const c = get(id), p = S.pos[id] ??= { tokens: 0, owed: 0 }; if (c.status !== 'open') throw new Error('Trading has ended for this coin');
    const q = quoteBuy(c, sol, p.tokens); if (q.tokens <= 0) throw new Error(q.capped ? 'You already hold the 2.5% maximum' : 'Enter a larger amount'); const lock = Math.max(p.owed + q.sol, 0) - Math.max(p.owed, 0), fee = Math.ceil(q.sol * FEE);
    if (lock + fee > S.sol) throw new Error('Not enough play SOL'); S.sol -= lock + fee; p.owed += q.sol; p.tokens += q.tokens; push(c, true, q.sol, q.tokens, now(), 'You'); emit(); },
  sell(id, tokens) { const c = get(id), p = S.pos[id]; if (c.status !== 'open') throw new Error('Trading has ended for this coin'); if (!p || tokens > p.tokens || tokens <= 0) throw new Error('You do not hold that many');
    const sol = quoteSell(c, tokens), rel = Math.max(p.owed, 0) - Math.max(p.owed - sol, 0); S.sol += rel - Math.ceil(sol * FEE); p.owed -= sol; p.tokens -= tokens; push(c, false, sol, tokens, now(), 'You'); emit(); },
  create(o) { const c = { ...make(o.name, o.symbol.toUpperCase(), o.description, 0, rnd(.4, 1.3), 'You'), image: o.image }; S.coins.unshift(c); emit(); return c.id; },
  close(id, reason) { const c = get(id); if (c.status !== 'open') throw new Error('This coin has already finished'); c.status = 'closed'; c.reason = reason; settle(c); emit(); },
  // Test controls: jump ahead in time, with the crowd either keen or bored.
  skip(id, keen) { const c = get(id); if (c.status !== 'open') return; c.pull = keen ? 2.6 : .25; const end = c.created + DURATION, by = keen ? (end - now()) * .97 : end - now() + 1, from = now();
    run(c, from, from + by); const shift = c.status === 'open' ? by : (c.completed - from); c.created -= shift; c.highAt -= shift; if (c.completed) c.completed -= shift; for (const t of c.trades) t.t -= shift;
    if (keen && c.status === 'open') { let g = 0; while (c.status === 'open' && g++ < 500) { const q = quoteBuy(c, 2 * SOL); push(c, true, q.sol, q.tokens, now(), fake()); } } tidy(); emit(); },
  reset() { reset(); emit(); },
};
