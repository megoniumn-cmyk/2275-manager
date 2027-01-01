import type { NextRequest } from 'next/server';
import { allowed, db, json, sameOrigin, session } from '@/lib/glx-auth-server';
import { MEMBER_CSV_HEADERS, makeMemberCsvPlan, type Member } from '@/lib/glx-member-csv';

export const dynamic = 'force-dynamic';
const MEMBER_COLUMNS = [...MEMBER_CSV_HEADERS, 'is_hidden'].join(',');
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const denied = () => json({ status: 'error', message: 'アクセス権限がありません。' }, 403);
const conflict = () => json({ status: 'error', message: '確認後にデータが変更された可能性があります。最新データで再確認してください。' }, 409);
const failure = () => json({ status: 'error', message: 'データベース操作に失敗しました。再読み込みして確認してください。' }, 500);
async function authorized(req: NextRequest) {
  const p = await session(req);
  return p && Array.isArray(p.roles) && p.roles.includes('master') && allowed(p, '/members');
}
// Page rather than silently truncating rows at the Data API maximum.
async function readAll(client: ReturnType<typeof db>, table: string, columns: string, order1: string, order2?: string) {
  const rows: any[] = [];
  for (let offset = 0; offset < 10000; offset += 500) {
    let q = client.from(table).select(columns).order(order1, { ascending: true });
    if (order2) q = q.order(order2, { ascending: true });
    const { data, error } = await q.range(offset, offset + 499);
    if (error || !data) throw new Error('list');
    rows.push(...data);
    if (data.length < 500) return rows;
  }
  throw new Error('list limit');
}
async function options(client: ReturnType<typeof db>) {
  const [a, t] = await Promise.all([
    readAll(client, 'alliance_list', 'alliance,display_order', 'display_order','alliance'),
    readAll(client, 'transfer_options', 'label,created_at', 'created_at','label'),
  ]);
  return {
    alliances: a.map(x => x.alliance).filter(x => typeof x === 'string' && x.trim()),
    transfers: t.map(x => x.label).filter(x => typeof x === 'string' && x.trim()),
  };
}
export async function GET(req: NextRequest) {
  try {
    if (!await authorized(req)) return denied();
    const client = db();
    const [members, profiles, opts] = await Promise.all([
      readAll(client,'members', MEMBER_COLUMNS, 'rank_role','discord_id'),
      readAll(client,'profiles','game_id,banned','game_id'),
      options(client),
    ]);
    return json({ status: 'ok', members, profiles, ...opts });
  } catch { return failure(); }
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return denied();
  try {
    if (!await authorized(req)) return denied();
    if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return json({status:'error',message:'入力形式が不正です。'},400);
    const raw = await req.text();
    if (raw.length > 65536) return json({status:'error',message:'1行のデータが大きすぎます。'},400);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return json({status:'error',message:'入力形式が不正です。'},400); }
    if (!object(body) || body.action !== 'csv-write' || !object(body.row) || !object(body.row.values) || !object(body.preview)) return json({status:'error',message:'入力形式が不正です。'},400);
    const values = body.row.values;
    if (!Object.keys(values).every(k => MEMBER_CSV_HEADERS.includes(k) && typeof values[k] === 'string' && (values[k] as string).length <= 20000)
      || typeof values.game_id !== 'string' || !/^\d{1,20}$/.test(values.game_id)) return json({status:'error',message:'CSVの列またはゲームIDが不正です。'},400);
    const line = body.row.line;
    if (typeof line !== 'number' || !Number.isSafeInteger(line) || line < 1) return json({status:'error',message:'行番号が不正です。'},400);
    const expected = body.expected;
    if (expected !== null && (!object(expected) || !(expected.discord_id === null || typeof expected.discord_id === 'string') || !(expected.updated_at === null || typeof expected.updated_at === 'string'))) return json({status:'error',message:'確認情報が不正です。'},400);
    const client = db();
    const gameId = values.game_id;
    const { data, error } = await client.from('members').select(MEMBER_COLUMNS).eq('game_id', gameId).limit(2);
    if (error || !data) return failure();
    if (data.length > 1) return conflict();
    const current = (data[0] ?? null) as unknown as Member | null;
    if (current ? (!object(expected) || (current.discord_id ?? null) !== expected.discord_id || (current.updated_at ?? null) !== expected.updated_at) : expected !== null) return conflict();
    const opts = await options(client);
    let plan;
    try { plan = makeMemberCsvPlan({line, values: values as Record<string,string>}, current, opts.alliances, opts.transfers); }
    catch { return json({status:'error',message:'CSVの入力値または選択肢を再確認してください。'},400); }
    // A preview from the client is only a comparison, never a mutation payload.
    const keys = Object.keys(plan.payload);
    const preview = body.preview;
    if (keys.length !== Object.keys(preview).length || keys.some(k => plan.payload[k] !== preview[k])) return conflict();
    if (!keys.length) return conflict();
    if (current) {
      let q = client.from('members').update({...plan.payload, updated_at: new Date().toISOString()}).eq('game_id',gameId);
      q = current.discord_id == null ? q.is('discord_id',null) : q.eq('discord_id',current.discord_id);
      q = current.updated_at == null ? q.is('updated_at',null) : q.eq('updated_at',current.updated_at);
      const result = await q.select('game_id').single();
      if (result.error || !result.data) return conflict();
      return json({status:'ok',operation:'updated'});
    }
    const duplicate = await client.from('members').select('game_id').eq('discord_id',plan.payload.discord_id).limit(1);
    if (duplicate.error || !duplicate.data) return failure();
    if (duplicate.data.length) return conflict();
    const inserted = await client.from('members').insert({...plan.payload,updated_at:new Date().toISOString()}).select('game_id').single();
    if (inserted.error || !inserted.data) return failure();
    return json({status:'ok',operation:'inserted'});
  } catch { return failure(); }
}
