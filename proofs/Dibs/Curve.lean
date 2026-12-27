/-! The price curve, line for line from `curve.rs`. Numbers here cannot overflow. In Rust an overflow
aborts the transaction, so it can block a trade but never change the books. -/
namespace Dibs

def SUPPLY : Nat := 1000000000000000
def MAX_BAG : Nat := SUPPLY / 1000 * 25

structure Curve where
  t : Nat
  f : Nat
  v : Nat
  n0 : Nat

def Curve.new (target : Nat) : Curve :=
  let t := target
  let f := t * 10 / 85
  let v := t * 45 / 85
  let e := v + t - f
  { t, f, v, n0 := f + v * (t - f) / e + t * v / e * v / e }

/-- Tokens sold once the reserve is `r`. -/
def Curve.tokens (c : Curve) (r : Nat) : Nat :=
  (if r ≤ c.f then SUPPLY * r
   else SUPPLY * c.f + SUPPLY * c.v * (r - c.f) / (c.v + (r - c.f))) / c.n0

def divCeil (a b : Nat) : Nat := (a + b - 1) / b

/-- The `while` loop at the end of `reserve`. -/
def Curve.bump (c : Curve) (sold r : Nat) : Nat :=
  if r ≤ c.t ∧ c.tokens r < sold then c.bump sold (r + 1) else r
termination_by c.t + 1 - r

/-- Smallest reserve that supports `sold` tokens. `none` where Rust returns an error. -/
def Curve.reserve (c : Curve) (sold : Nat) : Option Nat :=
  let a := sold * c.n0
  if a ≤ SUPPLY * c.f then some (c.bump sold (divCeil a SUPPLY))
  else
    let y := a - SUPPLY * c.f
    if y < SUPPLY * c.v then some (c.bump sold (c.f + divCeil (c.v * y) (SUPPLY * c.v - y)))
    else none

theorem Curve.bump_spec (c : Curve) (sold r : Nat) :
    c.t < c.bump sold r ∨ sold ≤ c.tokens (c.bump sold r) := by
  fun_induction Curve.bump c sold r with
  | case1 r h ih => exact ih
  | case2 r h => omega

/-- Whatever `reserve` returns is either past the target or really supports `sold` tokens. -/
theorem Curve.reserve_spec (c : Curve) {sold r : Nat} (h : c.reserve sold = some r) :
    c.t < r ∨ sold ≤ c.tokens r := by
  simp only [Curve.reserve] at h
  split at h
  · cases h; exact c.bump_spec _ _
  · split at h
    · cases h; exact c.bump_spec _ _
    · cases h

end Dibs
