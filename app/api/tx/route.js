import { route, build, Bad } from '@/lib/chain';
import { session, sameOrigin } from '@/lib/session';
export const POST = route(async req => { if (!sameOrigin(req)) throw new Bad('Wrong site'); const b = await req.json(); return build(b.action, b, session(req)); });
