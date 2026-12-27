//! Price curve. The first 10/85 of the target sells at one fixed price, the rest follows a
//! pump.fun-shaped curve. Price rises ~7.1x in total, and the pool opens at the final curve price.
//! `r` is the virtual reserve in lamports, tokens are base units (6 decimals).
use crate::{LaunchError, SUPPLY};
use anchor_lang::prelude::*;

#[derive(Clone, Copy)]
pub struct Curve { t: u128, f: u128, v: u128, n0: u128 }

impl Curve {
    pub fn new(target: u64) -> Self {
        let t = target as u128;
        let f = t * 10 / 85;
        let v = t * 45 / 85;
        let e = v + t - f;
        // tokens sold on the curve + tokens for the pool, in lamports at the opening price
        let n0 = f + v * (t - f) / e + t * v / e * v / e;
        Curve { t, f, v, n0 }
    }

    /// Tokens sold once the reserve is `r` (rounded down).
    pub fn tokens(&self, r: u64) -> u64 {
        let r = r as u128;
        let s = SUPPLY as u128;
        let x = if r <= self.f { s * r } else {
            let d = r - self.f;
            s * self.f + s * self.v * d / (self.v + d)
        };
        (x / self.n0) as u64
    }

    /// Smallest reserve that supports `sold` tokens (rounded up, so sells never overpay).
    pub fn reserve(&self, sold: u64) -> Result<u64> {
        let s = SUPPLY as u128;
        let a = sold as u128 * self.n0;
        let mut r = if a <= s * self.f { a.div_ceil(s) } else {
            let y = a - s * self.f;
            let den = (s * self.v).checked_sub(y).filter(|d| *d > 0).ok_or(LaunchError::Math)?;
            self.f + (self.v * y).div_ceil(den)
        };
        while r <= self.t && self.tokens(r as u64) < sold { r += 1; }
        Ok(r as u64)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn shape() {
        for target in [500_000_000u64, 1_000_000_000, 85_000_000_000, 200_000_000_000] {
            let c = Curve::new(target);
            let sold = c.tokens(target);
            let pool = SUPPLY - sold;
            let open = target as f64 / 1e6 / c.tokens(target / 1_000_000) as f64;
            let last = target as f64 / pool as f64;
            let end = (target / 1000) as f64 / (sold - c.tokens(target - target / 1000)) as f64;
            println!("target {target} sold {sold} pool {pool} rise {:.3} pool/last {:.5}", last / open, last / end);
            assert!((last / open - 7.11).abs() < 0.05);
            assert!((last / end - 1.0).abs() < 0.002);
        }
    }
    #[test]
    fn random_trades_never_leak() {
        let mut x = 88172645463325252u64;
        let mut rnd = |m: u64| { x ^= x << 13; x ^= x >> 7; x ^= x << 17; x % m };
        for target in [500_000_000u64, 85_000_000_000, 200_000_000_000] {
            let c = Curve::new(target);
            let (mut r, mut sold) = (0u64, 0u64);
            for _ in 0..300_000 {
                if rnd(2) == 0 {
                    let s = (rnd(target / 10) + 1).min(target - r);
                    let n = c.tokens(r + s);
                    assert!(n >= sold);
                    // immediate round trip never profits
                    assert!(r + s - c.reserve(sold).unwrap().min(r + s) <= s + 1);
                    r += s; sold = n;
                } else if sold > 0 {
                    let k = rnd(sold) + 1;
                    let nr = c.reserve(sold - k).unwrap();
                    assert!(nr <= r, "reserve rises on sell");
                    r = nr; sold -= k;
                }
                assert!(sold <= c.tokens(r));
            }
            assert_eq!(c.reserve(0).unwrap(), 0);
        }
    }
    /// Writes curve results for proofs/Replay.lean to compare: VECTORS=file cargo test vectors
    #[test]
    fn vectors() {
        use std::io::Write;
        let Ok(path) = std::env::var("VECTORS") else { return };
        let mut f = std::io::BufWriter::new(std::fs::File::create(path).unwrap());
        let mut x = 88172645463325252u64;
        let mut rnd = |m: u64| { x ^= x << 13; x ^= x >> 7; x ^= x << 17; x % m };
        for k in 0..400u64 {
            let t = match k { 0 => 500_000_000, 1 => 85_000_000_000, 2 => 200_000_000_000, _ => 500_000_000 + rnd(199_500_000_001) };
            let c = Curve::new(t);
            let last = c.tokens(t);
            for j in 0..250u64 {
                let r = match j { 0 => 0, 1 => t, 2 => t * 10 / 85, 3 => t * 10 / 85 + 1, _ => rnd(t + 1) };
                writeln!(f, "T {t} {r} {}", c.tokens(r)).unwrap();
                let s = match j { 0 => 0, 1 => last, 2 => c.tokens(t * 10 / 85), 3 => c.tokens(t * 10 / 85) + 1, _ => rnd(last + 1) };
                writeln!(f, "K {t} {s} {}", c.reserve(s).unwrap()).unwrap();
            }
        }
    }
}
