import { route, positionsOf, linkOf, balance } from '@/lib/chain';
import { session } from '@/lib/session';
export const dynamic = 'force-dynamic';
export const GET = route(async req => { const w = req.nextUrl.searchParams.get('wallet'), s = session(req);
  const [positions, l, sol] = await Promise.all([positionsOf(w), linkOf(w), balance(w)]); return { positions, sol, linked: !!l, linkedToMe: !!s && l === s.x }; });
