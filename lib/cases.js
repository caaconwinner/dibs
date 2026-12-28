// The eight things that can happen to 1 SOL. Every number comes from the same price curve the program uses.
import { curve, quoteBuy, quoteSell, SOL, FEE, SUPPLY, fmtTok } from './curve';
const T = 85 * SOL, k = curve(T), START = 2, at = r => ({ target: T, reserve: r * SOL, sold: k.tokens(r * SOL) }), rise = r => k.rise(r * SOL);
const n = x => x.toFixed(2), top = k.top, pool = Number(SUPPLY) - k.tokens(T);
const raydium = (tokens, m) => { const s = 85 * Math.sqrt(m), t = pool / Math.sqrt(m); return s * tokens / (t + tokens) * .9975; }; // sale on the open market when the price is m times the migration price
function build(id, group, title, buyAt, o) {
  const got = quoteBuy(at(buyAt), SOL).tokens, coins = fmtTok(got), steps = [], xb = .2, end = o.later ? .62 : o.migrates ? .88 : 1;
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
    step(2.4, even ? 'The price stays where it was.' : sale > 1 ? `The price goes up. Your coins are worth ${n(sale)} SOL.` : `The price goes down. Your coins are worth ${n(sale)} SOL.`, xs);
    w += back - sale * FEE; l = 1 - back; c = 0; p = Math.max(0, sale - 1); if (even) l = p = 0;
    step(3.2, even ? 'You sell. Your 1 SOL comes back straight away.' : sale > 1 ? `You sell. Your own 1 SOL comes back now. The ${n(p)} SOL profit waits.` : `You sell. ${n(back)} SOL comes back now. The other ${n(l)} SOL stays locked.`, xs, [['third', 'chart', coins], ['locked', 'wallet', n(back) + ' SOL'], ...(p > .005 ? [['chart', 'third', '+' + n(p)]] : [])]);
  }
  if (o.via) pts.push(...o.via);
  if (o.migrates) {
    pts.push([end, top]); step(2.4, 'The coin collects 85 SOL in time. It migrates to Raydium.', end);
    if (c) { l = 0; step(3, `Now your 1 SOL is spent, and ${coins} coins are yours in your wallet.`, end, [['locked', 'chart', '1 SOL']]); }
    else if (p) { const x = p; w += p; p = 0; step(3, `Your ${n(x)} SOL profit is paid out.`, end, [['third', 'wallet', '+' + n(x)]]); }
    else if (l) { const x = l; l = 0; step(3, `The ${n(x)} SOL is gone. That is your loss.`, end, [['locked', 'chart', n(x) + ' SOL']]); }
  } else {
    pts.push([end, rise(o.endAt)]); step(2.4, 'The 2 hours run out. The coin did not collect 85 SOL.', end);
    if (l) { const x = l; w += l; l = 0; c = 0; step(3, x < 1 ? `The other ${n(x)} SOL comes back too.` : 'Your 1 SOL comes back.', end, [['locked', 'wallet', n(x) + ' SOL']]); }
    else if (p) { const x = p; p = 0; step(3, `The ${n(x)} SOL profit is cancelled. You keep the 1 SOL you got back.`, end, [['third', 'chart', '−' + n(x)]]); }
  }
  if (o.later) {
    const sold = raydium(got, o.later); pts.push([.9, top * o.later]); sellAt = .9;
    step(2.4, o.later > 1 ? 'On Raydium the price keeps going up.' : 'On Raydium the price falls. There is no refund any more.', .9);
    w += sold; c = 0; step(3, `You sell on Raydium for about ${n(sold)} SOL.`, .9, [['third', 'chart', coins], ['chart', 'wallet', n(sold) + ' SOL']]);
  }
  const net = w - START, about = o.later ? 'About ' : '';
  step(3.4, `${about}${net < 0 ? '−' : '+'}${Math.abs(net).toFixed(2)} SOL in the end, fees included.`, steps.at(-1).x);
  let s = 0; for (const q of steps) { q.s = s; s += q.d; }
  return { id, group, title, steps, pts, total: s, net, about, xb, sellAt, end, migrates: !!o.migrates, later: !!o.later, high: Math.max(top, ...pts.map(q => q[1])) * 1.1, top, note: o.note };
}
export const cases = [
  build('hold-fails', 'hold', 'You hold, it doesn’t migrate', 20, { endAt: 14, via: [[.45, rise(38)], [.7, rise(24)]], note: 'Your SOL comes back. You only lose the fee.' }),
  build('hold-up', 'hold', 'You hold, it migrates and goes up', 45, { migrates: true, via: [[.42, rise(62)]], later: 1.2, note: 'You own the coins and sell them on Raydium.' }),
  build('hold-down', 'hold', 'You hold, it migrates and drops', 60, { migrates: true, via: [[.4, rise(52)]], later: .3, note: 'After migration there is no refund. You can lose.' }),
  build('profit-wins', 'sell', 'You sell in profit, it migrates', 20, { sellAt: 45, migrates: true, note: 'Your SOL comes back at once, the profit when it migrates.' }),
  build('profit-fails', 'sell', 'You sell in profit, it doesn’t migrate', 20, { sellAt: 45, endAt: 26, note: 'You keep your SOL, but the profit is cancelled.' }),
  build('even', 'sell', 'You sell at the price you paid', 4, { sellAt: 9, endAt: 7, note: 'Your SOL comes back. You only pay the two fees.' }),
  build('loss-wins', 'sell', 'You sell at a loss, it migrates', 30, { sellAt: 15, migrates: true, note: 'The part you lost is gone.' }),
  build('loss-fails', 'sell', 'You sell at a loss, it doesn’t migrate', 30, { sellAt: 15, endAt: 11, note: 'The part you lost comes back too.' }),
];
