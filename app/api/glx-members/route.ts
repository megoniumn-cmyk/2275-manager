import type { NextRequest } from 'next/server';
import { allowed, db, json, sameOrigin, session, rpc, token } from '@/lib/glx-auth-server';
import { MEMBER_CSV_HEADERS, makeMemberCsvPlan, type Member } from '@/lib/glx-member-csv';

export const dynamic = 'force-dynamic';
const MEMBER_COLUMNS = [...MEMBER_CSV_HEADERS, 'is_hidden'].join(',');
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const denied = () => json({ status: 'error', message: 'アクセス権限がありません。' }, 403);
const conflict = () => json({ status: 'error', message: '操作中にデータが変更された可能性があります。最新データで再確認してください。' }, 409);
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
    // Only MASTER + /members access, checked above. This action writes the option list only.
    if (object(body) && body.action === 'add-transfer-option') {
      const label = typeof body.label === 'string' ? body.label.trim() : '';
      if (Object.keys(body).length !== 2 || !label || label.length > 100 ||
          /[\u0000-\u001f\u007f]/.test(label) || ['-', '未設定', '未設定/空欄', 'nan'].includes(label)) {
        return json({status:'error',message:'移民時期の名称を1〜100文字で入力してください。空欄用の名称は使用できません。'},400);
      }
      const { data, error } = await db().from('transfer_options').insert({label}).select('label').single();
      if (error?.code === '23505') return json({status:'error',message:'この移民時期は既に登録されています。'},409);
      if (error || !data || data.label !== label) return failure();
      return json({status:'ok',label});
    }
    if (object(body) && body.action === 'discord-transfer') {
      const { source_game_id, target_game_id, discord_id, source_updated_at, target_updated_at,
        target_discord_id, source_status, expected_children } = body;
      const game = (v: unknown): v is string => typeof v === 'string' && /^\d{1,20}$/.test(v);
      const stamp = (v: unknown) => v === null || typeof v === 'string' && v.length <= 128;
      if (!game(source_game_id) || !game(target_game_id) || source_game_id === target_game_id ||
          typeof discord_id !== 'string' || !/^\d{17,20}$/.test(discord_id) ||
          !stamp(source_updated_at) || !stamp(target_updated_at) ||
          typeof target_discord_id !== 'string' || !target_discord_id.startsWith('no_discord_gameid_') || target_discord_id.length > 128 ||
          (source_status !== 'active' && source_status !== 'left') ||
          !Array.isArray(expected_children) || expected_children.length > 1000 || !expected_children.every(game) ||
          new Set(expected_children).size !== expected_children.length) {
        return json({status:'error',message:'連携先変更の確認情報が不正です。'},400);
      }
      const result = await rpc('glx_move_discord_representative_v1', {
        p_token: token(req), p_source_game_id: source_game_id, p_target_game_id: target_game_id,
        p_discord_id: discord_id, p_source_updated_at: source_updated_at, p_target_updated_at: target_updated_at,
        p_target_discord_id: target_discord_id, p_source_status: source_status,
        p_expected_children: [...expected_children].sort(),
      });
      if (result.status === 'ok' && result.operation === 'discord-transferred') return json(result);
      if (result.status === 'forbidden') return denied();
      if (result.status === 'conflict') return conflict();
      const messages: Record<string,string> = {
        protected:'管理権限・リーダー・アクセス制限などの保護対象が含まれています。個別確認が必要です。',
        invalid_relationship:'代表・サブの関係、未連携の状態、在籍状況を確認してください。',
        request_conflict:'別のDiscord認証申請またはIDと競合しています。運営確認が必要です。',
        invalid:'連携先変更の入力内容が不正です。',
      };
      return json({status:'error',message:messages[String(result.status)] || '連携先を変更できませんでした。'},400);
    }
    if (object(body) && body.action === 'lifecycle') {
      const { game_id, discord_id, updated_at, expected_status, operation } = body;
      if (typeof game_id !== 'string' || !/^\d{1,20}$/.test(game_id) ||
          !(discord_id === null || typeof discord_id === 'string' && discord_id.length <= 128) ||
          !(updated_at === null || typeof updated_at === 'string' && updated_at.length <= 128) ||
          (typeof expected_status !== 'string' || !['active','left'].includes(expected_status)) ||
          (typeof operation !== 'string' || !['leave','restore','delete','discord-checked'].includes(operation))) {
        return json({status:'error',message:'操作対象または確認情報が不正です。'},400);
      }
      const result = await rpc('glx_member_lifecycle_v1', {
        p_token: token(req), p_game_id: game_id, p_discord_id: discord_id,
        p_updated_at: updated_at, p_expected_status: expected_status, p_action: operation,
      });
      if (result.status === 'ok' && result.operation === operation) return json(result);
      if (result.status === 'forbidden') return denied();
      if (result.status === 'conflict') return conflict();
      const messages: Record<string,string> = {
        protected: '自分自身またはWeb管理権限を持つアカウントは操作できません。権限の確認が必要です。',
        must_leave: '完全削除する前に除名してください。',
        must_check: 'Discordでの対応を確認してから削除してください。',
        has_subaccounts: 'メインアカウントとして参照されているため削除できません。先にサブアカウントの設定を確認してください。',
        invalid: '操作内容が不正です。',
      };
      return json({status:'error',message:messages[String(result.status)] || '操作できませんでした。'},400);
    }
    if (!object(body) || !['csv-write','identity-edit'].includes(String(body.action)) || !object(body.row) || !object(body.row.values) || !object(body.preview)) return json({status:'error',message:'入力形式が不正です。'},400);
    const identityEdit = body.action === 'identity-edit';
    if (identityEdit && (typeof body.new_game_id !== 'string' || !/^\d{1,20}$/.test(body.new_game_id)
      || typeof body.new_discord_id !== 'string' || body.new_discord_id.length > 128)) {
      return json({status:'error',message:'新しいゲームIDまたはDiscord IDが不正です。'},400);
    }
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
    if (identityEdit) {
      if (!current || !object(expected)) return conflict();
      const newGame = String(body.new_game_id);
      const newDiscord = String(body.new_discord_id).trim();
      if (newDiscord !== String(current.discord_id ?? '') && newDiscord !== '' && !/^\d{17,20}$/.test(newDiscord)) {
        return json({status:'error',message:'Discord IDは17〜20桁の数字、未連携に戻す場合は空欄にしてください。'},400);
      }
      const result = await rpc('glx_member_identity_v1', {
        p_token: token(req), p_game_id: gameId, p_discord_id: current.discord_id ?? null,
        p_updated_at: current.updated_at ?? null, p_new_game_id: newGame,
        p_new_discord_id: newDiscord, p_updates: plan.payload,
      });
      if (result.status === 'ok' && result.operation === 'updated') return json(result);
      if (result.status === 'forbidden') return denied();
      if (result.status === 'conflict') return conflict();
      const messages: Record<string,string> = {
        protected:'自分自身、Web管理権限を持つアカウント、または保護対象のIDは変更できません。リーダーのDiscord ID変更にも個別確認が必要です。',
        duplicate:'このIDは既に登録されています。重複登録はできません。',
        history_conflict:'変更先のIDに既存の履歴があるため変更できません。データの統合が必要か確認してください。',
        request_conflict:'Discord認証申請と競合しています。認証申請の確認が必要です。',
        invalid_discord:'Discord IDは17〜20桁の数字、未連携に戻す場合は空欄にしてください。',
        invalid_main:'自身をメインアカウントには指定できません。',
        invalid:'IDまたは編集内容が不正です。',
      };
      return json({status:'error',message:messages[String(result.status)] || 'IDを変更できませんでした。'},400);
    }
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
