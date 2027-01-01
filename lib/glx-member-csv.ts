export interface Member {
  discord_id: string;
  name: string;
  game_id?: string;
  main_game_id?: string;
  alliance?: string | null;
  rank_role?: string | null;
  fc_level?: string | null;
  shield_soldier?: string | null;
  spear_soldier?: string | null;
  bow_soldier?: string | null;
  T12skill_i?: number | null;
  T12skill_l?: number | null;
  T12skill_m?: number | null;
  leader?: boolean;
  power_before_migration?: string;
  current_power?: string;
  transfer?: string;
  state?: string;
  status?: string;
  is_hidden?: boolean;
  is_in_2275?: boolean;
  info_sharing?: boolean;
  discord_checked?: boolean;
  note?: string;
  updated_at?: string;
  planet?: number;
  hero_hendrik?: number;
  hero_gatto?: number;
  hero_gordon?: number;
  hero_muming?: number;
  hero_renee?: number;
  hero_norah?: number;
  hero_mia?: number;
  hero_phily?: number;
  hero_zinman?: number;
  gareth_2?: number;
  gareth_3?: number;
  gareth_4?: number;
  gen_discord?: boolean;
  bear?: string;
  [key: string]: any;
}

export type SortKey =
  | 'work_checked_str'
  | 'name'
  | 'alliance'
  | 'game_id'
  | 'main_game_id_name'
  | 'rank_role'
  | 'fc_level'
  | 'shield_soldier'
  | 'spear_soldier'
  | 'bow_soldier'
  | 'leader'
  | 'current_power'
  | 'power_before_migration'
  | 'transfer'
  | 'state'
  | 'status'
  | 'banned_str'
  | 'access_str'
  | 'is_in_2275_str'
  | 'note'
  | 'updated_at';

export const EXCLUDE_DISCORD_IDS = [
  '916300992612540467',
  '1445732867895201923',
  '917633605684056085',
  '1263059654917750784',
  '1154813675803263076',
];

export const parseBoolean = (val: any): boolean => {
  if (val === true || val === 1 || val === '1') return true;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true' || lower === 't' || lower === 'yes' || lower === 'y' || lower === '○' || lower === '〇') {
      return true;
    }
  }
  return false;
};

export const formatSoldierDisplay = (soldier?: string | null, skill?: number | null): string => {
  if (!soldier || soldier === '' || soldier === '未設定/空欄') return '-';
  if (soldier === 'FC10T12' && skill !== null && skill !== undefined && String(skill) !== '') {
    return `${soldier}(${skill})`;
  }
  return String(soldier);
};

// CSV: 現在のメンバー登録・編集画面に対応。認証・アクセス制御は参照専用。
export const MEMBER_CSV_HEADERS = [
  'name', 'game_id', 'main_game_id', 'alliance', 'rank_role', 'status',
  'fc_level', 'current_power', 'shield_soldier', 'spear_soldier', 'bow_soldier',
  'T12skill_i', 'T12skill_l', 'T12skill_m', 'transfer', 'power_before_migration',
  'discord_id', 'state', 'leader', 'is_in_2275', 'note', 'discord_checked', 'updated_at',
];
const MEMBER_CSV_READONLY = new Set(['game_id', 'discord_id', 'is_in_2275', 'discord_checked', 'status', 'updated_at']);
export const MEMBER_CSV_EDITABLE = MEMBER_CSV_HEADERS.filter((key) => !MEMBER_CSV_READONLY.has(key));
const CSV_ROLE_OPTIONS = ['R4以上', 'R3', 'R2', 'R1'];
const CSV_FC_OPTIONS = ['FC10', 'FC9', 'FC8', 'FC7', 'FC6 以下'];
const CSV_SOLDIER_OPTIONS = ['FC10T12', 'FC10T11', 'FC9T11', 'FC8T11', 'FC7T11', 'FC6T11', 'FC5T11',
  'FC10T10', 'FC9T10', 'FC8T10', 'FC7T10', 'FC6T10以下'];
const CSV_TROOP_PAIRS = [
  ['shield_soldier', 'T12skill_i'], ['spear_soldier', 'T12skill_l'], ['bow_soldier', 'T12skill_m'],
];
type MemberCsvValues = Record<string, string>;
type MemberCsvPayload = Record<string, string | number | boolean | null>;
type MemberCsvPlan = { line: number; gameId: string; existing: Member | null; payload: MemberCsvPayload; clears: number; clearFields: string[] };

// RFC 4180形式: BOM、カンマ、引用符、複数行備考を扱う。
export function parseMemberCsv(text: string): { line: number; values: MemberCsvValues }[] {
  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [], field = '', inQuotes = false, closed = false;
  let line = 1, start = 1;
  const source = text.replace(/^\uFEFF/, '');
  function finishField() {
    cells.push(field); field = ''; closed = false;
  }
  function finishRow() {
    finishField();
    if (cells.some((cell) => cell.trim() !== '')) records.push({ line: start, cells });
    cells = [];
  }
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') { field += '"'; i++; }
        else { inQuotes = false; closed = true; }
      } else {
        field += ch;
        if (ch === '\n' || (ch === '\r' && source[i + 1] !== '\n')) line++;
      }
    } else if (ch === ',') {
      finishField();
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      finishRow(); line++; start = line;
    } else if (ch === '"') {
      if (field !== '' || closed) throw new Error(line + '行目: 引用符の形式が不正です');
      inQuotes = true;
    } else {
      if (closed) throw new Error(line + '行目: 引用符の後に余分な文字があります');
      field += ch;
    }
  }
  if (inQuotes) throw new Error(start + '行目: 引用符が閉じられていません');
  if (cells.length || field !== '' || closed) finishRow();
  if (records.length < 2) throw new Error('ヘッダーと1件以上のデータが必要です');
  const headers = records[0].cells.map((x) => x.trim());
  if (new Set(headers).size !== headers.length) throw new Error('CSVの列名が重複しています');
  if (!headers.includes('game_id')) throw new Error('game_id 列が必要です');
  const unknown = headers.filter((x) => !MEMBER_CSV_HEADERS.includes(x));
  if (unknown.length) throw new Error('対応していない列: ' + unknown.join(', '));
  const ids = new Set<string>();
  return records.slice(1).map(({ line: rowLine, cells: row }) => {
    if (row.length !== headers.length) throw new Error(rowLine + '行目: 列数が一致しません');
    const values: MemberCsvValues = Object.fromEntries(headers.map((key, n) => [key, row[n]]));
    const gameId = values.game_id.trim();
    if (!/^\d+$/.test(gameId)) throw new Error(rowLine + '行目: ゲームIDは数字で入力してください');
    if (ids.has(gameId)) throw new Error(rowLine + '行目: ゲームIDがCSV内で重複しています (' + gameId + ')');
    ids.add(gameId); values.game_id = gameId;
    return { line: rowLine, values };
  });
}

export function memberCsvCell(value: unknown): string {
  let str = value == null ? '' : String(value);
  // 表計算ソフトで文字列が数式として評価されないようにする。先頭の引用符も往復可能にする。
  if (/^\s*[=+\-@]/.test(str) || /^['\t\r\n]/.test(str)) str = "'" + str;
  return '"' + str.replace(/"/g, '""') + '"';
}

function decodeMemberCsvCell(value: string): string {
  if (value.startsWith("'") && (/^\s*[=+\-@]/.test(value.slice(1)) || /^['\t\r\n]/.test(value.slice(1)))) {
    return value.slice(1);
  }
  return value;
}

export function makeMemberCsvPlan(
  row: { line: number; values: MemberCsvValues },
  existing: Member | null,
  alliances: string[],
  transfers: string[],
): MemberCsvPlan {
  const { line, values } = row;
  const gameId = values.game_id;
  const payload: MemberCsvPayload = {};
  const fail = (message: string): never => { throw new Error(line + '行目 (' + gameId + '): ' + message); };
  const same = (a: unknown, b: unknown) => (a == null || a === '' ? '' : String(a)) === (b == null || b === '' ? '' : String(b));
  const has = (key: string) => Object.prototype.hasOwnProperty.call(values, key);

  if (existing && EXCLUDE_DISCORD_IDS.includes(String(existing.discord_id))) fail('対象外アカウントです');
  const options: Record<string, string[]> = {
    rank_role: CSV_ROLE_OPTIONS, fc_level: CSV_FC_OPTIONS,
    shield_soldier: CSV_SOLDIER_OPTIONS, spear_soldier: CSV_SOLDIER_OPTIONS, bow_soldier: CSV_SOLDIER_OPTIONS,
    alliance: alliances, transfer: transfers,
  };
  for (const key of MEMBER_CSV_EDITABLE) {
    if (!has(key)) continue; // 列自体がなければ、更新しない。
    const decoded = decodeMemberCsvCell(values[key]);
    const raw = key === 'note' ? decoded : decoded.trim();
    const blank = raw.trim() === '' || (key !== 'name' && key !== 'note' && ['-', '未設定', '未設定/空欄', 'nan'].includes(raw));
    let value: string | number | boolean | null = blank ? null : raw;
    if (key === 'name' && blank) fail('ゲームアカウント名は空欄にできません');
    // 出力された既存の空欄マーカーをそのまま取り込んでも変更しない。
    if (existing && blank && raw !== '' && key !== 'leader' && same(existing[key], raw)) continue;
    if (key === 'leader') {
      if (blank || ['false', 'f', '0', 'no', 'n', '×', '✕'].includes(raw.toLowerCase())) value = false;
      else if (['true', 't', '1', 'yes', 'y', '○', '〇'].includes(raw.toLowerCase())) value = true;
      else fail('leader は TRUE または FALSE で入力してください');
      if (existing && parseBoolean(existing.leader) === value) continue;
    }
    if (key.startsWith('T12skill_') && !blank) {
      if (!/^[0-3]$/.test(raw)) fail(key + ' は 0〜3 で入力してください');
      value = Number(raw);
    }
    if (key === 'main_game_id' && !blank && !/^\d+$/.test(raw) && !same(existing?.[key], value)) {
      fail('メインアカウントにはゲームIDを入力してください');
    }
    if (existing && same(existing[key], value)) continue;
    if (options[key] && value !== null && !options[key].includes(String(value))) {
      fail(key + ' の値が現在のWeb選択肢にありません: ' + raw);
    }
    payload[key] = value;
  }
  if (!existing && !payload.name) fail('新規登録には name が必要です');
  for (const [soldierKey, skillKey] of CSV_TROOP_PAIRS) {
    const changedSoldier = Object.prototype.hasOwnProperty.call(payload, soldierKey);
    const changedSkill = Object.prototype.hasOwnProperty.call(payload, skillKey);
    if (existing && !changedSoldier && !changedSkill) continue;
    const soldier = changedSoldier ? payload[soldierKey] : existing?.[soldierKey];
    const skill = changedSkill ? payload[skillKey] : existing?.[skillKey];
    if (soldier === 'FC10T12') {
      if (skill == null || !/^[0-3]$/.test(String(skill))) fail(soldierKey + ' が FC10T12 の場合、' + skillKey + ' は 0〜3 が必要です');
    } else {
      if (changedSkill && skill != null) fail(skillKey + ' は FC10T12 の場合のみ設定できます');
      if (changedSoldier && existing?.[skillKey] != null) payload[skillKey] = null;
    }
  }
  const clearFields = existing ? Object.keys(payload).filter((key) =>
    (payload[key] === null && existing[key] != null && existing[key] !== '') ||
    (key === 'leader' && values.leader?.trim() === '' && parseBoolean(existing.leader) && payload.leader === false)
  ) : [];
  if (!existing) {
    // 新規登録も認証はBot／運営者の個別操作に任せる。
    Object.assign(payload, {
      game_id: gameId, discord_id: 'no_discord_gameid_' + gameId,
      status: 'active', is_in_2275: 'false', discord_checked: false,
      leader: payload.leader ?? false,
    });
  }
  return { line, gameId, existing, payload, clears: clearFields.length, clearFields };
}


/** Build one validated write request from the individual editor. Do not send
 * unchanged fields, identity/access fields, or blank optional insert fields.
 * Use the same escaped-cell convention as the CSV import.
 */
export function makeMemberFormRow(draft: Member, original: Member | null) {
  const gameId = String(draft.game_id ?? '').trim();
  if (!/^\d{1,20}$/.test(gameId)) throw new Error('ゲームIDは1〜20桁の数字で入力してください');
  if (original && gameId !== original.game_id) throw new Error('既存のゲームIDは変更できません');
  const fields = ['game_id'];
  const cells = [memberCsvCell(gameId)];
  for (const field of MEMBER_CSV_EDITABLE) {
    const value = field === 'leader' ? String(parseBoolean(draft[field])) : String(draft[field] ?? '');
    const before = field === 'leader' ? String(parseBoolean(original?.[field])) : String(original?.[field] ?? '');
    if (original ? value === before : value === '' && field !== 'name') continue;
    fields.push(field);
    cells.push(memberCsvCell(value));
  }
  return parseMemberCsv(fields.join(',') + '\n' + cells.join(','))[0];
}
