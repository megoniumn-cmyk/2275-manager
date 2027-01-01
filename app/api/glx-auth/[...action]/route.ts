import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { NextRequest } from 'next/server';
import { ORIGIN, OAUTH_COOKIE, SESSION_COOKIE, UUID, db, rpc, token, session, allowed, json, redirect, clear, storeOAuth, installSession, sameOrigin } from '@/lib/glx-auth-server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ action: string[] }> };
const CALLBACK = ORIGIN + '/api/glx-auth/discord/callback';
function config() {
  const id = process.env.DISCORD_CLIENT_ID, secret = process.env.DISCORD_CLIENT_SECRET;
  if (!id || !/^\d{17,20}$/.test(id) || !secret) throw new Error('oauth configuration');
  return { id, secret };
}
function oauthFailure() { return clear(redirect('/?auth_error=discord'), OAUTH_COOKIE); }
function safeEqual(a: string, b: string) {
  return a.length === b.length && a.length > 0 && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
async function revokeOld(req: NextRequest) {
  const old = token(req);
  if (old) await rpc('glx_web_logout_v1', { p_token: old });
}
export async function GET(req: NextRequest, ctx: Context) {
  const action = (await ctx.params).action.join('/');
  try {
    if (action === 'discord/start') {
      const { id } = config();
      const state = randomBytes(32).toString('hex');
      const verifier = randomBytes(32).toString('base64url');
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      const url = new URL('https://discord.com/oauth2/authorize');
      url.search = new URLSearchParams({ client_id: id, redirect_uri: CALLBACK, response_type: 'code', scope: 'identify', state, code_challenge: challenge, code_challenge_method: 'S256' }).toString();
      const res = redirect('/');
      res.headers.set('Location', url.toString());
      return storeOAuth(res, state + '.' + verifier);
    }
    if (action === 'discord/callback') {
      const saved = req.cookies.get(OAUTH_COOKIE)?.value || '';
      const [state, verifier] = saved.split('.');
      const q = req.nextUrl.searchParams;
      const returned = q.get('state') || '';
      const code = q.get('code') || '';
      if (!/^[a-f0-9]{64}$/.test(state || '') || !/^[A-Za-z0-9_-]{43}$/.test(verifier || '') || !/^[a-f0-9]{64}$/.test(returned) || !safeEqual(state, returned) || !code || q.has('error') || (q.has('iss') && q.get('iss') !== 'https://discord.com')) return oauthFailure();
      const { id, secret } = config();
      const response = await fetch('https://discord.com/api/v10/oauth2/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'authorization_code', code, redirect_uri: CALLBACK, code_verifier: verifier }), cache: 'no-store', signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) return oauthFailure();
      const grant = await response.json();
      if (typeof grant.access_token !== 'string' || typeof grant.scope !== 'string' || !grant.scope.split(' ').includes('identify')) return oauthFailure();
      const user = await fetch('https://discord.com/api/v10/users/@me', { headers: { Authorization: 'Bearer ' + grant.access_token }, cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (!user.ok) return oauthFailure();
      const identity = await user.json();
      if (typeof identity.id !== 'string' || !/^\d{17,20}$/.test(identity.id) || identity.bot) return oauthFailure();
      const result = await rpc('glx_discord_login_v1', { p_discord_id: identity.id });
      if (result.status !== 'ok') return oauthFailure();
      await revokeOld(req);
      return clear(installSession(redirect('/'), result), OAUTH_COOKIE);
    }
    if (action === 'session') {
      const profile = await session(req);
      return profile ? json({ status: 'ok', profile }) : clear(json({ status: 'invalid' }, 401), SESSION_COOKIE);
    }
    if (action === 'pages') {
      const profile = await session(req);
      if (!profile) return json({ status: 'invalid' }, 401);
      const { data, error } = await db().from('page_list').select('path,page_name,note,display_order,open,manage').eq('open', true).order('display_order', { ascending: true });
      if (error) throw new Error('page list');
      return json({ status: 'ok', pages: (data || []).filter(p => allowed(profile, p.path)) });
    }
    if (action === 'staff/list') {
      const t = token(req);
      if (!t) return json({ status: 'forbidden' }, 401);
      const result = await rpc('glx_staff_login_list_v1', { p_token: t });
      if (result.status !== 'ok') return json({ status: 'forbidden' }, 403);
      const { data, error } = await db().from('alliance_list').select('id,alliance,display_order').order('display_order', { ascending: true });
      if (error) throw new Error('alliance list');
      return json({ status: 'ok', profiles: result.profiles, alliances: data || [] });
    }
    return json({ status: 'not_found' }, 404);
  } catch {
    if (action.startsWith('discord/')) return oauthFailure();
    return json({ status: 'error' }, 503);
  }
}
export async function POST(req: NextRequest, ctx: Context) {
  const action = (await ctx.params).action.join('/');
  if (!sameOrigin(req)) return json({ status: 'forbidden' }, 403);
  if (action !== 'logout' && !req.headers.get('content-type')?.startsWith('application/json')) return json({ status: 'invalid' }, 415);
  try {
    if (action === 'logout') {
      await revokeOld(req);
      return clear(clear(json({ status: 'ok' }), SESSION_COOKIE), OAUTH_COOKIE);
    }
    if (action !== 'login' && action !== 'staff/password') return json({ status: 'not_found' }, 404);
    const raw = await req.text();
    if (raw.length > 4096) return json({ status: 'invalid' }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return json({ status: 'invalid' }, 400); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ status: 'invalid' }, 400);
    if (action === 'login') {
      if (typeof body.game_id !== 'string' || !/^\d{1,20}$/.test(body.game_id.trim()) || typeof body.password !== 'string' || Buffer.byteLength(body.password) < 1 || Buffer.byteLength(body.password) > 72) return json({ status: 'invalid' }, 400);
      // Vercel overwrites x-forwarded-for. No client-provided identifier.
      const ip = (req.headers.get('x-forwarded-for') || '').trim();
      const key = createHash('sha256').update(isIP(ip) ? ip : 'unknown-client').digest('hex');
      const result = await rpc('glx_password_login_v1', { p_game_id: body.game_id.trim(), p_password: body.password, p_client_key: key });
      if (result.status === 'rate_limited') return json({ status: 'rate_limited' }, 429);
      if (result.status !== 'ok') return json({ status: 'invalid' }, 401);
      await revokeOld(req);
      return installSession(json({ status: 'ok' }), result);
    }
    const t = token(req);
    if (!t) return json({ status: 'forbidden' }, 401);
    if (typeof body.profile_id !== 'string' || !UUID.test(body.profile_id) || !['status','get','reissue','mark_delivered'].includes(body.action)) return json({ status: 'invalid' }, 400);
    const mutation = ['reissue','mark_delivered'].includes(body.action);
    if (mutation && (typeof body.generation !== 'string' || !UUID.test(body.generation))) return json({ status: 'invalid' }, 400);
    const result = await rpc('glx_staff_password_v1', { p_token: t, p_profile_id: body.profile_id, p_action: body.action, p_generation: mutation ? body.generation : null });
    return json({
      status: result.status, generation: result.generation, expires_at: result.expires_at,
      ...(body.action === 'get' || body.action === 'reissue' ? { password: result.password } : {}),
    }, result.status === 'forbidden' ? 403 : 200);
  } catch {
    return json({ status: 'error' }, 503);
  }
}
