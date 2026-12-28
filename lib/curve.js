// Same maths as curve.rs in the Solana program.
export const NAME = 'Dibs';
export const SUPPLY = 10n ** 15n, MAX_BAG = 25e12, DURATION = 7200, GRACE = 7200, FEE = 0.01, SOL = 1e9;
const made = new Map(); // one curve per target
export function curve(target) { let k = made.get(target); if (!k) made.set(target, k = build(target)); return k; }
function build(target) {
  const t = BigInt(target), f = t * 10n / 85n, v = t * 45n / 85n, e = v + t - f;
  const n0 = f + v * (t - f) / e + t * v / e * v / e;
  const ceil = (a, b) => (a + b - 1n) / b;
  const tokens = r => { r = BigInt(r); if (r <= f) return Number(SUPPLY * r / n0); const d = r - f; return Number((SUPPLY * f + SUPPLY * v * d / (v + d)) / n0); };
  const reserve = sold => {
    const a = BigInt(sold) * n0; let r;
    if (a <= SUPPLY * f) r = ceil(a, SUPPLY); else { const y = a - SUPPLY * f; r = f + ceil(v * y, SUPPLY * v - y); }
    while (r <= t && tokens(r) < sold) r += 1n;
    return Number(r);
  };
  const F = Number(f), V = Number(v);
  const rise = r => r <= F ? 1 : ((V + r - F) / V) ** 2;           // price compared with the opening price
  const N0 = Number(n0), SF = Number(SUPPLY), top = SF * F / N0; // quick versions for simulations and charts
  const fast = r => r <= F ? SF * r / N0 : (SF * F + SF * V * (r - F) / (V + r - F)) / N0, back = n => { if (n <= top) return n * N0 / SF; const y = n * N0 / SF - F; return F + V * y / (V - y); };
  return { tokens, reserve, fast, back, rise, top: rise(Number(t)), cap: r => rise(r) * Number(n0) / SOL }; // cap: market cap in SOL
}
// What a trade would do right now.
export function quoteBuy(c, sol, held = 0) {
  const k = curve(c.target), room = MAX_BAG - held;
  let s = Math.min(Math.floor(sol), c.target - c.reserve), tokens = k.tokens(c.reserve + s) - c.sold;
  let capped = false;
  if (tokens > room) { capped = true; const r = k.reserve(Math.min(c.sold + room, k.tokens(c.target))); s = Math.max(0, r - 1 - c.reserve); tokens = Math.max(0, k.tokens(c.reserve + s) - c.sold); }
  if (s < 1e6) { s = 0; tokens = 0; } // the program's minimum buy is 0.001 SOL
  return { sol: s, tokens, capped };
}
export function quoteSell(c, tokens) { return tokens > 0 ? Math.max(0, c.reserve - Math.min(c.reserve, curve(c.target).reserve(c.sold - tokens))) : 0; }
export function phase(c, now = Date.now() / 1000) {
  if (c.status === 'open') return now >= c.created + DURATION ? 'failed' : 'open';
  if (c.status === 'completed') return now >= c.completed + GRACE ? 'failed' : 'completed';
  return c.status; // migrated, failed, closed
}
export const fmtSol = (l, d) => { const x = l / SOL; return x.toLocaleString('en-US', { maximumFractionDigits: d ?? (Math.abs(x) < 1 ? 4 : 2) }); };
export const fmtTok = t => { const x = t / 1e6; return x >= 1e6 ? (x / 1e6).toFixed(2) + 'M' : x >= 1e3 ? (x / 1e3).toFixed(1) + 'K' : x.toFixed(0); };
export const fmtUsd = (x, d) => x >= 999500 ? '$' + (x / 1e6).toFixed(d ?? 2) + 'M' : x >= 1000 ? '$' + (x / 1e3).toFixed(d ?? 1) + 'K' : '$' + x.toFixed(d ?? (x < 10 ? 2 : 0));
export const short = k => k ? k.slice(0, 4) + '…' + k.slice(-4) : '';

const sub = n => [...String(n)].map(d => '₀₁₂₃₄₅₆₇₈₉'[d]).join('');
// very small prices the way traders write them: 0.0₅112 means five zeros after the point
export const fmtPrice = (x, sign = '') => { if (!(x > 0)) return sign + '0'; const e = Math.floor(Math.log10(x)); if (e >= -3) return sign + x.toPrecision(3); let d = Math.round(x / 10 ** (e - 2)), z = -e - 1; if (d >= 1000) { d /= 10; z--; } return `${sign}0.0${sub(z)}${d}`; };
