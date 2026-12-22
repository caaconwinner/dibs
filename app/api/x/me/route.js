import { session } from '@/lib/session';
export const dynamic = 'force-dynamic';
export const GET = async req => { try { return Response.json({ x: !!session(req) }); } catch { return Response.json({ x: false }); } };
export const DELETE = async () => { const r = Response.json({ x: false }); r.headers.append('Set-Cookie', 'sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax'); return r; };
