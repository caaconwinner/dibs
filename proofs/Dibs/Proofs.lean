import Dibs.Model
namespace Dibs

/-! ### Sums over all positions -/

def total (f : Pos → Int) : List Pos → Int
  | [] => 0
  | p :: ps => f p + total f ps

theorem total_append (f : Pos → Int) (l : List Pos) (q : Pos) : total f (l ++ [q]) = total f l + f q := by
  induction l with
  | nil => simp [total]
  | cons p l ih => simp only [List.cons_append, total, ih]; omega

theorem total_set (f : Pos → Int) {l : List Pos} {i : Nat} {p : Pos} (q : Pos) (h : l[i]? = some p) :
    total f (l.set i q) = total f l - f p + f q := by
  induction l generalizing i with
  | nil => simp at h
  | cons a l ih =>
    cases i with
    | zero => simp at h; subst h; simp only [List.set, total]; omega
    | succ i => simp at h; simp only [List.set, total, ih h]; omega

theorem total_nonneg (f : Pos → Int) (hf : ∀ p, 0 ≤ f p) (l : List Pos) : 0 ≤ total f l := by
  induction l with
  | nil => simp [total]
  | cons p l ih => have := hf p; simp only [total]; omega

theorem le_total (f : Pos → Int) (hf : ∀ p, 0 ≤ f p) {l : List Pos} {i : Nat} {p : Pos} (h : l[i]? = some p) :
    f p ≤ total f l := by
  induction l generalizing i with
  | nil => simp at h
  | cons a l ih =>
    cases i with
    | zero => simp at h; subst h; have := total_nonneg f hf l; simp only [total]; omega
    | succ i => simp at h; have := ih h; have := hf a; simp only [total]; omega

/-- What people have locked is what the curve collected plus what winners are owed. -/
theorem total_split (l : List Pos) :
    total (fun p => p.locked) l = total (fun p => p.owed) l + total (fun p => p.profit) l := by
  induction l with
  | nil => simp [total]
  | cons p l ih => simp only [total, Pos.locked, Pos.profit] at *; omega

theorem locked_empty : ({} : Pos).locked = 0 := rfl
theorem profit_empty : ({} : Pos).profit = 0 := rfl

/-! ### The books, in every state -/

structure Books (s : State) : Prop where
  /-- Until migration the vault holds exactly everyone's locked SOL. -/
  vault : s.status ≠ .migrated → (s.vault : Int) = total (fun p => p.locked) s.ps
  /-- The curve's reserve is exactly what the positions add up to. -/
  reserve : s.status = .live ∨ s.status = .completed → (s.reserve : Int) = total (fun p => p.owed) s.ps
  sold : s.status = .live ∨ s.status = .completed → (s.sold : Int) = total (fun p => p.tokens) s.ps
  cap : s.status = .live ∨ s.status = .completed → s.reserve ≤ s.target
  backed : s.status = .live → s.sold ≤ (Curve.new s.target).tokens s.reserve
  /-- After migration it holds exactly the unpaid profits and the unclaimed tokens. -/
  profits : s.status = .migrated → (s.vault : Int) = total (fun p => p.profit) s.ps
  bank : s.status = .migrated → (s.bank : Int) = total (fun p => p.tokens) s.ps
  /-- Locked SOL is exactly what each person really paid in and has not had back. -/
  paid : s.status ≠ .migrated → ∀ p ∈ s.ps, p.paidIn = p.locked

theorem books_start (target : Nat) : Books { target } := by
  constructor <;> simp [total]

theorem mem_set {l : List Pos} {i : Nat} {q x : Pos} (h : x ∈ l.set i q) : x ∈ l ∨ x = q :=
  List.mem_or_eq_of_mem_set h

theorem books_step {s s' : State} {op : Op} (b : Books s) (h : step s op = some s') : Books s' := by
  obtain ⟨bv, br, bs, bc, bk, bp, bb, bd⟩ := b
  cases op with
  | join =>
    simp only [step] at h
    split at h <;> cases h
    rename_i hl
    simp only [hl] at *
    simp at bv br bs bc bk bd
    constructor <;> simp [total_append, locked_empty] <;> try assumption
    intro p hp; rcases hp with hp | hp
    · exact bd p hp
    · subst hp; simp [locked_empty]
  | buy i solIn =>
    simp only [step] at h
    split at h
    · cases h
    · rename_i p hp
      split at h <;> cases h
      rename_i g
      obtain ⟨hl, hs, _⟩ := g
      simp only [hl] at *
      simp at bv br bs bc bk bd
      have hpaid := bd p (List.mem_of_getElem? hp)
      have mono : p.owed.toNat ≤ (p.owed + (min solIn (s.target - s.reserve) : Nat)).toNat := by omega
      have key : ∀ st, st = Status.live ∨ st = Status.completed → st ≠ .migrated := by intro st h; rcases h with h | h <;> simp [h]
      have hst : (if s.reserve + min solIn (s.target - s.reserve) = s.target then Status.completed else Status.live) = .live ∨
          (if s.reserve + min solIn (s.target - s.reserve) = s.target then Status.completed else Status.live) = .completed := by
        split <;> simp
      constructor
      · intro _
        simp only [total_set _ _ hp, Pos.locked] at *; omega
      · intro _
        simp only [total_set _ _ hp]; omega
      · intro _
        simp only [total_set _ _ hp]; omega
      · intro _; simp only; omega
      · intro _; simp
      · intro hm; exact absurd hm (key _ hst)
      · intro hm; exact absurd hm (key _ hst)
      · intro _ x hx
        rcases mem_set hx with hx | hx
        · exact bd x hx
        · subst hx; simp only [Pos.locked] at *; omega
  | sell i t =>
    simp only [step] at h
    split at h
    · cases h
    · rename_i p hp
      split at h
      · rename_i g
        obtain ⟨hl, h0, hpt, hst⟩ := g
        split at h
        · cases h
        · rename_i r hr
          split at h <;> cases h
          rename_i hv
          simp only [hl] at *
          simp at bv br bs bc bk bd
          have hpaid := bd p (List.mem_of_getElem? hp)
          have spec := (Curve.new s.target).reserve_spec hr
          have ht : (Curve.new s.target).t = s.target := rfl
          constructor
          · intro _
            simp only [total_set _ _ hp, Pos.locked] at *; omega
          · intro _
            simp only [total_set _ _ hp]; omega
          · intro _
            simp only [total_set _ _ hp]; omega
          · intro _; simp only; omega
          · intro _
            simp only
            rcases Nat.le_total r s.reserve with hle | hle
            · rw [Nat.min_eq_left hle]; omega
            · rw [Nat.min_eq_right hle]; omega
          · intro hm; simp at hm
          · intro hm; simp at hm
          · intro _ x hx
            rcases mem_set hx with hx | hx
            · exact bd x hx
            · subst hx; simp only [Pos.locked] at *; omega
      · cases h
  | fail =>
    simp only [step] at h
    split at h <;> cases h
    rename_i hl
    have hm : s.status ≠ .migrated := by rcases hl with hl | hl <;> simp [hl]
    constructor <;> simp
    · exact bv hm
    · exact bd hm
  | migrate =>
    simp only [step] at h
    split at h <;> cases h
    rename_i g
    obtain ⟨hl, hv, _⟩ := g
    simp only [hl] at *
    simp at bv br bs
    have := total_split s.ps
    constructor <;> simp
    · omega
    · exact bs
  | refund i =>
    simp only [step] at h
    split at h
    · cases h
    · rename_i p hp
      split at h <;> cases h
      rename_i g
      obtain ⟨hl, hv⟩ := g
      simp only [hl] at *
      simp at bv bd
      constructor <;> simp
      · rw [total_set _ _ hp, locked_empty]; omega
      · intro x hx
        rcases mem_set hx with hx | hx
        · exact bd x hx
        · subst hx; simp [locked_empty]
  | claim i =>
    simp only [step] at h
    split at h
    · cases h
    · rename_i p hp
      split at h <;> cases h
      rename_i g
      obtain ⟨hl, hv, ht⟩ := g
      simp only [hl] at *
      simp at bp bb
      constructor <;> simp
      · rw [total_set _ _ hp, profit_empty]; omega
      · rw [total_set _ _ hp]; simp only; omega

theorem books {target : Nat} {s : State} (h : Reachable target s) : Books s := by
  induction h with
  | start => exact books_start target
  | next _ hs ih => exact books_step ih hs

/-! ### What this means for people -/

/-- **Every refund is always covered.** If a coin has failed, anyone's refund goes through, whatever
happened before and whoever was refunded first, and it pays exactly what they had paid in. -/
theorem refund_always_covered {target : Nat} {s : State} (h : Reachable target s) (hf : s.status = .failed)
    {i : Nat} {p : Pos} (hp : s.ps[i]? = some p) :
    ∃ s', step s (.refund i) = some s' ∧ s'.vault + p.locked = s.vault ∧ (p.locked : Int) = p.paidIn := by
  have b := books h
  have hm : s.status ≠ .migrated := by simp [hf]
  have hle : p.locked ≤ s.vault := by
    have := b.vault hm
    have : (p.locked : Int) ≤ total (fun p => (p.locked : Int)) s.ps := le_total (fun p => (p.locked : Int)) (fun p => by simp) hp
    omega
  refine ⟨{ s with ps := s.ps.set i {}, vault := s.vault - p.locked }, ?_, ?_, ?_⟩
  · simp [step, hp, hf, hle]
  · simp only; omega
  · exact (b.paid hm p (List.mem_of_getElem? hp)).symm

/-- **A sale can always pay out**: before migration the vault holds at least anyone's locked SOL. -/
theorem locked_always_covered {target : Nat} {s : State} (h : Reachable target s) (hm : s.status ≠ .migrated)
    {i : Nat} {p : Pos} (hp : s.ps[i]? = some p) : p.locked ≤ s.vault := by
  have := (books h).vault hm
  have : (p.locked : Int) ≤ total (fun p => (p.locked : Int)) s.ps := le_total (fun p => (p.locked : Int)) (fun p => by simp) hp
  omega

/-- Until a coin migrates it can always be failed, so nobody's SOL can get stuck behind the rules. -/
theorem can_always_fail {s : State} (h : s.status = .live ∨ s.status = .completed) :
    ∃ s', step s .fail = some s' ∧ s'.status = .failed ∧ s'.ps = s.ps ∧ s'.vault = s.vault := by
  exact ⟨{ s with status := .failed }, by simp [step, h], rfl, rfl, rfl⟩

/-- **Once everyone is refunded the vault is empty.** No SOL is left behind, and none was missing. -/
theorem vault_empty_after_refunds {target : Nat} {s : State} (h : Reachable target s) (hf : s.status = .failed)
    (hall : ∀ p ∈ s.ps, p = {}) : s.vault = 0 := by
  have hv := (books h).vault (by simp [hf])
  have : ∀ l : List Pos, (∀ p ∈ l, p = {}) → total (fun p => (p.locked : Int)) l = 0 := by
    intro l hl
    induction l with
    | nil => rfl
    | cons a l ih =>
      have ha := hl a (by simp)
      have := ih (fun p hp => hl p (by simp [hp]))
      simp only [total, this, ha, locked_empty]; simp
  have := this s.ps hall
  omega

/-- **Migration only spends the curve's SOL**, and leaves exactly the winners' profits in the vault. -/
theorem migration_covered {target : Nat} {s : State} (h : Reachable target s) (hc : s.status = .completed) :
    s.reserve ≤ s.vault ∧ ((s.vault - s.reserve : Nat) : Int) = total (fun p => p.profit) s.ps := by
  have b := books h
  have h1 := b.vault (by simp [hc])
  have h2 := b.reserve (Or.inr hc)
  have h3 := total_split s.ps
  have h4 := total_nonneg (fun p => (p.profit : Int)) (fun p => by simp) s.ps
  constructor <;> omega

/-- **Every claim is always covered**: after migration, profit and tokens are there for everyone. -/
theorem claim_always_covered {target : Nat} {s : State} (h : Reachable target s) (hm : s.status = .migrated)
    {i : Nat} {p : Pos} (hp : s.ps[i]? = some p) :
    ∃ s', step s (.claim i) = some s' ∧ s'.vault + p.profit = s.vault ∧ s'.bank + p.tokens = s.bank := by
  have b := books h
  have h1 : p.profit ≤ s.vault := by
    have := b.profits hm
    have : (p.profit : Int) ≤ total (fun p => (p.profit : Int)) s.ps := le_total (fun p => (p.profit : Int)) (fun p => by simp) hp
    omega
  have h2 : p.tokens ≤ s.bank := by
    have := b.bank hm
    have : (p.tokens : Int) ≤ total (fun p => (p.tokens : Int)) s.ps := le_total (fun p => (p.tokens : Int)) (fun p => by simp) hp
    omega
  refine ⟨{ s with ps := s.ps.set i {}, vault := s.vault - p.profit, bank := s.bank - p.tokens }, ?_, ?_, ?_⟩
  · simp [step, hp, hm, h1, h2]
  · simp only; omega
  · simp only; omega

#print axioms refund_always_covered
#print axioms locked_always_covered
#print axioms vault_empty_after_refunds
#print axioms migration_covered
#print axioms claim_always_covered

end Dibs
