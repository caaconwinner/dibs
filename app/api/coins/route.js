import { route, coins } from '@/lib/chain';
export const dynamic = 'force-dynamic';
export const GET = route(async () => coins());
