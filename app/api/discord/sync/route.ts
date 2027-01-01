import type { NextRequest } from 'next/server';
import { allowed, db, json, rpc, sameOrigin, session, token } from '@/lib/glx-auth-server';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;
const GUILD = '1563460247106887700';
const snowflake = /^[0-9]{17,20}$/;
const gameId = /^[0-9]{1,20}$/;
type Candidate = {game_id:string; discord_id:string; updated_at:string|null};
type Observation = Candidate & {present:boolean};

// Fetch the complete roster from the fixed 2480 guild. No DB writes
// occur on partial pages, invalid data, permission errors or rate limits.
async function roster(botToken: string) {
  const humans = new Set<string>();
  const seen = new Set<string>();
  let after = '0';
  for (let page = 0; page < 20; page++) {
    const url = new URL('https://discord.com/api/v10/guilds/' + GUILD + '/members');
    url.searchParams.set('limit','1000');
    url.searchParams.set('after',after);
    const response = await fetch(url, {headers:{Authorization:'Bot '+botToken},cache:'no-store',
      redirect:'error',signal:AbortSignal.timeout(7000)});
    if (!response.ok) throw new Error('discord roster');
    const rows: unknown = await response.json();
    if (!Array.isArray(rows) || rows.length > 1000) throw new Error('discord roster');
    let largest = after;
    for (const row of rows) {
      const u = row?.user;
      if (!u || typeof u.id !== 'string' || !snowflake.test(u.id) ||
          (u.bot !== undefined && typeof u.bot !== 'boolean') ||
          BigInt(u.id) <= BigInt(after) || seen.has(u.id)) throw new Error('discord roster');
      seen.add(u.id);
      if (!u.bot) humans.add(u.id);
      if (BigInt(u.id) > BigInt(largest)) largest = u.id;
    }
    if (rows.length < 1000) {
      // This is an existing populated guild. Fail closed on an empty snapshot.
      if (!humans.size) throw new Error('empty roster');
      return humans;
    }
    after = largest;
  }
  throw new Error('roster page limit');
}
async function candidates(): Promise<Candidate[]> {
  const result: Candidate[] = [];
  const client = db();
  for (let offset=0; offset<10000; offset+=500) {
    const { data,error } = await client.from('members').select('game_id,discord_id,updated_at')
      .order('game_id').order('discord_id').range(offset,offset+499);
    if (error || !data) throw new Error('member list');
    for (const row of data) {
      if (typeof row.game_id !== 'string' || !gameId.test(row.game_id) ||
          typeof row.discord_id !== 'string' || !snowflake.test(row.discord_id)) continue;
      if (row.updated_at !== null && typeof row.updated_at !== 'string') throw new Error('member stamp');
      result.push(row as Candidate);
    }
    if (data.length < 500) return result;
  }
  throw new Error('member page limit');
}
const denied = () => json({status:'error',message:'アクセス権限がありません。'},403);
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return denied();
  try {
    const p = await session(req);
    if (!p || !Array.isArray(p.roles) || !p.roles.includes('master') || !allowed(p,'/members')) return denied();
    const botToken = process.env.DISCORD_TOKEN?.trim();
    if (!botToken) return json({status:'error',message:'VercelのDISCORD_TOKENが未設定です。'},503);
    const records = await candidates();
    let humans: Set<string>;
    try { humans = await roster(botToken); }
    catch { return json({status:'error',message:'2480 Discordの全在籍情報を取得できませんでした。DBは変更していません。Botの設定・権限を確認してください。'},502); }
    const observations: Observation[] = records.map(row=>({...row,present:humans.has(row.discord_id)}));
    if (observations.length && !observations.some(x=>x.present)) {
      return json({status:'error',message:'登録済みDiscord IDと在籍者が1件も一致しません。安全のため同期を中止しました。'},409);
    }
    const result = await rpc('glx_sync_discord_presence_v1',{p_token:token(req),p_observations:observations});
    if (result.status === 'forbidden') return denied();
    if (result.status === 'conflict') return json({status:'error',message:'同期中にメンバー情報が変更されました。再度実行してください。'},409);
    if (result.status !== 'ok') throw new Error('presence sync');
    return json(result);
  } catch {
    return json({status:'error',message:'Discord在籍状況を同期できませんでした。再読み込みして確認してください。'},500);
  }
}
