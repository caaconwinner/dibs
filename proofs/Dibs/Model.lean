import Dibs.Curve
/-! The rules of the program as a state machine. Each `Op` is one instruction, and `step` returns `none`
where the program rejects the transaction. Vault amounts leave out the vault's own rent deposit.

Timing and permissions are left out on purpose: here anyone may do anything in any order, and `fail`
(time ran out, or an admin closed the coin) may come at any moment. What is proven therefore holds
whatever the admin, the server or the clock does. -/
namespace Dibs

inductive Status | live | completed | migrated | failed
  deriving DecidableEq, Repr

structure Pos where
  tokens : Nat := 0
  /-- SOL spent minus SOL received on the curve. Positive: locked. Negative: pending profit. -/
  owed : Int := 0
  /-- Not in the program: SOL this person has really moved into the vault, minus what came back. -/
  paidIn : Int := 0
  deriving DecidableEq, Repr

def Pos.locked (p : Pos) : Nat := p.owed.toNat
def Pos.profit (p : Pos) : Nat := (-p.owed).toNat

structure State where
  target : Nat
  status : Status := .live
  reserve : Nat := 0
  sold : Nat := 0
  /-- Real SOL in the coin's vault. -/
  vault : Nat := 0
  /-- Real tokens held for claims after migration. -/
  bank : Nat := 0
  ps : List Pos := []

inductive Op
  | join
  | buy (i sol : Nat)
  | sell (i tokens : Nat)
  | fail
  | migrate
  | refund (i : Nat)
  | claim (i : Nat)

def step (s : State) : Op → Option State
  | .join => if s.status = .live then some { s with ps := s.ps ++ [{}] } else none
  | .buy i solIn =>
    match s.ps[i]? with
    | none => none
    | some p =>
      let c := Curve.new s.target
      let sol := min solIn (s.target - s.reserve)
      let after := s.reserve + sol
      let sold := c.tokens after
      let out := sold - s.sold
      let q : Pos := { tokens := p.tokens + out, owed := p.owed + sol, paidIn := p.paidIn + ((p.owed + sol).toNat - p.owed.toNat : Nat) }
      if s.status = .live ∧ s.sold < sold ∧ q.tokens ≤ MAX_BAG then
        some { s with ps := s.ps.set i q, reserve := after, sold,
                      vault := s.vault + (q.locked - p.locked),
                      status := if after = s.target then .completed else .live }
      else none
  | .sell i t =>
    match s.ps[i]? with
    | none => none
    | some p =>
      if s.status = .live ∧ 0 < t ∧ t ≤ p.tokens ∧ t ≤ s.sold then
        match (Curve.new s.target).reserve (s.sold - t) with
        | none => none
        | some r =>
          let after := min r s.reserve
          let sol := s.reserve - after
          let q : Pos := { tokens := p.tokens - t, owed := p.owed - sol, paidIn := p.paidIn - (p.owed.toNat - (p.owed - sol).toNat : Nat) }
          let release := p.locked - q.locked
          if release ≤ s.vault then
            some { s with ps := s.ps.set i q, reserve := after, sold := s.sold - t, vault := s.vault - release }
          else none
      else none
  | .fail => if s.status = .live ∨ s.status = .completed then some { s with status := .failed } else none
  | .migrate =>
    if s.status = .completed ∧ s.reserve ≤ s.vault ∧ s.sold ≤ SUPPLY then
      some { s with status := .migrated, vault := s.vault - s.reserve, bank := s.sold }
    else none
  | .refund i =>
    match s.ps[i]? with
    | none => none
    | some p =>
      if s.status = .failed ∧ p.locked ≤ s.vault then
        some { s with ps := s.ps.set i {}, vault := s.vault - p.locked }
      else none
  | .claim i =>
    match s.ps[i]? with
    | none => none
    | some p =>
      if s.status = .migrated ∧ p.profit ≤ s.vault ∧ p.tokens ≤ s.bank then
        some { s with ps := s.ps.set i {}, vault := s.vault - p.profit, bank := s.bank - p.tokens }
      else none

/-- Every state that any sequence of accepted transactions can lead to. -/
inductive Reachable (target : Nat) : State → Prop
  | start : Reachable target { target }
  | next {s s' op} : Reachable target s → step s op = some s' → Reachable target s'

end Dibs
