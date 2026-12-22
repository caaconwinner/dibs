import { NextResponse } from 'next/server';
import { open, seal, cookie, xCode } from '@/lib/session';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const origin = process.env.SITE_URL || req.nextUrl.origin, q = req.nextUrl.searchParams, o = open(req.cookies.get('xo')?.value);
  const end = (path, err) => { const u = new URL(path, origin); if (err) u.searchParams.set('login', err); const r = NextResponse.redirect(u); r.cookies.delete('xo'); return r; };
  if (o?.kind !== 'oauth' || !q.get('code') || q.get('state') !== o.state) return end('/', 'cancelled');
  try {
    const t = await (await fetch('https://api.x.com/2/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(encodeURIComponent(process.env.X_CLIENT_ID) + ':' + encodeURIComponent(process.env.X_CLIENT_SECRET)).toString('base64') },
      body: new URLSearchParams({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: origin + '/api/x/callback', code_verifier: o.verifier }) })).json();
    const me = (await (await fetch('https://api.x.com/2/users/me?user.fields=created_at', { headers: { Authorization: 'Bearer ' + t.access_token } })).json()).data;
    if (!me?.id || !me.created_at) throw new Error('X did not return the account');
    if (Date.now() - Date.parse(me.created_at) < 30 * 86400e3) return end(o.back, 'young');
    const r = end(o.back); r.cookies.set({ name: 'sid', ...cookie(seal({ kind: 'x', x: xCode(me.id) }, 7 * 86400), 7 * 86400) }); return r;
  } catch (e) { console.error('x login', e.message); return end(o.back, 'failed'); }
}
