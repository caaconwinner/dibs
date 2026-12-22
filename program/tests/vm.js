// Thin wrapper so the tests can use web3.js types with the current LiteSVM.
const L = require('litesvm'); const { PublicKey } = require('@solana/web3.js'); const { getTransactionDecoder, lamports } = require('@solana/kit');
const A = k => k.toBase58();
class LiteSVM {
  constructor() { this.v = new L.LiteSVM(); }
  addProgramFromFile(k, f) { this.v.addProgramFromFile(A(k), f); }
  minBalance(n) { return this.v.minimumBalanceForRentExemption(BigInt(n)); }
  getClock() { return this.v.getClock(); } setClock(c) { this.v.setClock(c); }
  airdrop(k, n) { return this.v.airdrop(A(k), lamports(n)); }
  getBalance(k) { return this.v.getBalance(A(k)); }
  latestBlockhash() { return this.v.latestBlockhash(); } expireBlockhash() { this.v.expireBlockhash(); }
  setAccount(k, a) { this.v.setAccount({ address: A(k), lamports: lamports(BigInt(a.lamports)), data: new Uint8Array(a.data), executable: a.executable, programAddress: A(a.owner), space: BigInt(a.data.length) }); }
  getAccount(k) { const a = this.v.getAccount(A(k)); if (!a || a.exists === false) return null; return { lamports: Number(a.lamports), data: a.data, executable: a.executable, owner: new PublicKey(a.programAddress) }; }
  sendTransaction(tx) { return this.v.sendTransaction(getTransactionDecoder().decode(new Uint8Array(tx.serialize()))); }
}
module.exports = { LiteSVM, FailedTransactionMetadata: L.FailedTransactionMetadata, Clock: L.Clock };
