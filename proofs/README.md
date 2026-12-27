# Proofs for the Dibs vault

Machine-checked in Lean 4. No outside libraries.

## What is proven (`Dibs/Proofs.lean`)
For every coin size, any number of people and any order of trades, sales, closes, refunds and claims:
- `refund_always_covered`: if a coin fails or is closed, every refund goes through and pays back exactly what that person has locked. The order of refunds does not matter.
- `locked_always_covered`: before migration the vault always holds at least anyone's locked SOL.
- `vault_empty_after_refunds`: after the last refund the vault is empty. Nothing is missing and nothing is left behind.
- `migration_covered`: migration only spends what the curve collected, and leaves exactly the winners' profits.
- `claim_always_covered`: after migration everyone's tokens and profits are there.

"Locked" means SOL paid in for buys, minus what already came back from sales. The 1% fee is separate and is not refunded.

## What is not proven
- The proofs are about `Dibs/Model.lean`, a hand-written copy of the rules, not the compiled program. The comparison below checks that they agree on real trades; it is a test, not a proof.
- Who may sign what, account checks, deadlines and the X limits.
- Upgrades. Whoever holds the upgrade key can replace the program, and then none of this applies.
- Solana, the token programs, Raydium, the website, and what a token is worth after migration.

This does not replace a security audit.

## Check it yourself
Install Lean with elan (https://lean-lang.org/install), then in this folder:
```
lake build
.lake/build/bin/replay trades data/trades.txt
```
The build lists the axioms used: only Lean's standard three (`propext`, `Classical.choice`, `Quot.sound`). `sorryAx` would mean a gap.

To make fresh comparison data from the program:
```
cd ../program
TRACE=/tmp/trades.txt npm test -- target/deploy/launchpad.so tests/raydium_cp_swap.so
VECTORS=/tmp/curve.txt cargo test vectors
```
