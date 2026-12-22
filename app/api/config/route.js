import { live, config } from '@/lib/chain';
export const dynamic = 'force-dynamic';
export async function GET() {
  if (!live()) return Response.json({ mode: 'demo' });
  try { const c = await config(); return Response.json({ mode: 'live', target: c.target.toNumber(), admin: c.admin.toBase58(), uploads: !!process.env.BLOB_READ_WRITE_TOKEN }); }
  catch (e) { console.error(e); return Response.json({ mode: 'error', error: 'The program is not set up yet. Run scripts/setup.js, then reload.' }); }
}
