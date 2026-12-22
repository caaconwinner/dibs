import { route, coin, trades, position } from '@/lib/chain';
export const dynamic = 'force-dynamic';
export const GET = route(async req => { const q = req.nextUrl.searchParams, id = q.get('id'), w = q.get('wallet');
  const [c, t, p] = await Promise.all([coin(id), trades(id), w ? position(id, w) : null]); return { coin: c, trades: t, position: p }; });
