import { route, crank, coins, Bad } from '@/lib/chain';
import { phase } from '@/lib/curve';
export const maxDuration = 300;
export const POST = route(async req => crank(String((await req.json()).coin)));
// Backup for coins nobody is looking at. Vercel calls this on a schedule.
export const GET = route(async req => { if (process.env.CRON_SECRET && req.headers.get('authorization') !== 'Bearer ' + process.env.CRON_SECRET) throw new Bad('Not allowed'); const out = {}; for (const c of await coins()) { const p = phase(c); if (p !== 'open') out[c.id] = await crank(c.id).catch(e => ({ error: e.message })); } return out; });
