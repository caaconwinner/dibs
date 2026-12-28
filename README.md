# Dibs, terminal look
A second website for Dibs, on its own branch. The first site, the Solana program and the proofs are on [`main`](https://github.com/caaconwinner/dibs).

Call dibs on a coin. If it doesn't collect enough SOL within 2 hours, your locked SOL comes back, minus the 1% trading fee.

**Status: not audited and not live. The website is a play-money demo.**

The refund maths is formally proven in Lean 4. See [`proofs/`](https://github.com/caaconwinner/dibs/tree/main/proofs) for what that covers, what it doesn't, and how to check it yourself.

## Website
Runs in demo mode (play money) until every variable below is set in Vercel: Project, Settings, Environment Variables. Then redeploy.

| Name | What |
|---|---|
| PROGRAM_ID | Address printed by scripts/deploy.sh |
| RPC_URL | Your private Solana RPC address |
| APPROVER_KEY | Contents of the approver keypair file, like [12,34,...]. A separate wallet, never your admin wallet. It pays for migrations, so keep about 0.5 SOL in it |
| X_CLIENT_ID, X_CLIENT_SECRET | From your app at developer.x.com. Type: web app. Callback: https://YOUR-SITE/api/x/callback |
| SITE_URL | https://YOUR-SITE, no slash at the end |
| SESSION_SECRET | Random text, 32+ characters |
| X_CODE_SECRET | Different random text, 32+ characters. Back it up and never change it, or X accounts can link a second wallet |
| CRON_SECRET | Random text. Protects the daily clean-up |
| BLOB_READ_WRITE_TOKEN | Added automatically when you connect a Vercel Blob store. Needed for pictures |
