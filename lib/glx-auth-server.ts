import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

export const ORIGIN = 'https://wos2480-manager.vercel.app';
export const SESSION_COOKIE = '__Host-glx-session';
export const OAUTH_COOKIE = '__Host-glx-oauth';
export const TOKEN = /^[a-f0-9]{64}$/;
export const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/' };
export function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key || !key.startsWith('sb_secret_')) throw new Error('server configuration');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) } });
}
export async function rpc(name: string, params: Record<string, unknown>) {
  const { data, error } = await db().rpc(name, params);
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) throw new Error('database operation');
  return data;
}
export function token(req: NextRequest) {
  const value = req.cookies.get(SESSION_COOKIE)?.value || '';
  return TOKEN.test(value) ? value : '';
}
export async function session(req: NextRequest) {
  const t = token(req);
  if (!t) return null;
  const result = await rpc('glx_web_session_v1', { p_token: t });
  return result.status === 'ok' ? result.profile : null;
}
export function allowed(profile: any, page: string) {
  return Array.isArray(profile?.allowed_paths) && profile.allowed_paths.some((p: unknown) =>
    typeof p === 'string' && (p === '*' || p === page || (p !== '/' && page.startsWith(p + '/'))));
}
export function noCache(res: NextResponse) {
  res.headers.set('Cache-Control', 'no-store, private, max-age=0');
  res.headers.set('Referrer-Policy', 'no-referrer');
  return res;
}
export function json(data: unknown, status = 200) {
  return noCache(NextResponse.json(data, { status }));
}
export function redirect(path: string) {
  return noCache(NextResponse.redirect(new URL(path, ORIGIN), 303));
}
export function clear(res: NextResponse, name: string) {
  res.cookies.set(name, '', { ...cookieOptions, maxAge: 0 });
  return res;
}
export function storeOAuth(res: NextResponse, value: string) {
  res.cookies.set(OAUTH_COOKIE, value, { ...cookieOptions, maxAge: 600 });
  return res;
}
export function installSession(res: NextResponse, result: any) {
  const expiry = new Date(result.expires_at);
  if (result.status !== 'ok' || !TOKEN.test(result.token || '') || !Number.isFinite(expiry.getTime()) || expiry.getTime() <= Date.now()) throw new Error('invalid session');
  res.cookies.set(SESSION_COOKIE, result.token, { ...cookieOptions, expires: expiry });
  return res;
}
export function sameOrigin(req: NextRequest) {
  return req.headers.get('origin') === ORIGIN;
}
