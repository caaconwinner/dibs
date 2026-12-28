import { route, wallet, linkOf, balance } from '@/lib/chain';
import { session } from '@/lib/session';
export const dynamic = 'force-dynamic';
export const GET = route(async req => { const w = req.nextUrl.searchParams.get('wallet'), s = session(req);
  const [have, l, sol] = await Promise.all([wallet(w), linkOf(w), balance(w)]); return { ...have, positions: have.items.map(({ c, ...p }) => p), sol, linked: !!l, linkedToMe: !!s && l === s.x }; });
