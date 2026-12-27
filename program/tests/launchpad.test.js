// Runs full launches against the real Raydium CPMM program in a local Solana VM.
// node launchpad.test.js <launchpad.so> <raydium_cp_swap.so>
const { LiteSVM, FailedTransactionMetadata, Clock } = require('./vm');
const { Keypair, PublicKey: PK, Transaction, SystemProgram, TransactionInstruction, ComputeBudgetProgram } = require('@solana/web3.js');
const anchor = require('@coral-xyz/anchor'), spl = require('@solana/spl-token');
const { createHash } = require('crypto'), fs = require('fs'), assert = require('assert');
const { BN } = anchor;
const big = x => BigInt('0x' + x.toString(16)); // decimal toString() of bn.js is broken for large values here
const idl = JSON.parse(fs.readFileSync(__dirname + '/../target/idl/launchpad.json'));
const PID = new PK(idl.address), RAY = new PK('CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C');
const RAYFEE = new PK('DNXgeM9EiiaAbaWvwjHj9fQQLAX5ZsfHyvmYUNRAdNC8'), WSOL = spl.NATIVE_MINT;
const LOADER = new PK('BPFLoaderUpgradeab1e11111111111111111111111'), T22 = spl.TOKEN_2022_PROGRAM_ID, TOK = spl.TOKEN_PROGRAM_ID;
const SOL = 1e9, SUPPLY = 10n ** 15n, BAG = 25n * 10n ** 12n;
let RENT0;
const pda = (s, p = PID) => PK.findProgramAddressSync(s.map(x => typeof x === 'string' ? Buffer.from(x) : x.toBuffer ? x.toBuffer() : x), p)[0];
const AMM = pda(['amm_config', Buffer.from([0, 0])], RAY);
const disc = s => createHash('sha256').update(s).digest().subarray(0, 8);
const prog = new anchor.Program(idl, { connection: null, publicKey: PK.default });
const coder = prog.coder.accounts;
let svm, admin, server, feeW, config;

function setup(target) {
  svm = new LiteSVM();
  admin = Keypair.generate(); server = Keypair.generate(); feeW = Keypair.generate().publicKey; config = pda(['config']);
  svm.addProgramFromFile(RAY, process.argv[3]);
  RENT0 = Number(svm.minBalance(0));
  const c = svm.getClock(); c.unixTimestamp = 1_800_000_000n; svm.setClock(c);
  for (const k of [admin.publicKey, server.publicKey, feeW]) svm.airdrop(k, 1000n * BigInt(SOL));
  const u64 = n => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
  const amm = Buffer.concat([disc('account:AmmConfig'), Buffer.from([255, 0, 0, 0]), u64(2500), u64(120000), u64(40000), u64(150000000), Buffer.alloc(236 - 44)]);
  svm.setAccount(AMM, { lamports: SOL, data: amm, owner: RAY, executable: false });
  const wsol = Buffer.alloc(165);
  spl.AccountLayout.encode({ mint: WSOL, owner: admin.publicKey, amount: 0n, delegateOption: 0, delegate: PK.default, state: 1, isNativeOption: 1, isNative: 2039280n, delegatedAmount: 0n, closeAuthorityOption: 0, closeAuthority: PK.default }, wsol);
  svm.setAccount(RAYFEE, { lamports: 2039280, data: wsol, owner: TOK, executable: false });
  if (!svm.getAccount(WSOL)) {
    const m = Buffer.alloc(82); spl.MintLayout.encode({ mintAuthorityOption: 0, mintAuthority: PK.default, supply: 0n, decimals: 9, isInitialized: true, freezeAuthorityOption: 0, freezeAuthority: PK.default }, m);
    svm.setAccount(WSOL, { lamports: SOL, data: m, owner: TOK, executable: false });
  }
  // upgrade authority record, so init_config can be checked for real
  const pd = pda([PID], LOADER);
  const elf = fs.readFileSync(process.argv[2]);
  svm.setAccount(pd, { lamports: 100 * SOL, data: Buffer.concat([Buffer.from([3, 0, 0, 0]), u64(0), Buffer.from([1]), admin.publicKey.toBuffer(), elf]), owner: LOADER, executable: false });
  svm.setAccount(PID, { lamports: SOL, data: Buffer.concat([Buffer.from([2, 0, 0, 0]), pd.toBuffer()]), owner: LOADER, executable: true });
  const params = { approver: server.publicKey, feeWallet: feeW, target: new BN(target), ammConfig: AMM, openDelay: 60 };
  return { params, pd };
}
const send = (ixs, signers) => {
  const tx = new Transaction(); tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }), ...[].concat(ixs));
  tx.recentBlockhash = svm.latestBlockhash(); tx.feePayer = signers[0].publicKey; tx.sign(...signers);
  const size = tx.serialize().length, r = svm.sendTransaction(tx); svm.expireBlockhash();
  if (r instanceof FailedTransactionMetadata) { const e = new Error(r.err().toString() + '\n' + r.meta().logs().join('\n')); throw e; }
  return { cu: Number(r.computeUnitsConsumed()), size };
};
const fails = async (f, code) => { try { await f(); } catch (e) { assert(e.message.includes(code), `wanted ${code}, got ${e.message.slice(0, 1500)}`); return; } assert.fail('should have failed with ' + code); };
const bal = k => Number(svm.getBalance(k) ?? 0n);
const get = (n, k) => { const a = svm.getAccount(k); return a && a.data.length ? coder.decode(n, Buffer.from(a.data)) : null; };
const pass = s => { const c = svm.getClock(); c.unixTimestamp += BigInt(s); svm.setClock(c); };
let xn = 0;
const user = async (sol = 100) => {
  const k = Keypair.generate(); svm.airdrop(k.publicKey, BigInt(sol * SOL)); const code = createHash('sha256').update('x' + xn++).digest(); k.code = code;
  send(await prog.methods.linkX([...code]).accountsPartial({ wallet: k.publicKey, approver: server.publicKey }).instruction(), [k, server]); return k;
};
let nonce = 0;
const launch = async (u) => {
  const n = new BN(nonce++), coin = pda(['coin', u.publicKey, n.toArrayLike(Buffer, 'le', 8)]);
  send(await prog.methods.createCoin(n, 'Granny', 'GRAN', 'https://example.com/a.json').accountsPartial({ creator: u.publicKey, approver: server.publicKey, coin }).instruction(), [u, server]);
  return coin;
};
const pos = (coin, u) => pda(['position', coin, u.publicKey]);
const buy = async (coin, u, sol, min = 0, signer = server) => send(await prog.methods.buy(new BN(Math.round(sol)), new BN(min)).accountsPartial({ owner: u.publicKey, approver: signer.publicKey, coin, feeWallet: feeW }).instruction(), [u, signer]);
const sell = async (coin, u, t, min = 0) => send(await prog.methods.sell(new BN(big(t).toString(16), 16), new BN(min)).accountsPartial({ owner: u.publicKey, coin, feeWallet: feeW }).instruction(), [u]);
const refund = async (coin, u) => send(await prog.methods.refund().accountsPartial({ owner: u.publicKey, coin, vault: pda(['vault', coin]), position: pos(coin, u), walletLink: pda(['wallet', u.publicKey]) }).instruction(), [server]);
const adminIx = (m, coin, a, ...x) => prog.methods[m](...x).accountsPartial({ admin: a.publicKey, coin }).instruction().then(i => send(i, [a]));
const migrate = async (coin, maxCost = 0.4 * SOL) => {
  const vault = pda(['vault', coin]), mint = pda(['mint', coin]), [m0, m1] = Buffer.compare(mint.toBuffer(), WSOL.toBuffer()) < 0 ? [mint, WSOL] : [WSOL, mint];
  const pool = pda(['pool', AMM, m0, m1], RAY), lp = pda(['pool_lp_mint', pool], RAY), ata = (m, p) => spl.getAssociatedTokenAddressSync(m, vault, true, p);
  const r = send(await prog.methods.migrate(new BN(maxCost)).accountsPartial({ payer: server.publicKey, coin, vault, mint, wsolMint: WSOL, vaultToken: ata(mint, T22), vaultWsol: ata(WSOL, TOK),
    ammConfig: AMM, poolAuthority: pda(['vault_and_lp_mint_auth_seed'], RAY), pool, lpMint: lp, vaultLp: ata(lp, TOK), poolVault0: pda(['pool_vault', pool, m0], RAY), poolVault1: pda(['pool_vault', pool, m1], RAY),
    raydiumFee: RAYFEE, observation: pda(['observation', pool], RAY), raydiumProgram: RAY, tokenProgram: TOK, token2022Program: T22 }).instruction(), [server]);
  return { ...r, mint, pool, lp, vault, m0, m1 };
};
const claim = async (coin, u, mint) => { const vault = pda(['vault', coin]);
  return send(await prog.methods.claim().accountsPartial({ payer: server.publicKey, owner: u.publicKey, coin, vault, position: pos(coin, u), walletLink: pda(['wallet', u.publicKey]), mint,
    vaultToken: spl.getAssociatedTokenAddressSync(mint, vault, true, T22), ownerToken: spl.getAssociatedTokenAddressSync(mint, u.publicKey, false, T22), token2022Program: T22 }).instruction(), [server]); };
const check = (coin, us) => { // the books must balance after every step
  const c = get('coin', coin); let owed = 0, locked = 0, t = 0n;
  for (const u of us) { const p = get('position', pos(coin, u)); if (!p) continue; owed += p.owed.toNumber(); locked += Math.max(p.owed.toNumber(), 0); t += big(p.tokens); }
  assert.equal(owed, c.reserve.toNumber()); assert.equal(t, big(c.tokensSold)); assert.equal(bal(pda(['vault', coin])), locked + RENT0);
};
const fill = async (coin, us) => { for (let g = 0; g < 400; g++) { const c = get('coin', coin); if (c.status.completed) return; const u = us[g % us.length];
  let s = c.target.toNumber() / 25; for (let i = 0; i < 12; i++, s /= 2) { try { await buy(coin, u, Math.max(s, 1e6)); break; } catch (e) { if (!/BagTooBig/.test(e.message)) throw e; } } } throw new Error('did not fill'); };
const tests = [];
const test = (n, f) => tests.push([n, f]);

(async () => {
  let S = setup(5 * SOL);
  const init = a => prog.methods.initConfig(S.params).accountsPartial({ admin: a.publicKey, program: PID, programData: S.pd }).instruction().then(i => send(i, [a]));
  test('only the upgrade authority can set up the program', async () => { const evil = Keypair.generate(); svm.airdrop(evil.publicKey, 10n * BigInt(SOL)); await fails(() => init(evil), 'NotAllowed'); await init(admin); });
  test('hold to failure: full SOL back, fee kept', async () => {
    const [cr, a, b] = [await user(), await user(), await user()], coin = await launch(cr); const f0 = bal(feeW), a0 = bal(a.publicKey);
    await buy(coin, a, 0.05 * SOL); await buy(coin, b, 0.05 * SOL); check(coin, [a, b]);
    await fails(() => refund(coin, a), 'WrongStatus'); pass(7199); await fails(() => refund(coin, a), 'WrongStatus'); pass(1);
    await fails(() => buy(coin, a, 0.01 * SOL), 'Expired'); await refund(coin, a); await refund(coin, b); assert.equal(bal(pda(['vault', coin])), RENT0);
    assert.equal(bal(feeW) - f0, 0.001 * SOL); assert.equal(a0 - bal(a.publicKey), 0.0005 * SOL + 20000); // fee + network fees of two transactions (one was rejected)
    await fails(() => refund(coin, a), 'AccountNotInitialized');
  });
  test('pending profit is cancelled on failure, losers are made whole', async () => {
    const [cr, a, b] = [await user(), await user(), await user()], coin = await launch(cr), b0 = bal(b.publicKey), a0 = bal(a.publicKey);
    await buy(coin, a, 0.05 * SOL); const others = []; for (let i = 0; i < 14; i++) { const u = await user(); others.push(u); await buy(coin, u, 0.07 * SOL); }
    await buy(coin, b, 0.07 * SOL); const all = [a, b, ...others];
    await sell(coin, a, get('position', pos(coin, a)).tokens); check(coin, all);
    assert(get('position', pos(coin, a)).owed.toNumber() < 0);
    await sell(coin, b, get('position', pos(coin, b)).tokens); check(coin, all);
    pass(7200); for (const u of all) await refund(coin, u);
    assert(a0 - bal(a.publicKey) < 0.002 * SOL && a0 > bal(a.publicKey)); assert(b0 - bal(b.publicKey) < 0.003 * SOL);
    assert.equal(bal(pda(['vault', coin])), RENT0);
  });
  test('2.5% max bag, server approval and linked X are enforced', async () => {
    const [cr, a] = [await user(), await user()], coin = await launch(cr); await fails(() => buy(coin, a, 0.5 * SOL), 'BagTooBig');
    const evil = Keypair.generate(); svm.airdrop(evil.publicKey, BigInt(SOL)); await fails(() => buy(coin, a, 0.01 * SOL, 0, evil), 'NotAllowed');
    const no = Keypair.generate(); svm.airdrop(no.publicKey, BigInt(SOL)); await fails(() => buy(coin, no, 0.01 * SOL), 'AccountNotInitialized');
    await fails(async () => send(await prog.methods.linkX([...a.code]).accountsPartial({ wallet: no.publicKey, approver: server.publicKey }).instruction(), [no, server]), 'already in use');
  });
  test('unlink waits for 7 days and closed positions', async () => {
    const [cr, a] = [await user(), await user()], coin = await launch(cr); await buy(coin, a, 0.01 * SOL);
    const un = async () => send(await prog.methods.unlinkX().accountsPartial({ wallet: a.publicKey, xLink: pda(['x', a.code]) }).instruction(), [a]);
    await fails(un, 'OpenPositions'); pass(7200); await refund(coin, a); await fails(un, 'TooEarly'); pass(7 * 86400); await un();
    assert(!get('walletLink', pda(['wallet', a.publicKey])));
  });
  test('admin close: dead-coin rules, cancel by new high, emergency, and no strangers', async () => {
    const [cr, a, b] = [await user(), await user(), await user()], coin = await launch(cr); await buy(coin, a, 0.05 * SOL);
    await fails(() => adminIx('emergencyClose', coin, a, 'x'), 'NotAllowed'); await fails(() => adminIx('announceClose', coin, admin), 'NotDead');
    pass(1800); await adminIx('announceClose', coin, admin); await buy(coin, b, 0.02 * SOL); pass(300); await fails(() => adminIx('finishClose', coin, admin), 'TooEarly');
    pass(1500); await adminIx('announceClose', coin, admin); await fails(() => adminIx('finishClose', coin, admin), 'TooEarly'); pass(300); await adminIx('finishClose', coin, admin);
    await fails(() => buy(coin, a, 0.01 * SOL), 'WrongStatus'); await refund(coin, a); await refund(coin, b); assert.equal(bal(pda(['vault', coin])), RENT0);
    const c2 = await launch(cr); await buy(c2, a, 0.05 * SOL); await adminIx('emergencyClose', c2, admin, 'Scam'); await refund(c2, a); assert.equal(bal(pda(['vault', c2])), RENT0);
  });
  test('full launch: fill, migrate to Raydium, claim, swap', async () => {
    const us = []; for (let i = 0; i < 45; i++) us.push(await user()); const w = us[0], coin = await launch(us[1]);
    await buy(coin, w, 0.07 * SOL); for (const u of us.slice(1, 30)) await buy(coin, u, 0.07 * SOL);
    await sell(coin, w, get('position', pos(coin, w)).tokens); const profit = -get('position', pos(coin, w)).owed.toNumber(); assert(profit > 0); check(coin, us);
    await fails(() => migrate(coin), 'WrongStatus'); await fill(coin, us.slice(1)); check(coin, us);
    await fails(() => sell(coin, us[2], 1000), 'WrongStatus'); await fails(() => migrate(coin, 0.05 * SOL), '');
    // someone tries to jam migration by sending dust to its addresses first
    const mintA = pda(['mint', coin]), va = pda(['vault', coin]);
    send([mintA, va].map(k => SystemProgram.transfer({ fromPubkey: server.publicKey, toPubkey: k, lamports: 1_000_000 })), [server]);
    const p0 = bal(server.publicKey), c = get('coin', coin), m = await migrate(coin);
    console.log(`   migration: ${m.cu} compute units, ${m.size} byte tx, costs caller ${((p0 - bal(server.publicKey)) / SOL).toFixed(4)} SOL`);
    const side = m.m0.equals(WSOL) ? [0, 1] : [1, 0], pv = [m.m0, m.m1].map(x => pda(['pool_vault', m.pool, x], RAY));
    const solV = svm.getAccount(pv[side[0]]), tokV = svm.getAccount(pv[side[1]]), amt = a => Buffer.from(a.data).readBigUInt64LE(64);
    assert.equal(amt(solV), big(c.target)); assert.equal(amt(tokV), SUPPLY - big(c.tokensSold));
    const mint = spl.unpackMint(m.mint, { ...svm.getAccount(m.mint), data: Buffer.from(svm.getAccount(m.mint).data) }, T22); assert.equal(mint.supply, SUPPLY); assert.equal(mint.mintAuthority, null); assert.equal(mint.freezeAuthority, null);
    const md = spl.getExtensionData(spl.ExtensionType.TokenMetadata, mint.tlvData); assert(md.toString('latin1').includes('Granny'));
    assert.equal(spl.MintLayout.decode(Buffer.from(svm.getAccount(m.lp).data)).supply, 0n);
    const w0 = bal(w.publicKey), prent = bal(pos(coin, w)); await claim(coin, w, m.mint); assert.equal(bal(w.publicKey) - w0, profit + prent);
    await fails(() => refund(coin, us[2]), 'WrongStatus');
    let got = 0n; for (const u of us.slice(1)) if (get('position', pos(coin, u))) { const want = big(get('position', pos(coin, u)).tokens); await claim(coin, u, m.mint);
      if (want) { const h = amt(svm.getAccount(spl.getAssociatedTokenAddressSync(m.mint, u.publicKey, false, T22))); assert.equal(h, want); got += h; assert(h <= BAG); } }
    assert.equal(got, big(c.tokensSold)); assert(bal(va) >= RENT0 && bal(va) <= RENT0 + 1_000_000);
    // sell into the pool: blocked during the claim minute, works after
    const s = us[3], ta = spl.getAssociatedTokenAddressSync(m.mint, s.publicKey, false, T22), wa = spl.getAssociatedTokenAddressSync(WSOL, s.publicKey);
    const d = Buffer.concat([disc('global:swap_base_input'), Buffer.alloc(16)]); d.writeBigUInt64LE(10n ** 12n, 8);
    const k = (pubkey, isWritable = true, isSigner = false) => ({ pubkey, isWritable, isSigner });
    const swap = () => send([spl.createAssociatedTokenAccountIdempotentInstruction(s.publicKey, wa, s.publicKey, WSOL), new TransactionInstruction({ programId: RAY, data: d, keys: [k(s.publicKey, true, true), k(pda(['vault_and_lp_mint_auth_seed'], RAY), false), k(AMM, false), k(m.pool), k(ta), k(wa), k(pv[side[1]]), k(pv[side[0]]), k(T22, false), k(TOK, false), k(m.mint, false), k(WSOL, false), k(pda(['observation', m.pool], RAY))] })], [s]);
    await fails(async () => swap(), ''); pass(61); swap(); assert(amt(svm.getAccount(wa)) > 0n);
    console.log(`   holders at migration: ${us.length - 1} wallets available, pool got ${c.target.toNumber() / SOL} SOL and ${(Number(SUPPLY - big(c.tokensSold)) / 1e13).toFixed(1)}% of supply`);
  });
  test('coin fills but nobody migrates it: refunds open after 2 hours', async () => {
    const us = []; for (let i = 0; i < 40; i++) us.push(await user()); const coin = await launch(us[0]); await fill(coin, us); await fails(() => refund(coin, us[0]), 'WrongStatus');
    pass(7200); await fails(() => migrate(coin), 'Expired'); for (const u of us) if (get('position', pos(coin, u))) await refund(coin, u); assert.equal(bal(pda(['vault', coin])), RENT0);
  });
  test('random trading: books balance after every random trade, both endings', async () => {
    const us = []; for (let i = 0; i < 45; i++) us.push(await user(1000)); let ops = 0, migrated = 0;
    for (let round = 0; round < 6; round++) { const coin = await launch(us[0]);
      for (let i = 0; i < 250; i++) { const u = us[Math.random() * 45 | 0], p = get('position', pos(coin, u)); if (!get('coin', coin).status.open) break;
        try { if (p && !p.tokens.isZero() && Math.random() < 0.35 - round * 0.03) await sell(coin, u, p.tokens.muln(1 + Math.random() * 100 | 0).divn(100)); else await buy(coin, u, 1e6 + Math.random() * 1.5e8); ops++; }
        catch (e) { if (!/BagTooBig|TooSmall/.test(e.message)) throw e; } check(coin, us); }
      if (round > 2) { await fill(coin, us); check(coin, us); const m = await migrate(coin); for (const u of us) if (get('position', pos(coin, u))) await claim(coin, u, m.mint); migrated++; }
      else { pass(7200); for (const u of us) if (get('position', pos(coin, u))) await refund(coin, u); }
      assert.equal(bal(pda(['vault', coin])), RENT0); }
    console.log(`   ${ops} trades, ${migrated} migrations, every vault emptied exactly`);
  });
  if (process.env.TRACE) { // write real trades to a file, for proofs/Replay.lean to compare with the proven rules
    const out = [], ST = ['open', 'completed', 'migrated', 'failed', 'closed']; let n = 0, no = 0;
    const R = (() => { let x = 2463534242; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; })();
    for (const [k, target] of [0.5, 1, 1.234567891, 5, 17.77, 85, 85, 200].entries()) {
      S = setup(Math.round(target * SOL)); await init(admin); const us = []; for (let i = 0; i < 45; i++) us.push(await user(5000)); const coin = await launch(us[0]), T = Math.round(target * SOL);
      out.push(`N ${T}`); for (const _ of us) out.push('J');
      const state = (i, mint) => { const c = get('coin', coin), p = get('position', pos(coin, us[i])), v = pda(['vault', coin]); const st = ST.findIndex(s => c.status[s]);
        const ta = mint && svm.getAccount(spl.getAssociatedTokenAddressSync(mint, v, true, T22)), bank = ta ? Buffer.from(ta.data).readBigUInt64LE(64) : 0n;
        return `= ${st > 2 ? 3 : st} ${c.reserve.toNumber()} ${big(c.tokensSold)} ${bal(v) - RENT0} ${bank} ${p ? big(p.tokens) : 0} ${p ? p.owed.toNumber() : 0}`; };
      const go = async (op, i, f) => { n++; try { await f(); out.push(op + ' ' + state(i)); } catch (e) { if (!/BagTooBig|TooSmall|Slippage|WrongStatus/.test(e.message)) throw e; no++; out.push(op + ' = no'); } };
      for (let j = 0; j < 420 && get('coin', coin).status.open; j++) { const i = R() * 45 | 0, p = get('position', pos(coin, us[i])), h = p ? big(p.tokens) : 0n, calm = k % 2;
        if (p && h > 0n && R() < (calm ? 0.42 : 0.2)) { const t = R() < .3 ? h : R() < .04 ? h + 1n : h * BigInt(1 + (R() * 1e6 | 0)) / 1000000n || 1n; await go(`S ${i} ${t}`, i, () => sell(coin, us[i], new BN(t.toString(16), 16))); }
        else { const s = Math.max(1e6, Math.floor(R() ** 3 * T / (R() < .05 ? 5 : 30))); await go(`B ${i} ${s}`, i, () => buy(coin, us[i], s)); } }
      if (k % 4 === 0 || k === 6) for (let g = 0; g < 4000 && get('coin', coin).status.open; g++) { const i = g % 45, s = Math.max(1e6, Math.floor(T / 25 / 2 ** (R() * 9 | 0))); await go(`B ${i} ${s}`, i, () => buy(coin, us[i], s)); }
      if (get('coin', coin).status.completed && k !== 4) { const m = await migrate(coin); out.push('M ' + state(0, m.mint)); for (let i = 44; i >= 0; i--) if (get('position', pos(coin, us[i]))) { await claim(coin, us[i], m.mint); out.push(`C ${i} ` + state(i, m.mint)); } }
      else { await adminIx('emergencyClose', coin, admin, 'x'); out.push('F ' + state(0)); for (let i = 0; i < 45; i++) if (get('position', pos(coin, us[i]))) { await refund(coin, us[i]); out.push(`R ${i} ` + state(i)); } }
      assert.equal(bal(pda(['vault', coin])), RENT0); console.log(`target ${target}: ends ${ST.find(s => get('coin', coin).status[s])}`);
    }
    fs.writeFileSync(process.env.TRACE, out.join('\n') + '\n'); console.log(`${n} trades, ${no} of them rejected`); process.exit(0);
  }
  let bad = 0;
  for (const [n, f] of tests) { try { await f(); console.log('PASS', n); } catch (e) { bad++; console.log('FAIL', n, '\n', (e.stack || '' + e).slice(0, 2500)); if (n.startsWith('only the')) break; } }
  console.log(bad ? `${bad} FAILED` : `all ${tests.length} passed`); process.exit(bad ? 1 : 0);
})();
