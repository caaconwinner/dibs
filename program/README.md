# Virtual launchpad (Solana program)

**Not audited. Start with a small target and only your own SOL.**

Rules: SOL is taken only if the coin migrates. 2 hours to fill, otherwise all locked SOL goes back. 1% fee per trade, never refunded. 2.5% max bag per X account. Handles never go on-chain.

## You need
- About 2.5 SOL in an admin wallet for the first test (roughly 1.1 SOL is locked for the program, the rest is for testing). You get the program's SOL back with `solana program close`, but that permanently kills the address.
- Rust, Node, and Solana CLI 4.5 or newer: https://docs.anza.xyz/cli/install
- `cargo install cargo-build-sbf` (4.2 or newer). Mainnet only accepts the SBPFv3 format since 10 December 2026.
- Your own RPC URL. The public one is often rate limited.

## Deploy
```
npm install
./scripts/deploy.sh <rpc-url> <admin-keypair.json>
node scripts/setup.js <rpc-url> <admin-keypair.json> <approver-pubkey> <fee-wallet-pubkey> 0.5
```
The last number is the target in SOL. 0.5 is the minimum; use 85 for real launches. It applies to new coins only.
Back up `keys/program.json` and the admin keypair. Never share either.

## Things that matter
- **At least 31 different wallets are needed to fill a coin**, because 76% of supply is sold on the curve and each may hold 2.5%.
- Whoever calls `migrate` pays about 0.17 SOL, mostly Raydium's pool fee (0.15 SOL assumed; check the current fee).
- The pool opens 60 seconds after migration so everyone can claim first. Your server should call `claim` for all holders in that minute, and `refund` for everyone when a coin fails.
- The server co-signs `link_x`, `create_coin` and `buy`. It must check the whole transaction before signing, and store X IDs only as HMAC-SHA256(secret, id).
- Selling, refunds and claims never need the server.

## Test
`npm test -- target/deploy/launchpad.so tests/raydium_cp_swap.so`
