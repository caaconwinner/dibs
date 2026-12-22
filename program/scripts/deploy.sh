#!/usr/bin/env bash
# ./scripts/deploy.sh <rpc-url> <admin-keypair.json>
# Creates your own program address the first time (keys/program.json: keep it private and backed up), builds, deploys.
set -euo pipefail
cd "$(dirname "$0")/.."
RPC=$1; ADMIN=$2
mkdir -p keys target/deploy; chmod 700 keys
[ -f keys/program.json ] || solana-keygen new --no-bip39-passphrase -s -o keys/program.json
ID=$(solana-keygen pubkey keys/program.json)
sed -i.bak -E "s/^declare_id!\(\"[^\"]+\"\);/declare_id!(\"$ID\");/" programs/launchpad/src/lib.rs && rm -f programs/launchpad/src/lib.rs.bak
node -e "const f='target/idl/launchpad.json',fs=require('fs'),j=JSON.parse(fs.readFileSync(f));j.address='$ID';fs.writeFileSync(f,JSON.stringify(j,null,2))"
${BUILD:-cargo build-sbf --arch v3 --tools-version v1.56}
SO=${SO:-target/deploy/launchpad.so}
SIZE=$(wc -c < "$SO")
echo "Program $ID, $SIZE bytes. Locks about $(solana -u "$RPC" rent $((SIZE + 45)) | grep -i exempt)"
echo "Admin balance: $(solana -u "$RPC" -k "$ADMIN" balance)"
[ "${YES:-}" = 1 ] || { read -rp "Deploy to $RPC? Type yes: " a; [ "$a" = yes ]; }
solana -u "$RPC" -k "$ADMIN" program deploy "$SO" --program-id keys/program.json --upgrade-authority "$ADMIN"
