import 'server-only';
import * as web3 from '@solana/web3.js';
import * as anchorModule from '@coral-xyz/anchor';
import * as spl from '@solana/spl-token';
import idlFile from './idl.json';
import { phase } from './curve';
const { PublicKey, Keypair, Transaction, Connection, ComputeBudgetProgram } = web3;
const anchor = anchorModule.default ?? anchorModule, { BN } = anchor;

export const live = () => ['PROGRAM_ID', 'RPC_URL', 'APPROVER_KEY', 'X_CLIENT_ID', 'X_CLIENT_SECRET', 'SESSION_SECRET', 'X_CODE_SECRET'].every(k => process.env[k]);
let _;
function ctx() {
  if (_) return _;
  const conn = new Connection(process.env.RPC_URL, 'confirmed');
  const approver = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(process.env.APPROVER_KEY)));
  const program = new anchor.Program({ ...idlFile, address: process.env.PROGRAM_ID }, { connection: conn, publicKey: approver.publicKey });
  return _ = { conn, approver, program, pid: program.programId };
}
const RAY = new PublicKey('CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C'), RAYFEE = new PublicKey('DNXgeM9EiiaAbaWvwjHj9fQQLAX5ZsfHyvmYUNRAdNC8');
const T22 = spl.TOKEN_2022_PROGRAM_ID, TOK = spl.TOKEN_PROGRAM_ID, WSOL = spl.NATIVE_MINT;
const pda = (s, p) => PublicKey.findProgramAddressSync(s.map(x => typeof x === 'string' ? Buffer.from(x) : x instanceof PublicKey ? x.toBuffer() : Buffer.from(x)), p ?? ctx().pid)[0];
// hex on purpose: decimal toString() of decoded bn.js numbers is unreliable
const num = b => (b.isNeg() ? -1 : 1) * Number(BigInt('0x' + b.abs().toString(16)));
export const key = s => { try { return new PublicKey(s); } catch { throw new Bad('Not a valid address'); } };
export class Bad extends Error {}

const cache = new Map();
async function cached(k, ms, f) { const c = cache.get(k); if (c && (c.busy || c.t > Date.now() - ms)) return c.v; const v = f(), e = { busy: true, t: 0, v }; cache.set(k, e); v.then(() => { e.busy = false; e.t = Date.now(); }, () => cache.delete(k)); // one request at a time per key
  if (cache.size > 500) cache.delete(cache.keys().next().value); return v; }

const view = (id, c) => ({ id, creator: c.creator.toBase58(), status: Object.keys(c.status)[0], target: num(c.target), reserve: num(c.reserve), sold: num(c.tokensSold), created: num(c.createdAt),
  completed: num(c.completedAt), high: num(c.high), highAt: num(c.highAt), closeAt: num(c.closeAt), mint: c.mint.toBase58(), pool: c.pool.toBase58(), name: c.name, symbol: c.symbol, uri: c.uri });
const okUri = u => { try { const x = new URL(u); return x.protocol === 'https:' && x.host.endsWith('.public.blob.vercel-storage.com'); } catch { return false; } };
async function withMeta(c) {
  if (!okUri(c.uri)) return c;
  const m = await cached('meta' + c.uri, 3600e3, async () => { const r = await fetch(c.uri, { signal: AbortSignal.timeout(3000) }); return r.json(); }).catch(() => null);
  return { ...c, image: m && okUri(m.image) ? m.image : undefined, description: typeof m?.description === 'string' ? m.description.slice(0, 300) : undefined };
}
export const config = () => cached('config', 30e3, () => ctx().program.account.config.fetch(pda(['config'])));
const everyCoin = () => cached('every', 3e3, async () => (await ctx().program.account.coin.all()).map(x => view(x.publicKey.toBase58(), x.account)).sort((a, b) => b.created - a.created));
export const coins = async () => Promise.all((await everyCoin()).slice(0, 120).map(withMeta));
export const coin = id => cached('coin' + id, 900, async () => { const a = await ctx().program.account.coin.fetchNullable(key(id)); if (!a) throw new Bad('No coin at this address'); return withMeta(view(id, a)); });

// Trades are read from the program's own events and kept in memory, so only new ones are fetched.
const history = new Map();
export const trades = id => cached('trades' + id, 900, async () => {
  const { conn, program } = ctx(), h = history.get(id) ?? { last: undefined, list: [] };
  const sigs = []; let before;
  for (let i = 0; i < 5; i++) { const p = await conn.getSignaturesForAddress(key(id), { until: h.last, before, limit: 1000 }); sigs.push(...p); if (p.length < 1000) break; before = p.at(-1).signature; }
  const good = sigs.filter(s => !s.err).reverse(); let last = sigs[0]?.signature; const parser = new anchor.EventParser(program.programId, program.coder);
  for (let i = 0; i < good.length; i += 50) {
    const txs = await Promise.all(good.slice(i, i + 50).map(s => conn.getTransaction(s.signature, { maxSupportedTransactionVersion: 0, commitment: 'confirmed' })));
    // a trade seconds old may be listed before it can be read: stop there and pick it up next time
    const gap = txs.findIndex((tx, j) => !tx && Date.now() / 1000 - (good[i + j].blockTime ?? 0) < 90);
    if (gap >= 0) { txs.length = gap; last = good[i + gap - 1]?.signature ?? h.last; }
    txs.forEach(tx => { if (!tx) return; for (const e of parser.parseLogs(tx.meta.logMessages)) if (e.name.toLowerCase() === 'trade' && e.data.coin.toBase58() === id)
      h.list.push({ t: tx.blockTime, r: num(e.data.reserve), buy: e.data.buy, sol: num(e.data.sol), tokens: num(e.data.tokens), who: e.data.owner.toBase58() }); });
    if (gap >= 0) break;
  }
  if (last) h.last = last;
  history.set(id, h); if (history.size > 100) history.delete(history.keys().next().value);
  return h.list;
});
const pview = p => ({ coin: p.coin.toBase58(), owner: p.owner.toBase58(), tokens: num(p.tokens), owed: num(p.owed) });
export const position = async (id, wallet) => { const p = await ctx().program.account.position.fetchNullable(pda(['position', key(id), key(wallet)])); return p && pview(p); };
export const positionsOf = async wallet => (await ctx().program.account.position.all([{ memcmp: { offset: 8, bytes: key(wallet).toBase58() } }])).map(p => pview(p.account));
export const linkOf = async wallet => { const l = await ctx().program.account.walletLink.fetchNullable(pda(['wallet', key(wallet)])); return l && Buffer.from(l.xCode).toString('hex'); };
export const balance = w => ctx().conn.getBalance(key(w));
// What selling would bring on Raydium right now, in lamports, from the pool's own balances. Null if it cannot be read.
const poolOf = c => cached('pool' + c.id, 10e3, async () => { const { conn } = ctx(), pool = new PublicKey(c.pool), v = m => conn.getTokenAccountBalance(pda(['pool_vault', pool, m], RAY)); const [s, t] = await Promise.all([v(WSOL), v(new PublicKey(c.mint))]); return { s: Number(s.value.amount), t: Number(t.value.amount) }; });
// Everything a wallet has on Dibs: open positions with their coin, and migrated tokens it still holds.
export async function wallet(w) {
  const [positions, all, held] = await Promise.all([positionsOf(w), everyCoin(), ctx().conn.getParsedTokenAccountsByOwner(key(w), { programId: T22 })]);
  const byId = new Map(all.map(c => [c.id, c])), byMint = new Map(all.filter(c => c.status === 'migrated').map(c => [c.mint, c])), got = new Map();
  for (const { account } of held.value) { const i = account.data.parsed.info, n = Number(i.tokenAmount.amount); if (n > 0 && byMint.has(i.mint)) got.set(i.mint, (got.get(i.mint) ?? 0) + n); }
  return { items: await Promise.all(positions.filter(p => byId.has(p.coin)).map(async p => ({ ...p, c: await withMeta(byId.get(p.coin)) }))),
    tokens: await Promise.all([...got].map(async ([m, n]) => { const c = byMint.get(m), p = await poolOf(c).catch(() => null); return { c: await withMeta(c), tokens: n, worth: p && p.t > 0 ? Math.floor(p.s * n / (p.t + n) * .9975) : null }; })) };
}

// The server builds every transaction itself, so it never signs something a browser made up.
export async function build(action, b, sess) {
  const { program, approver, conn, pid } = ctx(), m = program.methods, w = key(b.wallet);
  const needX = async () => {
    if (!sess) throw new Bad('Log in with X first');
    const l = await linkOf(b.wallet); if (l !== sess.x) throw new Bad(l ? 'This wallet is linked to a different X account' : 'Link your wallet to your X account first');
  };
  const cfg = await config(), int = (v, what) => { if (!Number.isSafeInteger(v) || v < 0) throw new Bad('Bad ' + what); return new BN(v.toString()); };
  let ix, extra = {};
  if (action === 'link') {
    if (!sess) throw new Bad('Log in with X first');
    ix = await m.linkX([...Buffer.from(sess.x, 'hex')]).accountsPartial({ wallet: w, approver: approver.publicKey }).instruction();
  } else if (action === 'create') {
    await needX();
    const name = String(b.name ?? '').trim(), symbol = String(b.symbol ?? '').trim().toUpperCase(), uri = String(b.uri ?? '');
    if (!name || Buffer.byteLength(name) > 32) throw new Bad('The name must be 1 to 32 characters');
    if (!/^[A-Z0-9]{1,10}$/.test(symbol)) throw new Bad('The ticker must be 1 to 10 letters or numbers');
    if (uri && !okUri(uri)) throw new Bad('Upload the picture again');
    const nonce = new BN(Date.now()), c = pda(['coin', w, nonce.toArrayLike(Buffer, 'le', 8)]); extra.coin = c.toBase58();
    ix = await m.createCoin(nonce, name, symbol, uri).accountsPartial({ creator: w, approver: approver.publicKey, coin: c }).instruction();
  } else if (action === 'buy') {
    await needX();
    ix = await m.buy(int(b.sol, 'amount'), int(b.min, 'amount')).accountsPartial({ owner: w, approver: approver.publicKey, coin: key(b.coin), feeWallet: cfg.feeWallet }).instruction();
  } else if (action === 'sell') { // no login needed, on purpose
    ix = await m.sell(int(b.tokens, 'amount'), int(b.min, 'amount')).accountsPartial({ owner: w, coin: key(b.coin), feeWallet: cfg.feeWallet }).instruction();
  } else if (action === 'refund') ix = await refundIx(b.coin, w);
  else if (action === 'claim') ix = await claimIx(b.coin, w, w);
  else if (action === 'announceClose' || action === 'finishClose') ix = await m[action]().accountsPartial({ admin: w, coin: key(b.coin) }).instruction();
  else if (action === 'emergencyClose') ix = await m.emergencyClose(String(b.reason ?? '').slice(0, 100)).accountsPartial({ admin: w, coin: key(b.coin) }).instruction();
  else throw new Bad('Unknown action');
  const tx = new Transaction(); tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 300_000 }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: Number(process.env.PRIORITY_FEE || 50_000) }), ix);
  tx.feePayer = w; tx.recentBlockhash = (await conn.getLatestBlockhash('confirmed')).blockhash;
  if (ix.keys.some(k => k.isSigner && k.pubkey.equals(approver.publicKey)) && !w.equals(approver.publicKey)) tx.partialSign(approver);
  return { tx: tx.serialize({ requireAllSignatures: false }).toString('base64'), ...extra };
}
const refundIx = (c, owner) => { c = key(c); return ctx().program.methods.refund().accountsPartial({ owner, coin: c, vault: pda(['vault', c]), position: pda(['position', c, owner]), walletLink: pda(['wallet', owner]) }).instruction(); };
const claimIx = (c, owner, payer) => { c = key(c); const vault = pda(['vault', c]), mint = pda(['mint', c]);
  return ctx().program.methods.claim().accountsPartial({ payer, owner, coin: c, vault, position: pda(['position', c, owner]), walletLink: pda(['wallet', owner]), mint,
    vaultToken: spl.getAssociatedTokenAddressSync(mint, vault, true, T22), ownerToken: spl.getAssociatedTokenAddressSync(mint, owner, true, T22), token2022Program: T22 }).instruction(); };

export async function relay(b64) {
  const { conn, pid } = ctx(); let tx;
  try { tx = Transaction.from(Buffer.from(b64, 'base64')); } catch { throw new Bad('Could not read the transaction'); }
  // Wallets may add their own safety instructions, but one of ours must be in there.
  if (!tx.instructions.some(i => i.programId.equals(pid))) throw new Bad('Not a transaction for this site');
  return confirm(tx.serialize());
}
async function confirm(raw) {
  const { conn, program } = ctx(); let sig;
  try { sig = await conn.sendRawTransaction(raw, { maxRetries: 5 }); } catch (e) { throw new Bad(explain(e)); }
  for (let i = 0; i < 40; i++) { const s = (await conn.getSignatureStatuses([sig])).value[0];
    if (s?.err) throw new Bad('The transaction failed: ' + JSON.stringify(s.err)); if (s && s.confirmationStatus !== 'processed') { cache.clear(); return sig; } await new Promise(r => setTimeout(r, 750)); }
  throw new Bad('Not confirmed yet. Check your wallet before trying again.');
}
function explain(e) {
  const s = (e.logs ?? []).join('\n') + e.message, m = s.match(/Error Message: (.+?)\.?\n/);
  if (m) return m[1].includes('expected this account to be already initialized') ? 'This account is not set up yet' : m[1];
  if (/insufficient lamports|insufficient funds|debit an account/.test(s)) return 'Not enough SOL in your wallet';
  if (/[Bb]lockhash/.test(s)) return 'That took too long. Try again.';
  return 'Solana rejected the transaction';
}

// Finishes a coin: migrates it, then pays everyone. Safe to call by anyone at any time.
const busy = new Set();
export async function crank(id) {
  if (busy.has(id)) return { busy: true }; busy.add(id);
  try {
    const { program, approver, conn } = ctx(), send = async ixs => { const tx = new Transaction(); tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 600_000 }), ...ixs); tx.feePayer = approver.publicKey; tx.recentBlockhash = (await conn.getLatestBlockhash('confirmed')).blockhash; tx.sign(approver); return confirm(tx.serialize()); };
    let c = view(id, await program.account.coin.fetch(key(id))), p = phase(c), migrated = false;
    if (p === 'completed') { await send([await migrateIx(id)]); migrated = true; p = 'migrated'; }
    if (p === 'open') return { nothing: true };
    const all = await program.account.position.all([{ memcmp: { offset: 40, bytes: id } }]); let paid = 0;
    for (let i = 0; i < Math.min(all.length, 60); i += 10) {
      const r = await Promise.allSettled(all.slice(i, i + 10).map(async x => send([p === 'migrated' ? await claimIx(id, x.account.owner, approver.publicKey) : await refundIx(id, x.account.owner)])));
      paid += r.filter(x => x.status === 'fulfilled').length;
    }
    return { migrated, paid, left: all.length - paid };
  } finally { busy.delete(id); }
}
async function migrateIx(id) {
  const { program, approver } = ctx(), c = key(id), amm = (await config()).ammConfig, vault = pda(['vault', c]), mint = pda(['mint', c]);
  const [a, b] = Buffer.compare(mint.toBuffer(), WSOL.toBuffer()) < 0 ? [mint, WSOL] : [WSOL, mint], pool = pda(['pool', amm, a, b], RAY), lp = pda(['pool_lp_mint', pool], RAY);
  const ata = (m, p) => spl.getAssociatedTokenAddressSync(m, vault, true, p);
  return program.methods.migrate(new BN(400_000_000)).accountsPartial({ payer: approver.publicKey, coin: c, vault, mint, wsolMint: WSOL, vaultToken: ata(mint, T22), vaultWsol: ata(WSOL, TOK), ammConfig: amm,
    poolAuthority: pda(['vault_and_lp_mint_auth_seed'], RAY), pool, lpMint: lp, vaultLp: ata(lp, TOK), poolVault0: pda(['pool_vault', pool, a], RAY), poolVault1: pda(['pool_vault', pool, b], RAY),
    raydiumFee: RAYFEE, observation: pda(['observation', pool], RAY), raydiumProgram: RAY, tokenProgram: TOK, token2022Program: T22 }).instruction();
}
export const route = f => async (req, c) => {
  try { if (!live()) return Response.json({ error: 'The site is in demo mode' }, { status: 503 }); return Response.json(await f(req, c)); }
  catch (e) { if (!(e instanceof Bad)) console.error(e); return Response.json({ error: e instanceof Bad ? e.message : 'Something broke on our side. Try again in a minute.' }, { status: e instanceof Bad ? 400 : 500 }); }
};
