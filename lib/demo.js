'use client';
// Play-money version. Everything runs in the visitor's browser with the same price curve and rules as the program.
import { curve, quoteBuy, quoteSell, phase, DURATION, SOL, FEE } from './curve';
const KEY = 'dibs-terminal-2', now = () => Date.now() / 1000, T = 85 * SOL, K = curve(T);
let S, subs = new Set(), saved = 0;
const rnd = (a, b) => a + Math.random() * (b - a), A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789';
const fake = () => Array.from({ length: 8 }, () => A[Math.random() * A.length | 0]).join('');
// Real pump.fun coins: name, logo and address are theirs. Prices, trades and results here are made up.
// Then: minutes since launch, trades per second, and how the crowd behaves. win: bonds at that share of the 2 hours. top: runs to that many SOL, then fades.
const seeds = [
  ['Fartcoin', 'FARTCOIN', 'Hot air rises.', '9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump', '9af5672845c89585e9ff1e3b26a640090324aa4d92222052d1043e60ef8182de', 89, .5, { win: .9, p: 1.5 }],
  ['AI Rig Complex', 'ARC', 'Build AI agents in Rust.', '61V8vBaqAGMpgDQi4JcAwo1dmBGHsyhzodcPqnEVpump', '952429eb5f770cb20d90492e438aa92bf61d33fa6aaaeca0186d2862d68fc21c', 52, .4, { win: .78, p: 1.15 }],
  ['Fwog', 'FWOG', 'Just a fwog.', 'A8C3xuqscfmyLrte3VmTqrAq8kgMASius9AFNANwpump', 'ceccc0a74f91ec3a5f6162005af09d1f6e8bdbdd6a55f49e43ac8b217b6ec8bd', 27, .45, { win: .66, p: 1.1 }],
  ['Act I: The AI Prophecy', 'ACT', 'A coin about AIs talking to each other.', 'GJAFwWjJ3vnTsrQVabjBVK2TYB1YtRCQXRDfDgUnpump', '14201087ebafd2b8ca5c3242ddfd4e6cb0824b539ad0736ebea5ec03edefd214', 112, .16, { top: 41, at: .36 }],
  ['Buttcoin', 'BUTTCOIN', 'The Bitcoin joke that became a coin.', 'Cm6fNnMk7NfzStP9CZpsQA2v3jjzbcYGAxdJySmHpump', 'baf3d4bdaac47ef59f32c8ddc11f83e995f351be1eef6d4d192d72ff8def0020', 64, .32, { win: .97, p: 1.25 }],
  ['NEET', 'NEET', 'Not in employment, education or training.', 'Ce2gx9KGXJ6C9Mp5b5x1sn9Mg87JwEbrQby4Zqo3pump', 'd5d7bfff13c5cc762c020b4414e4493a8eb19d4bdcfb51957da58e9c471d43dd', 81, .3, { top: 61, at: .5 }],
  ['Jelly-My-Jelly', 'JELLYJELLY', 'Share your video chats.', 'FeR8VBqNRSUD5NtXAj2n3j1dAHkZHfyDktKuLXD4pump', '46d5915766d45749a96fb9917aee70166b40a8df7fe2a61a2cc0eb5e9a4c2e48', 176, .34, { win: .71, p: 1.3 }],
  ['Pippin', 'PIPPIN', 'A unicorn drawn by an AI.', 'Dfh5DzRgSvvCFDoYc2ciTkMrbDfRKybA4SoFbPmApump', 'd237de55618e54fd7d66593ff2adf3ad8c092398f9049a31f1dcb1b23ad1dff8', 11, .5, { win: .6, p: .95 }],
  ['Zerebro', 'ZEREBRO', 'An AI that posts by itself.', '8x5VqbHA8D7NkD52uNuS5nnt3PwA8pLD34ymskeSo2Wn', '2eb3b0a304e9ed93ee44ff263a7cd1c5b376589644b70618aef104a037f391c2', 4, .35, { top: 27, at: .3 }],
  ['Moo Deng', 'MOODENG', 'The famous baby pygmy hippo.', 'ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY', '8e02e1e7dec93a4ef4b2404976232940a1d80595e774cf3c5f2d6f23026867a9', 133, .5, { win: .57, p: 1.2 }],
  ['michi', 'MICHI', 'The cat with the stare.', '5mbK36SZ7J19An8jFochhQS4of8g6BwUjbeCSxBSoWdp', 'a0dc103cb5ce0434ee78cae936c84d61ca74c1c3916bb8b944c6b685f2c2bd25', 214, .36, { win: .84, p: 1.4 }],
  ['Alchemist AI', 'ALCH', 'Make apps by describing them.', 'HNg5PYJmtqcmzXrv6S9zP1CDKk5BgDuyFBxbvNApump', '2eb3cb7607a5331385421301279d0fbc35f6e1dac31a773c3261cba73306c390', 158, .2, { top: 38, at: .45 }],
  ['Griffain', 'GRIFFAIN', 'An assistant that uses your wallet.', 'KENJSUYLASHUMfHyy5o4Hp2FdNqZg1AsUPhfH2kYvEP', '5e450081609e72dfaaf692052cddcd67be9cd6cf2f51f269439bba874c5a4f7f', 247, .14, { top: 19, at: .3 }],
];
// how many SOL the crowd would like the coin to hold at this moment
function want(c, t) {
  const u = Math.max(0, (t - c.created) / DURATION), q = c.plan, w = c.waves.reduce((s, [f, ph, a]) => s + a * Math.sin(f * u * 6.283 + ph), 0);
  const base = q.win ? 85 * (u / q.win) ** q.p : u < q.at ? q.top * (1 - (1 - u / q.at) ** 1.8) : q.top * (.3 + .7 * Math.exp(-3.2 * (u - q.at)));
  return Math.max(.4, q.win ? (u >= q.win ? 90 : Math.min(83, base * (1 + w))) : Math.min(80, base * (1 + w)));
}
const bags = new Map(); // coin id -> wallet -> tokens, only used to keep simulated sellers honest
const bagsOf = c => { let b = bags.get(c.id); if (!b) { b = new Map(); for (const t of c.trades) if (t.who !== 'You') b.set(t.who, (b.get(t.who) ?? 0) + (t.buy ? t.tokens : -t.tokens)); bags.set(c.id, b); } return b; };
function bot(c, t) {
  const b = bagsOf(c), r = c.reserve / SOL, gap = want(c, t) - r, up = Math.random() < .5 + Math.max(-.4, Math.min(.42, gap / (1.2 + .07 * r) * .4));
  let s = Math.min(2.6, Math.exp(Math.log(.13) + rnd(-1, 1) * rnd(.3, 1.7)) * (1 + Math.min(4, Math.abs(gap) / 3)));
  if (up) { let who = fake(); if (Math.random() < .3 && b.size) { const all = [...b.keys()]; who = all[Math.random() * all.length | 0]; }
    let sol = Math.min(Math.round(s * SOL), T - c.reserve), n = K.fast(c.reserve + sol) - K.fast(c.reserve); const room = 25e12 - (b.get(who) ?? 0); if (n > room) { sol = Math.round(sol * room / n * .98); n = K.fast(c.reserve + sol) - K.fast(c.reserve); }
    if (sol < 1e6) return; b.set(who, (b.get(who) ?? 0) + n); push(c, true, sol, Math.floor(n), t, who);
  } else { const all = [...b].filter(x => x[1] > 2e10); if (!all.length) return; const [who, has] = all[Math.random() * all.length | 0]; let sol = Math.min(Math.round(s * SOL), c.reserve), n = K.fast(c.reserve) - K.fast(c.reserve - sol);
    if (n > has || Math.random() < .3) { n = has; sol = Math.max(0, Math.round(c.reserve - K.back(K.fast(c.reserve) - n))); } if (sol < 1e6) { if (n === has) b.delete(who); return; } const rest = has - n; rest > 2e10 ? b.set(who, rest) : b.delete(who); push(c, false, sol, Math.floor(n), t, who); }
}
function push(c, buy, sol, tokens, t, who) {
  c.reserve = Math.max(0, Math.min(c.target, c.reserve + (buy ? sol : -sol))); c.sold = K.tokens(Math.floor(c.reserve));
  if (c.reserve > c.high) { c.high = c.reserve; c.highAt = t; }
  c.trades.push({ t: Math.round(t * 10) / 10, r: c.reserve, buy, sol, tokens, who }); if (c.trades.length > 5000) c.trades.splice(0, 500);
  if (c.reserve >= c.target - 2e6) { c.reserve = c.target; c.status = 'migrated'; c.completed = t; settle(c); }
}
function run(c, from, to) { let t = from, n = 0; while (c.status === 'open' && n++ < 4500) { t += -Math.log(1 - Math.random()) / c.rate; if (t > to) break; bot(c, t); } }
function settle(c) { // pay the player once a coin is finished
  const p = S.pos[c.id]; if (!p || p.done) return; const won = c.status === 'migrated', back = won ? Math.max(-p.owed, 0) : Math.max(p.owed, 0);
  S.sol += back; p.done = { won, back, tokens: won ? p.tokens : 0, lost: won ? 0 : Math.max(-p.owed, 0), at: now() };
}
const waves = () => [[rnd(3, 5), rnd(0, 6), rnd(.07, .15)], [rnd(8, 14), rnd(0, 6), rnd(.05, .1)], [rnd(26, 44), rnd(0, 6), rnd(.02, .05)]];
const make = (name, symbol, description, age, rate, plan, creator = fake()) => ({ id: fake() + fake(), name, symbol, description, creator, rate, plan, waves: waves(), status: 'open', target: T, reserve: 0, sold: 0, created: now() - age, completed: 0, high: 0, highAt: now() - age, closeAt: 0, trades: [] });
function seed(s) { const c = { ...make(s[0], s[1], s[2], s[5] * 60, s[6], s[7]), real: s[3], image: `https://cdn.dexscreener.com/cms/images/${s[4]}?width=128&height=128&quality=90&format=auto` }; S.coins.push(c); run(c, c.created, Math.min(now(), c.created + DURATION)); return c; }
function fill() { // put back every coin the player has no history with
  S.coins = S.coins.filter(c => S.pos[c.id] || c.creator === 'You' || phase(c) === 'open'); const have = new Set(S.coins.map(c => c.symbol)); for (const s of seeds) if (!have.has(s[1])) seed(s); tidy();
}
function reset() { bags.clear(); S = { sol: 10 * SOL, pos: {}, coins: [], log: [] }; fill(); }
function tidy() { for (const c of S.coins) if (c.status === 'open' && phase(c) === 'failed') { c.status = 'failed'; c.completed = c.created + DURATION; settle(c); } }
function save() { saved = Date.now(); try { localStorage.setItem(KEY, JSON.stringify({ ...S, coins: S.coins.map(c => ({ ...c, trades: c.trades.map(t => [t.t, t.r, t.buy ? 1 : 0, t.sol, t.tokens, t.who]) })) })); } catch {} }
const emit = () => { S = { ...S }; subs.forEach(f => f()); if (Date.now() - saved > 20000) save(); };
export function start() {
  if (S) return; try { S = JSON.parse(localStorage.getItem(KEY)); for (const c of S.coins) c.trades = c.trades.map(([t, r, buy, sol, tokens, who]) => ({ t, r, buy: !!buy, sol, tokens, who })); } catch { S = null; }
  if (!S?.coins) reset(); else { for (const c of S.coins) if (c.status === 'open') run(c, Math.max(c.trades.at(-1)?.t ?? c.created, c.created), Math.min(now(), c.created + DURATION)); tidy(); }
  if (S.coins.filter(c => phase(c) === 'open').length < 6) fill(); save();
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  let last = now(); setInterval(() => { if (document.hidden) { last = now(); return; } const t = now(), dt = Math.min(2, t - last); last = t; let hit = false;
    for (const c of S.coins) if (phase(c) === 'open') for (let k = 0; k < 4; k++) if (Math.random() < c.rate * dt / 4 * 1.15 && c.status === 'open') { bot(c, t); hit = true; }
    const open = S.coins.filter(c => phase(c) === 'open').length; tidy(); if (open < 4) { fill(); hit = true; } if (hit) emit(); }, 600);
}
export const subscribe = f => { start(); subs.add(f); return () => subs.delete(f); };
export const snapshot = () => { start(); return S; };
const get = id => { const c = S.coins.find(c => c.id === id); if (!c) throw new Error('No coin at this address'); return c; };
const note = (c, buy, sol, tokens) => { (S.log ??= []).unshift({ t: now(), id: c.id, buy, sol, tokens }); S.log.length = Math.min(S.log.length, 60); };
export const act = {
  buy(id, sol) { const c = get(id), p = S.pos[id] ??= { tokens: 0, owed: 0 }; if (phase(c) !== 'open') throw new Error('Trading has ended for this coin');
    const q = quoteBuy(c, sol, p.tokens); if (q.tokens <= 0) throw new Error(q.capped ? 'You already hold the 2.5% maximum' : 'Enter a larger amount'); const lock = Math.max(p.owed + q.sol, 0) - Math.max(p.owed, 0), fee = Math.ceil(q.sol * FEE);
    if (lock + fee > S.sol) throw new Error('Not enough play SOL'); S.sol -= lock + fee; p.owed += q.sol; p.tokens += q.tokens; note(c, true, q.sol, q.tokens); push(c, true, q.sol, q.tokens, now(), 'You'); emit(); save(); return q; },
  sell(id, tokens) { const c = get(id), p = S.pos[id]; if (phase(c) !== 'open') throw new Error('Trading has ended for this coin'); if (!p || tokens > p.tokens || tokens <= 0) throw new Error('You do not hold that many');
    const sol = quoteSell(c, tokens), rel = Math.max(p.owed, 0) - Math.max(p.owed - sol, 0); S.sol += rel - Math.ceil(sol * FEE); p.owed -= sol; p.tokens -= tokens; note(c, false, sol, tokens); push(c, false, sol, tokens, now(), 'You'); emit(); save(); return { sol, rel }; },
  create(o) { const win = Math.random() < .5, c = { ...make(o.name, o.symbol.toUpperCase(), o.description, 0, rnd(.25, .5), win ? { win: rnd(.5, .9), p: 1.1 } : { top: rnd(15, 50), at: rnd(.25, .5) }, 'You'), image: o.image }; S.coins.unshift(c); emit(); save(); return c.id; },
  // Test controls: jump ahead in time, with the crowd either keen or bored.
  skip(id, bond) { const c = get(id); if (phase(c) !== 'open') return; const from = now(), left = c.created + DURATION - from, u = (from - c.created) / DURATION, by = bond ? left * .8 : left + 1;
    c.plan = bond ? { win: u + (1 - u) * .7, p: 1.2 } : { top: Math.max(6, Math.min(70, c.reserve / SOL * 1.15)), at: Math.min(.95, u + .05) }; c.rate = Math.min(c.rate, 2600 / by); run(c, from, from + by);
    if (bond && c.status === 'open') { let t = from + by; while (c.status === 'open') { const s = Math.min(Math.round(rnd(.5, 2) * SOL), T - c.reserve); push(c, true, s, Math.floor(K.fast(c.reserve + s) - K.fast(c.reserve)), t += 1, fake()); } }
    const shift = c.status === 'open' ? by : Math.max(c.completed - from, 0); c.created -= shift; c.highAt -= shift; if (c.completed) c.completed -= shift; for (const t of c.trades) t.t = Math.round((t.t - shift) * 10) / 10; for (const l of S.log ?? []) if (l.id === id) l.t -= shift; tidy(); emit(); save(); },
  reset() { reset(); emit(); save(); },
};
