import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { seal, rand, cookie } from '@/lib/session';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const state = rand(), verifier = rand(), origin = process.env.SITE_URL || req.nextUrl.origin, back = req.nextUrl.searchParams.get('back') || '/';
  const u = new URL('https://x.com/i/oauth2/authorize');
  Object.entries({ response_type: 'code', client_id: process.env.X_CLIENT_ID, redirect_uri: origin + '/api/x/callback', scope: 'users.read tweet.read', state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = NextResponse.redirect(u); r.cookies.set({ name: 'xo', ...cookie(seal({ kind: 'oauth', state, verifier, back: /^\/(?![\/\\])/.test(back) ? back : '/' }, 600), 600) }); return r;
}
