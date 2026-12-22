// First-time setup, or changing settings later. Uses your own keypair file; nothing leaves your computer except the transaction.
// node setup.js <rpc-url> <admin-keypair.json> <approver-pubkey> <fee-wallet-pubkey> <target-in-SOL>
const fs = require('fs'), path = require('path');
const { Connection, Keypair, PublicKey } = require('@solana/web3.js');
const anchor = require('@coral-xyz/anchor');
(async () => {
  const [rpc, keyFile, approver, feeWallet, target] = process.argv.slice(2);
  if (!target) throw new Error('usage: node setup.js <rpc> <admin.json> <approver> <fee wallet> <target SOL>');
  const admin = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(keyFile))));
  const conn = new Connection(rpc, 'confirmed');
  const program = new anchor.Program(JSON.parse(fs.readFileSync(path.join(__dirname, '../target/idl/launchpad.json'))),
    new anchor.AnchorProvider(conn, new anchor.Wallet(admin), { commitment: 'confirmed' }));
  const params = { approver: new PublicKey(approver), feeWallet: new PublicKey(feeWallet), target: new anchor.BN(Math.round(target * 1e9)),
    ammConfig: new PublicKey('D4FPEruKEHrG5TenZ2mpDGEfu1iUvTiqBxvpU8HLBvC2'), // Raydium CPMM fee tier 0
    openDelay: 60 };
  const [config] = PublicKey.findProgramAddressSync([Buffer.from('config')], program.programId);
  if (!(await conn.getAccountInfo(params.feeWallet))) throw new Error('Fee wallet is empty. Send it a little SOL first.');
  const [programData] = PublicKey.findProgramAddressSync([program.programId.toBuffer()], new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111'));
  const sig = await conn.getAccountInfo(config)
    ? await program.methods.setConfig(params).accountsPartial({ admin: admin.publicKey }).rpc()
    : await program.methods.initConfig(params).accountsPartial({ admin: admin.publicKey, program: program.programId, programData }).rpc();
  const c = await program.account.config.fetch(config);
  console.log('ok', sig, '\nprogram', program.programId.toBase58(), '\ntarget', c.target.toNumber() / 1e9, 'SOL, approver', c.approver.toBase58());
})().catch(e => { console.error(e.message || e); process.exit(1); });
