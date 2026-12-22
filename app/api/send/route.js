import { route, relay, Bad } from '@/lib/chain';
import { sameOrigin } from '@/lib/session';
export const maxDuration = 60;
export const POST = route(async req => { if (!sameOrigin(req)) throw new Bad('Wrong site'); return { signature: await relay(String((await req.json()).tx)) }; });
