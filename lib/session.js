// Login state lives in signed, http-only cookies. The X user ID and handle are never stored anywhere:
// they are turned into a keyed code straight after login.
import { createHmac, timingSafeEqual, randomBytes } from 'crypto';
const need = k => { const v = process.env[k]; if (!v) throw new Error(k + ' is not set'); return v; };
const mac = s => createHmac('sha256', need('SESSION_SECRET')).update(s).digest('base64url');
export const seal = (o, seconds) => { const b = Buffer.from(JSON.stringify({ ...o, exp: Date.now() + seconds * 1000 })).toString('base64url'); return b + '.' + mac(b); };
export function open(v) {
  if (!v) return null;
  const [b, m] = v.split('.'); if (!b || !m) return null;
  const a = Buffer.from(m), e = Buffer.from(mac(b));
  if (a.length !== e.length || !timingSafeEqual(a, e)) return null;
  try { const o = JSON.parse(Buffer.from(b, 'base64url')); return o.exp > Date.now() ? o : null; } catch { return null; }
}
// Changing X_CODE_SECRET later would let every X account link a second wallet. Never change it.
export const xCode = id => createHmac('sha256', need('X_CODE_SECRET')).update('x:' + id).digest('hex');
export const rand = () => randomBytes(32).toString('base64url');
export const session = req => { const s = open(req.cookies.get('sid')?.value); return s?.kind === 'x' ? s : null; };
export const cookie = (value, maxAge) => ({ value, maxAge, httpOnly: true, secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIES, sameSite: 'lax', path: '/' });
// Blocks other websites from calling write endpoints with a visitor's cookies.
export const sameOrigin = req => { const o = req.headers.get('origin'); return !o || new URL(o).host === req.headers.get('host'); };
