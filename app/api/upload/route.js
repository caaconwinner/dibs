import { put } from '@vercel/blob';
import { route, Bad } from '@/lib/chain';
import { session, sameOrigin } from '@/lib/session';
const kinds = [['png', [0x89, 0x50, 0x4e, 0x47]], ['jpg', [0xff, 0xd8, 0xff]], ['gif', [0x47, 0x49, 0x46]], ['webp', [0x52, 0x49, 0x46, 0x46]]];
export const POST = route(async req => {
  if (!sameOrigin(req) || !session(req)) throw new Bad('Log in with X first');
  const f = await req.formData(), img = f.get('image'), name = String(f.get('name')).slice(0, 32), symbol = String(f.get('symbol')).slice(0, 10), description = String(f.get('description') ?? '').slice(0, 300);
  let image;
  if (img?.size) { if (img.size > 2e6) throw new Bad('The picture must be under 2 MB'); const b = Buffer.from(await img.arrayBuffer()), k = kinds.find(([, s]) => s.every((v, i) => b[i] === v)); if (!k) throw new Bad('Use a PNG, JPG, GIF or WebP picture');
    image = (await put('coins/image.' + k[0], b, { access: 'public', addRandomSuffix: true, contentType: 'image/' + (k[0] === 'jpg' ? 'jpeg' : k[0]) })).url; }
  return { uri: (await put('coins/meta.json', JSON.stringify({ name, symbol, description, image }), { access: 'public', addRandomSuffix: true, contentType: 'application/json' })).url };
});
