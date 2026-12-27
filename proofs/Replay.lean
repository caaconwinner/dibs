import Dibs.Model
/-! Compares the proven rules with the real program.
`replay curve FILE`: results of the Rust curve. `replay trades FILE`: trades run on the compiled program. -/
open Dibs

def nat! (s : String) : Nat := s.toNat?.getD 999999999999999999999
def code : Status → Nat | .live => 0 | .completed => 1 | .migrated => 2 | .failed => 3

def curveLine (w : List String) : Bool :=
  match w with
  | ["T", t, r, x] => (Curve.new (nat! t)).tokens (nat! r) == nat! x
  | ["K", t, k, r] => (Curve.new (nat! t)).reserve (nat! k) == some (nat! r)
  | _ => false

def split : List String → List String × List String
  | [] => ([], [])
  | "=" :: r => ([], r)
  | a :: r => let (x, y) := split r; (a :: x, y)

def opOf : List String → Option (Op × Nat)
  | ["J"] => some (.join, 0)
  | ["B", i, s] => some (.buy (nat! i) (nat! s), nat! i)
  | ["S", i, t] => some (.sell (nat! i) (nat! t), nat! i)
  | ["F"] => some (.fail, 0)
  | ["M"] => some (.migrate, 0)
  | ["R", i] => some (.refund (nat! i), nat! i)
  | ["C", i] => some (.claim (nat! i), nat! i)
  | _ => none

def same (s : State) (i : Nat) (w : List String) : Bool :=
  let p := s.ps[i]?.getD {}
  w == [toString (code s.status), toString s.reserve, toString s.sold, toString s.vault, toString s.bank, toString p.tokens, toString p.owed]

def main (args : List String) : IO UInt32 := do
  let [kind, file] := args | IO.eprintln "usage: replay curve|trades FILE"; return 2
  let lines := (← IO.FS.lines file).filter (· ≠ "")
  let mut s : State := { target := 0 }
  let mut n := 0; let mut rejected := 0; let mut coins := 0
  for l in lines do
    let w := (l.splitOn " ").filter (· ≠ "")
    if kind == "curve" then
      unless curveLine w do IO.eprintln s!"DIFFERENT: {l}"; return 1
    else match w with
      | ["N", t] => s := { target := nat! t }; coins := coins + 1; continue
      | _ =>
        let (a, want) := split w
        let some (op, i) := opOf a | IO.eprintln s!"cannot read: {l}"; return 1
        match step s op, want with
        | none, ["no"] => rejected := rejected + 1
        | some s', [] => s := s'; continue
        | some s', _ =>
          unless same s' i want do
            IO.eprintln s!"DIFFERENT: {l}\n  proven rules say {code s'.status} {s'.reserve} {s'.sold} {s'.vault} {s'.bank} {repr (s'.ps[i]?.getD {})}"; return 1
          s := s'
        | none, _ => IO.eprintln s!"DIFFERENT, rules reject: {l}"; return 1
    n := n + 1
  if n = 0 then IO.eprintln "nothing to compare"; return 1
  IO.println (if kind == "curve" then s!"OK: {n} curve results identical" else s!"OK: {n} steps on {coins} coins identical, {rejected} of them rejected by both")
  return 0
