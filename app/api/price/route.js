// Live SOL price in dollars. Cached for everyone for 30 seconds; if one exchange is down the other is used.
const get = async (url, pick) => { const r = await fetch(url, { signal: AbortSignal.timeout(4000), cache: 'no-store' }); const p = Number(pick(await r.json())); if (!(p > 0 && p < 1e6)) throw new Error('bad price'); return p; };
const sources = [() => get('https://api.coinbase.com/v2/prices/SOL-USD/spot', j => j.data.amount), () => get('https://api.kraken.com/0/public/Ticker?pair=SOLUSD', j => Object.values(j.result)[0].c[0])];
export const dynamic = 'force-dynamic';
export async function GET() {
  for (const f of sources) try { return Response.json({ usd: await f() }, { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=300' } }); } catch (e) { console.error('price', e.message); }
  return Response.json({ usd: null }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
}
