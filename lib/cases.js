// The things that can happen to 1 SOL. Every number comes from the same price curve the program uses.
import { curve, quoteBuy, quoteSell, SOL, FEE, SUPPLY, fmtTok } from './curve';
const T = 85 * SOL, k = curve(T), START = 2, at = r => ({ target: T, reserve: r * SOL, sold: k.tokens(r * SOL) }), rise = r => k.rise(r * SOL);
const n = x => x.toFixed(2), top = k.top, pool = Number(SUPPLY) - k.tokens(T);
const market = tokens => 85 * tokens / (pool + tokens) * .9975; // what selling would bring on Raydium right after bonding
function build(id, buyAt, o) {
  const got = quoteBuy(at(buyAt), SOL).tokens, coins = fmtTok(got), worth = market(got), steps = [], xb = .2, end = o.hold ? .62 : o.bonds ? .88 : 1;
  let w = START, l = 0, c = 0, p = 0;
  const step = (d, text, x, fly = []) => steps.push({ d, text, x, fly, w, l, c, p });
  const pts = [[0, 1], [xb * .5, 1], [xb, rise(buyAt)]];
  step(1.9, `You have ${START} SOL. The coin has 2 hours to collect 85 SOL.`, xb);
  w -= 1 + FEE; l = 1; c = got;
  step(3, `You buy with 1 SOL. It is locked, not spent. The 0.01 SOL fee is kept.`, xb, [['wallet', 'locked', '1 SOL'], ['chart', 'third', coins]]);
  let sale = 0, sellAt = null;
  if (o.sellAt !== undefined) {
    sale = quoteSell(at(o.sellAt), got) / SOL; const xs = .54, back = Math.min(1, sale); sellAt = xs; pts.push([xs, rise(o.sellAt)]);
    const even = Math.abs(sale - 1) < .005;
    step(2.4, even ? 'The price stays where it was.' : sale > 1 ? `The price goes up. Your bag is worth ${n(sale)} SOL.` : `The price goes down. Your bag is worth ${n(sale)} SOL.`, xs);
    w += back - sale * FEE; l = 1 - back; c = 0; p = Math.max(0, sale - 1); if (even) l = p = 0;
    step(3.2, even ? 'You sell. Your 1 SOL comes back straight away.' : sale > 1 ? `You sell. Your own 1 SOL comes back now. The ${n(p)} SOL profit waits.` : `You sell. ${n(back)} SOL comes back now. The other ${n(l)} SOL stays locked.`, xs, [['third', 'chart', coins], ['locked', 'wallet', n(back) + ' SOL'], ...(p > .005 ? [['chart', 'third', '+' + n(p)]] : [])]);
  }
  if (o.via) pts.push(...o.via);
  if (o.bonds) {
    pts.push([end, top]); step(2.4, 'The coin collects 85 SOL in time. It bonds and moves to Raydium.', end);
    if (c) { l = 0; step(3, `You get the tokens: ${coins}. Your 1 SOL is spent.`, end, [['locked', 'chart', '1 SOL'], ['chart', 'third', coins + ' tokens']]); }
    else if (p) { const x = p; w += p; p = 0; step(3, `Your ${n(x)} SOL profit is paid out.`, end, [['third', 'wallet', '+' + n(x)]]); }
    else if (l) { const x = l; l = 0; step(3, `The ${n(x)} SOL is gone. That is your loss.`, end, [['locked', 'chart', n(x) + ' SOL']]); }
  } else {
    pts.push([end, rise(o.endAt)]); step(2.4, 'The 2 hours run out. The coin did not collect 85 SOL.', end);
    if (l) { const x = l; w += l; l = 0; c = 0; step(3, x < 1 ? `The other ${n(x)} SOL comes back too.` : 'Your 1 SOL comes back.', end, [['locked', 'wallet', n(x) + ' SOL']]); }
    else if (p) { const x = p; p = 0; step(3, `The ${n(x)} SOL profit is cancelled. You keep the 1 SOL you got back.`, end, [['third', 'chart', '−' + n(x)]]); }
  }
  const net = w - START;
  if (o.hold) { step(3, `They are worth about ${n(worth)} SOL right now.`, end); step(4.4, 'What happens next? Nobody knows. It can go up, down or to zero.', end); }
  else step(3.4, `${net < 0 ? '−' : '+'}${Math.abs(net).toFixed(2)} SOL in the end, fees included.`, steps.at(-1).x);
  let s = 0; for (const q of steps) { q.s = s; s += q.d; }
  return { id, steps, pts, total: s, net, worth: o.hold ? worth : 0, coins, xb, sellAt, end, bonds: !!o.bonds, hold: !!o.hold, high: Math.max(top, ...pts.map(q => q[1])) * 1.1, top };
}
// what you do, then whether the coin bonds
export const cases = {
  hold: { yes: build('hold-yes', 45, { bonds: true, hold: true, via: [[.42, rise(62)]] }), no: build('hold-no', 20, { endAt: 14, via: [[.45, rise(38)], [.7, rise(24)]] }) },
  up: { yes: build('up-yes', 20, { sellAt: 45, bonds: true }), no: build('up-no', 20, { sellAt: 45, endAt: 26 }) },
  even: { yes: build('even-yes', 4, { sellAt: 9, bonds: true }), no: build('even-no', 4, { sellAt: 9, endAt: 7 }) },
  down: { yes: build('down-yes', 30, { sellAt: 15, bonds: true }), no: build('down-no', 30, { sellAt: 15, endAt: 11 }) },
};
// The same coin on two launchpads: you buy for 1 SOL when it has collected 40, then it runs out of steam at 12.
const got = quoteBuy(at(40), SOL).tokens;
export const same = { path: [[0, 0], [.1, 6], [.2, 19], [.29, 31], [.38, 40], [.45, 47], [.52, 38], [.62, 29], [.72, 21], [.85, 15], [1, 12]].map(([x, r]) => [x, rise(r)]), buyX: .38, top, left: quoteSell(at(12), got) / SOL * (1 - FEE) };
