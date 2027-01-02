import type { NextRequest } from 'next/server';
import { json, rpc, sameOrigin, token } from '@/lib/glx-auth-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const forbidden = () => json({ status: 'forbidden' }, 403);
const invalid = () => json({ status: 'invalid' }, 400);
const failure = () => json({ status: 'error' }, 503);
const object = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x);

async function run(req: NextRequest, action: string, data: Record<string, unknown>) {
  const t = token(req);
  if (!t) return forbidden();
  const result = await rpc('glx_manage_permissions_v1', { p_token: t, p_action: action, p_data: data });
  return json(result, result.status === 'ok' ? 200 : result.status === 'forbidden' ? 403 :
    result.status === 'conflict' ? 409 : 400);
}

export async function GET(req: NextRequest) {
  try {
    const action = req.nextUrl.searchParams.get('action');
    if (action !== 'profiles' && action !== 'matrix') return invalid();
    return await run(req, action, {});
  } catch { return failure(); }
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return forbidden();
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return invalid();
  try {
    const raw = await req.text();
    if (raw.length > 8192) return invalid();
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return invalid(); }
    if (!object(body) || !object(body.data) || (body.action !== 'update_roles' && body.action !== 'update_page')) return invalid();
    return await run(req, body.action, body.data);
  } catch { return failure(); }
}
