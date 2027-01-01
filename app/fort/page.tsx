'use client';

import { normalizeSearch } from '@/lib/glx-search';

import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

type FortType = 't' | 'y'; // t: 砦, y: 要塞

type FortStartRow = {
  id?: number | string;
  date: string; // YYYY-MM-DD
  '1'?: string | null;
  '2'?: string | null;
  '3'?: string | null;
  '4'?: string | null;
  '5'?: string | null;
  '6'?: string | null;
  '7'?: string | null;
  '8'?: string | null;
};

type AllianceRow = {
  id: number | string;
  alliance: string;
};

type MemberRow = {
  id?: string | number | null;
  game_id?: string | null;
  name: string;
  alliance?: string | null;
};

type CellAssignment = {
  alliance: string;
  name: string;
  memberId: string;
};

type GridState = Record<string, CellAssignment>; // key: `${type}_${no}_${week}`

const WEEKS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

const WEEK_EVENT_OPTIONS = [
  'SvS',
  '国内',
  '国内(霜竜)',
  '国内(兵器リーグ)',
  '兵器',
  '兵器(移民)',
  '兵器(兵器リーグ)',
  '兵器(移民兵器リーグ)',
  '峡谷兵器',
  '峡谷兵器(移民)',
] as const;

// 添付エクセル「砦要塞.xlsx」準拠の報酬データ（1〜8週目）
const TORIDE_REWARDS: Record<number, string[]> = {
  1: ['英雄欠片', 'HP', '加速', '移転', 'ペット石', 'HP', '加速', '経験値'],
  2: ['移転', '英雄欠片', 'HP', '経験値', '経験値', 'ペット石', 'HP', '加速'],
  3: ['加速', '移転', '英雄欠片', 'HP', '加速', '経験値', 'ペット石', 'HP'],
  4: ['HP', '加速', '移転', 'ペット石', '移転', '加速', '経験値', 'ペット石'],
  5: ['英雄欠片', '殺傷', '加速', '経験値', 'ペット石', '殺傷', '加速', '経験値'],
  6: ['移転', '英雄欠片', '殺傷', '加速', '経験値', 'ペット石', '殺傷', '加速'],
  7: ['加速', '移転', '英雄欠片', '移転', '加速', '経験値', 'ペット石', '殺傷'],
  8: ['殺傷', '加速', '移転', 'ペット石', '移転', '加速', '経験値', 'ペット石'],
  9: ['英雄欠片', '容量', '加速', '経験値', 'ペット石', '容量', '加速', '経験値'],
  10: ['移転', '英雄欠片', '容量', '殺傷', '経験値', 'ペット石', '容量', '加速'],
  11: ['加速', '移転', '英雄欠片', 'ペット石', '加速', '経験値', 'ペット石', '容量'],
  12: ['容量', '加速', '移転', '加速', '移転', '加速', '経験値', 'ペット石'],
};

const YOUSAI_REWARDS: Record<number, string[]> = {
  1: ['英雄欠片', 'ペットセレクト', 'ラッキー宝箱', 'フリント', '英雄欠片', 'ペットセレクト', 'ラッキー宝箱', 'フリント'],
  2: ['火晶', '英雄欠片', 'ペットセレクト', '火晶', '火晶', '英雄欠片', 'ペットセレクト', '火晶'],
  3: ['ラッキー宝箱', '火晶', '英雄欠片', 'ペットセレクト', 'ラッキー宝箱', '火晶', '英雄欠片', 'ペットセレクト'],
  4: ['ペットセレクト', 'ラッキー宝箱', '火晶', '英雄欠片', 'ペットセレクト', 'ラッキー宝箱', '火晶', '英雄欠片'],
};

function makeCellKey(type: FortType, no: number, week: number): string {
  return `${type}_${no}_${week}`;
}

function addDaysToDateStr(dateStr: string, days: number): string {
  const parts = dateStr.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    const now = new Date();
    const utc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days);
    return new Date(utc).toISOString().slice(0, 10);
  }
  const [y, m, d] = parts;
  const utcMs = Date.UTC(y, m - 1, d + days);
  return new Date(utcMs).toISOString().slice(0, 10);
}

function formatWeekLabel(startDateStr: string, week: number): string {
  if (!startDateStr) return `${week}週目`;
  const parts = startDateStr.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return `${week}週目`;
  const [y, m, d] = parts;
  const target = new Date(Date.UTC(y, m - 1, d + (week - 1) * 7));
  const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(target.getUTCDate()).padStart(2, '0');
  return `${week}週目(${mm}/${dd})`;
}

function getMemberKeyId(m: MemberRow): string {
  if (m.id !== null && m.id !== undefined && String(m.id).trim() !== '') {
    return String(m.id).trim();
  }
  if (m.game_id !== null && m.game_id !== undefined && String(m.game_id).trim() !== '') {
    return String(m.game_id).trim();
  }
  return '';
}

function extractWeekCategoriesFromRow(row?: FortStartRow): Record<number, string> {
  const next: Record<number, string> = {};
  if (!row) return next;
  WEEKS.forEach((w) => {
    const val = row[String(w) as keyof FortStartRow];
    if (val !== null && val !== undefined && String(val).trim() !== '') {
      next[w] = String(val);
    }
  });
  return next;
}

export default function FortApplicationPage() {
  const [fortStartRows, setFortStartRows] = useState<FortStartRow[]>([]);
  const [seasons, setSeasons] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [alliances, setAlliances] = useState<AllianceRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [grid, setGrid] = useState<GridState>({});
  // 2行目（1週目の下）の週ごとのプルダウン値（fort-start の "1"〜"8" カラムと連動）
  const [weekCategories, setWeekCategories] = useState<Record<number, string>>({});

  // セルごとのアカウント検索入力値・候補表示状態
  const [searchTexts, setSearchTexts] = useState<Record<string, string>>({});
  const [activeDropdownKey, setActiveDropdownKey] = useState<string | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [addingSeason, setAddingSeason] = useState<boolean>(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');

  const tableRef = useRef<HTMLTableElement | null>(null);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? '' : prev));
    }, 3000);
  };

  // マスタ（fort-start, alliance_list, members）の初期読み込み
  const fetchMasterData = async (preferredDate?: string) => {
    setLoading(true);
    try {
      const [{ data: startRows, error: startErr }, { data: allianceRows, error: allianceErr }, { data: memberRows, error: memberErr }] =
        await Promise.all([
          supabase.from('fort-start').select('*').order('date', { ascending: false }),
          supabase.from('alliance_list').select('id, alliance').order('id', { ascending: true }),
          supabase.from('members').select('*'),
        ]);

      if (startErr) throw startErr;
      if (allianceErr) throw allianceErr;
      if (memberErr) throw memberErr;

      const typedStartRows: FortStartRow[] = (startRows || []).map((r: any) => ({
        ...r,
        date: String(r.date).slice(0, 10),
      }));

      const dateList: string[] = typedStartRows.map((r) => r.date).filter(Boolean);

      setFortStartRows(typedStartRows);
      setSeasons(dateList);
      setAlliances((allianceRows || []) as AllianceRow[]);
      setMembers((memberRows || []) as MemberRow[]);

      if (preferredDate && dateList.includes(preferredDate)) {
        setSelectedDate(preferredDate);
      } else if (dateList.length > 0) {
        setSelectedDate(dateList[0]); // 1番新しい日付を自動選択
      } else {
        setSelectedDate('');
      }
    } catch (err: any) {
      console.error('マスタ取得エラー:', err);
      showToast(`データ取得エラー: ${err?.message || '読み込みに失敗しました'}`);
    } finally {
      setLoading(false);
    }
  };

  // 選択中のシーズン日付に対応する fort-start（1〜8列）と fort-list を取得
  const fetchFortListForDate = async (targetDate: string) => {
    if (!targetDate) {
      setGrid({});
      setSearchTexts({});
      setWeekCategories({});
      return;
    }

    const matchedStart = fortStartRows.find((r) => r.date === targetDate);
    setWeekCategories(extractWeekCategoriesFromRow(matchedStart));

    try {
      const { data, error } = await supabase
        .from('fort-list')
        .select('*')
        .eq('date', targetDate);

      if (error) throw error;

      const nextGrid: GridState = {};
      const nextSearch: Record<string, string> = {};

      (data || []).forEach((row: any) => {
        const type: FortType = row.type === 'y' ? 'y' : 't';
        const no = Number(row.no);
        const week = Number(row.week);
        if (!no || !week) return;

        const key = makeCellKey(type, no, week);
        const nameVal = row.name ? String(row.name) : '';
        const memberIdVal =
          row.member_id !== null && row.member_id !== undefined
            ? String(row.member_id)
            : '';

        nextGrid[key] = {
          alliance: row.alliance ? String(row.alliance) : '',
          name: nameVal,
          memberId: memberIdVal,
        };
        nextSearch[key] = nameVal;
      });

      setGrid(nextGrid);
      setSearchTexts(nextSearch);
    } catch (err: any) {
      console.error('fort-list 取得エラー:', err);
      showToast(`申請データの取得エラー: ${err?.message || ''}`);
    }
  };

  useEffect(() => {
    fetchMasterData();
  }, []);

  useEffect(() => {
    if (selectedDate) {
      fetchFortListForDate(selectedDate);
    }
  }, [selectedDate, fortStartRows]);

  // 週クリック時のテキストコピー
  // フォーマット: 1号砦 【同盟名】アカウント名/報酬名 (前週の同盟) ※1週目は前週の同盟不要
  const handleCopyWeekText = async (week: number) => {
    const weekIdx = week - 1;
    const lines: string[] = [];

    const buildLine = (type: FortType, no: number, rewardName: string) => {
      const label = type === 't' ? `${no}号砦` : `${no}号要塞`;
      const curCell = grid[makeCellKey(type, no, week)] || { alliance: '', name: '', memberId: '' };
      const allianceText = curCell.alliance || '';
      const accountText = curCell.name || '';
      const base = `${label} 【${allianceText}】${accountText}/${rewardName}`;

      if (week > 1) {
        const prevCell = grid[makeCellKey(type, no, week - 1)] || { alliance: '', name: '', memberId: '' };
        const prevAlliance = prevCell.alliance || '';
        return `${base} (${prevAlliance})`;
      }
      return base;
    };

    for (let no = 1; no <= 12; no++) {
      const reward = (TORIDE_REWARDS[no] || [])[weekIdx] || '';
      lines.push(buildLine('t', no, reward));
    }

    for (let no = 1; no <= 4; no++) {
      const reward = (YOUSAI_REWARDS[no] || [])[weekIdx] || '';
      lines.push(buildLine('y', no, reward));
    }

    const outputText = lines.join('\n');

    try {
      await navigator.clipboard.writeText(outputText);
      showToast(`${formatWeekLabel(selectedDate, week)} の内容をコピーしました`);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = outputText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      showToast(`${formatWeekLabel(selectedDate, week)} の内容をコピーしました`);
    }
  };

  // 次シーズンを登録（fort-start の最新日付に56日加算）
  const handleAddNextSeason = async () => {
    if (addingSeason) return;
    setAddingSeason(true);
    try {
      const latestDate = seasons.length > 0 ? seasons[0] : new Date().toISOString().slice(0, 10);
      const nextDate = addDaysToDateStr(latestDate, 56);

      const { error } = await supabase
        .from('fort-start')
        .insert({ date: nextDate });

      if (error) {
        if (error.code === '23505') {
          showToast(`${nextDate} はすでに登録済みです`);
          setSelectedDate(nextDate);
          return;
        }
        throw error;
      }

      await fetchMasterData(nextDate);
      showToast(`次シーズン（${nextDate}）を登録しました`);
    } catch (err: any) {
      console.error('次シーズン登録エラー:', err);
      showToast(`次シーズンの登録に失敗しました: ${err?.message || ''}`);
    } finally {
      setAddingSeason(false);
    }
  };

  // fort-list へ1セル保存（id は int8 主キー自動採番に任せ、メンバーIDは member_id に保存）
  const saveCellToFortList = async (
    type: FortType,
    no: number,
    week: number,
    cell: CellAssignment
  ) => {
    if (!selectedDate) {
      showToast('シーズン開始日を選択してください');
      return;
    }

    const key = makeCellKey(type, no, week);
    setSavingKey(key);
    try {
      const payload = {
        date: selectedDate,
        type,
        no,
        week,
        alliance: cell.alliance ? cell.alliance : null,
        name: cell.name ? cell.name : null,
        member_id: cell.memberId ? cell.memberId : null,
      };

      const { error } = await supabase
        .from('fort-list')
        .upsert(payload, { onConflict: 'date,type,no,week' });

      if (error) throw error;
      showToast(`${type === 't' ? '砦' : '要塞'}${no}（${formatWeekLabel(selectedDate, week)}）を保存しました`);
    } catch (err: any) {
      console.error('fort-list 保存エラー:', err);
      showToast(`保存エラー: ${err?.message || ''}`);
    } finally {
      setSavingKey(null);
    }
  };

  // 2行目（1週目の下）の週別プルダウン変更時 → DB fort-start のカラム "1"〜"8" に保存
  const handleWeekCategoryChange = async (week: number, newCategory: string) => {
    if (!selectedDate) return;
    const catKey = `week_${week}`;
    const valueToSave = newCategory || null;

    setWeekCategories((prev) => ({ ...prev, [week]: newCategory }));
    setFortStartRows((prev) =>
      prev.map((r) => (r.date === selectedDate ? { ...r, [String(week)]: valueToSave } : r))
    );
    setSavingKey(catKey);

    try {
      const { error } = await supabase
        .from('fort-start')
        .update({ [String(week)]: valueToSave })
        .eq('date', selectedDate);

      if (error) throw error;
      showToast(`${formatWeekLabel(selectedDate, week)}を保存しました`);
    } catch (err: any) {
      console.error('fort-start 保存エラー:', err);
      showToast(`保存エラー: ${err?.message || ''}`);
    } finally {
      setSavingKey(null);
    }
  };

  // 同盟変更時
  const handleAllianceChange = async (type: FortType, no: number, week: number, newAlliance: string) => {
    const key = makeCellKey(type, no, week);
    const current = grid[key] || { alliance: '', name: '', memberId: '' };
    const updated: CellAssignment = { ...current, alliance: newAlliance };

    setGrid((prev) => ({ ...prev, [key]: updated }));
    await saveCellToFortList(type, no, week, updated);
  };

  // アカウント名検索入力時（members の name または id に一致する候補を検索）
  const handleMemberSearchInput = (type: FortType, no: number, week: number, rawInput: string) => {
    const key = makeCellKey(type, no, week);
    setSearchTexts((prev) => ({ ...prev, [key]: rawInput }));
    setActiveDropdownKey(key);

    const trimmed = rawInput.trim();
    if (trimmed === '') {
      const current = grid[key] || { alliance: '', name: '', memberId: '' };
      const cleared: CellAssignment = { ...current, name: '', memberId: '' };
      setGrid((prev) => ({ ...prev, [key]: cleared }));
      saveCellToFortList(type, no, week, cleared);
      return;
    }

    // 入力文字列が members の name または id に完全一致した場合も自動反映
    const exactMatch = members.find((m) => {
      const mName = (m.name || '').trim();
      const mId = getMemberKeyId(m);
      return mName === trimmed || (mId !== '' && mId === trimmed);
    });

    if (exactMatch) {
      const current = grid[key] || { alliance: '', name: '', memberId: '' };
      const matched: CellAssignment = {
        ...current,
        name: exactMatch.name || '',
        memberId: getMemberKeyId(exactMatch),
      };
      setGrid((prev) => ({ ...prev, [key]: matched }));
      saveCellToFortList(type, no, week, matched);
    }
  };

  // 検索候補からアカウントを選択
  const handleSelectMemberCandidate = async (
    type: FortType,
    no: number,
    week: number,
    member: MemberRow
  ) => {
    const key = makeCellKey(type, no, week);
    const memberName = member.name || '';
    const memberId = getMemberKeyId(member);
    const current = grid[key] || { alliance: '', name: '', memberId: '' };

    const updated: CellAssignment = {
      ...current,
      name: memberName,
      memberId,
    };

    setSearchTexts((prev) => ({ ...prev, [key]: memberName }));
    setGrid((prev) => ({ ...prev, [key]: updated }));
    setActiveDropdownKey(null);
    await saveCellToFortList(type, no, week, updated);
  };

  // 検索候補の絞り込み（name または id 部分一致）
  const getFilteredMembers = (query: string): MemberRow[] => {
    const q = normalizeSearch((query || '').trim());
    if (!q) return members.slice(0, 15);
    return members
      .filter((m) => {
        const nameMatch = normalizeSearch(m.name || '').includes(q);
        const idMatch = normalizeSearch(getMemberKeyId(m)).includes(q);
        return nameMatch || idMatch;
      })
      .slice(0, 15);
  };

  // テーブルを白背景PNG画像として保存
  const handleExportTableAsWhiteImage = () => {
    if (!tableRef.current) return;

    try {
      const colWidths = [86, 82, ...Array(8).fill(152)];
      const totalWidth = colWidths.reduce((acc, w) => acc + w, 0);
      const headerHeight = 40;
      const weekCatRowHeight = 34;
      const subRowHeight = 28;
      const blockHeight = subRowHeight * 3;

      // 砦12 + 要塞4 = 16ブロック
      const totalHeight = headerHeight + weekCatRowHeight + 16 * blockHeight + 24;

      const scale = 2; // 高精細出力
      const canvas = document.createElement('canvas');
      canvas.width = totalWidth * scale;
      canvas.height = totalHeight * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.scale(scale, scale);

      // 背景を必ず白にする
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, totalWidth, totalHeight);

      ctx.textBaseline = 'middle';

      let y = 0;

      const drawTableColumnHeader = () => {
        let x = 0;
        const labels = [
          '対象',
          '項目',
          ...WEEKS.map((w) => formatWeekLabel(selectedDate, w)),
        ];
        labels.forEach((lbl, idx) => {
          const w = colWidths[idx];
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(x, y, w, headerHeight);
          ctx.strokeStyle = '#94a3b8';
          ctx.strokeRect(x + 0.5, y + 0.5, w - 1, headerHeight - 1);

          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(lbl, x + w / 2, y + headerHeight / 2);
          x += w;
        });
        y += headerHeight;
      };

      const drawWeekCategoryRow = () => {
        let x = 0;
        const mergedW = colWidths[0] + colWidths[1];
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(x, y, mergedW, weekCatRowHeight);
        ctx.strokeStyle = '#94a3b8';
        ctx.strokeRect(x + 0.5, y + 0.5, mergedW - 1, weekCatRowHeight - 1);

        ctx.fillStyle = '#334155';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('種別', x + mergedW / 2, y + weekCatRowHeight / 2);
        x += mergedW;

        WEEKS.forEach((week, wIdx) => {
          const w = colWidths[2 + wIdx];
          const val = weekCategories[week] || '';
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, y, w, weekCatRowHeight);
          ctx.strokeStyle = '#94a3b8';
          ctx.strokeRect(x + 0.5, y + 0.5, w - 1, weekCatRowHeight - 1);

          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          const disp = val.length > 16 ? `${val.slice(0, 15)}…` : val;
          ctx.fillText(disp, x + w / 2, y + weekCatRowHeight / 2);
          x += w;
        });
        y += weekCatRowHeight;
      };

      const drawEntityBlock = (
        type: FortType,
        no: number,
        rewards: string[],
        prefixLabel: string
      ) => {
        const startY = y;

        // 1列目（対象番号: 例 砦1 / 要塞1）
        ctx.fillStyle = type === 't' ? '#eff6ff' : '#fffbeb';
        ctx.fillRect(0, startY, colWidths[0], blockHeight);
        ctx.strokeStyle = '#cbd5e1';
        ctx.strokeRect(0.5, startY + 0.5, colWidths[0] - 1, blockHeight - 1);

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${prefixLabel}${no}`, colWidths[0] / 2, startY + blockHeight / 2);

        const rowNames = ['報酬名', '同盟名', 'アカウント名'];
        rowNames.forEach((rName, rIdx) => {
          const rowY = startY + rIdx * subRowHeight;
          let x = colWidths[0];

          // 2列目（項目名）
          ctx.fillStyle = rIdx === 0 ? '#f1f5f9' : '#ffffff';
          ctx.fillRect(x, rowY, colWidths[1], subRowHeight);
          ctx.strokeStyle = '#cbd5e1';
          ctx.strokeRect(x + 0.5, rowY + 0.5, colWidths[1] - 1, subRowHeight - 1);

          ctx.fillStyle = '#475569';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(rName, x + colWidths[1] / 2, rowY + subRowHeight / 2);
          x += colWidths[1];

          // 1〜8週目
          WEEKS.forEach((week, wIdx) => {
            const w = colWidths[2 + wIdx];
            const cell = grid[makeCellKey(type, no, week)] || { alliance: '', name: '', memberId: '' };

            let cellText = '';
            if (rIdx === 0) cellText = rewards[wIdx] || '';
            if (rIdx === 1) cellText = cell.alliance || '';
            if (rIdx === 2) cellText = cell.name || '';

            ctx.fillStyle = rIdx === 0 ? '#f8fafc' : '#ffffff';
            ctx.fillRect(x, rowY, w, subRowHeight);
            ctx.strokeStyle = '#cbd5e1';
            ctx.strokeRect(x + 0.5, rowY + 0.5, w - 1, subRowHeight - 1);

            ctx.fillStyle = rIdx === 0 ? '#0369a1' : '#0f172a';
            ctx.font = rIdx === 0 ? 'bold 11px sans-serif' : '11px sans-serif';
            ctx.textAlign = 'center';
            const displayText = cellText.length > 16 ? `${cellText.slice(0, 15)}…` : cellText;
            ctx.fillText(displayText, x + w / 2, rowY + subRowHeight / 2);
            x += w;
          });
        });

        y += blockHeight;
      };

      drawTableColumnHeader();
      drawWeekCategoryRow();
      for (let no = 1; no <= 12; no++) {
        drawEntityBlock('t', no, TORIDE_REWARDS[no] || [], '砦');
      }
      for (let no = 1; no <= 4; no++) {
        drawEntityBlock('y', no, YOUSAI_REWARDS[no] || [], '要塞');
      }

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `fort_application_${selectedDate || 'season'}.png`;
      link.href = dataUrl;
      link.click();
      showToast('白背景のテーブル画像を保存しました');
    } catch (err) {
      console.error('画像出力エラー:', err);
      showToast('画像の保存に失敗しました');
    }
  };

  const renderEntityRows = (type: FortType, no: number, rewards: string[]) => {
    const prefix = type === 't' ? '砦' : '要塞';

    return (
      <React.Fragment key={`${type}-${no}`}>
        {/* 1行目: 報酬名（自動表示） */}
        <tr className="bg-slate-900/70">
          <th
            rowSpan={3}
            className="sticky left-0 z-10 bg-slate-900 border-b border-r border-slate-700 px-2 py-2 text-center font-bold text-white w-16 sm:w-20 align-middle"
          >
            <div className="text-xs sm:text-sm">{prefix}</div>
            <div className="text-base sm:text-lg text-cyan-300">{no}</div>
          </th>
          <td className="sticky left-16 sm:left-20 z-10 bg-slate-900/95 border-b border-r border-slate-700 px-2 py-1.5 text-[11px] font-semibold text-slate-300 whitespace-nowrap">
            報酬名
          </td>
          {WEEKS.map((week, idx) => (
            <td
              key={week}
              className="border-b border-r border-slate-800 px-2 py-1.5 text-center text-xs font-bold text-cyan-300 whitespace-nowrap"
            >
              {rewards[idx] || '-'}
            </td>
          ))}
        </tr>

        {/* 2行目: 同盟名（未占領 + alliance_list.alliance を id 順プルダウン、初期値未選択） */}
        <tr className="bg-[#111827]">
          <td className="sticky left-16 sm:left-20 z-10 bg-[#111827] border-b border-r border-slate-700 px-2 py-1.5 text-[11px] font-semibold text-slate-300 whitespace-nowrap">
            同盟名
          </td>
          {WEEKS.map((week) => {
            const key = makeCellKey(type, no, week);
            const cell = grid[key] || { alliance: '', name: '', memberId: '' };
            const isSaving = savingKey === key;

            return (
              <td
                key={week}
                className="border-b border-r border-slate-800 p-1.5 min-w-[136px]"
              >
                <select
                  value={cell.alliance}
                  disabled={!selectedDate || isSaving}
                  onChange={(e) => handleAllianceChange(type, no, week, e.target.value)}
                  className="w-full min-h-[36px] bg-[#0b0f19] border border-slate-700 focus:border-cyan-500 rounded-lg px-2 py-1 text-xs text-slate-100 outline-none"
                >
                  <option value="">-- 未選択 --</option>
                  <option value="未占領">未占領</option>
                  {alliances.map((al) => (
                    <option key={al.id} value={al.alliance}>
                      {al.alliance}
                    </option>
                  ))}
                </select>
              </td>
            );
          })}
        </tr>

        {/* 3行目: アカウント名（members の name / id 検索・候補選択） */}
        <tr className="bg-[#0d1320]">
          <td className="sticky left-16 sm:left-20 z-10 bg-[#0d1320] border-b-2 border-r border-slate-700 px-2 py-1.5 text-[11px] font-semibold text-slate-300 whitespace-nowrap">
            アカウント名
          </td>
          {WEEKS.map((week) => {
            const key = makeCellKey(type, no, week);
            const cell = grid[key] || { alliance: '', name: '', memberId: '' };
            const query = searchTexts[key] ?? cell.name ?? '';
            const isOpen = activeDropdownKey === key;
            const candidates = isOpen ? getFilteredMembers(query) : [];
            const isSaving = savingKey === key;

            return (
              <td
                key={week}
                className="relative border-b-2 border-r border-slate-800 p-1.5 min-w-[136px]"
              >
                <input
                  type="text"
                  value={query}
                  disabled={!selectedDate || isSaving}
                  placeholder="名前 or ID検索"
                  onFocus={() => setActiveDropdownKey(key)}
                  onBlur={() => {
                    setTimeout(() => {
                      setActiveDropdownKey((prev) => (prev === key ? null : prev));
                    }, 180);
                  }}
                  onChange={(e) => handleMemberSearchInput(type, no, week, e.target.value)}
                  className="w-full min-h-[36px] bg-[#0b0f19] border border-slate-700 focus:border-cyan-500 rounded-lg px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 outline-none"
                />
                {cell.memberId && (
                  <div className="mt-0.5 text-[10px] text-slate-400 truncate px-0.5">
                    ID: {cell.memberId}
                  </div>
                )}

                {isOpen && candidates.length > 0 && (
                  <div className="absolute left-1.5 right-1.5 top-[calc(100%-2px)] z-30 max-h-48 overflow-y-auto rounded-lg border border-cyan-700/70 bg-slate-900 shadow-2xl">
                    {candidates.map((m, idx) => {
                      const mId = getMemberKeyId(m);
                      return (
                        <button
                          key={`${mId || m.name}-${idx}`}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectMemberCandidate(type, no, week, m);
                          }}
                          className="w-full text-left px-2.5 py-2 text-xs hover:bg-cyan-950/80 border-b border-slate-800 last:border-b-0 flex flex-col gap-0.5"
                        >
                          <span className="font-semibold text-white truncate">{m.name}</span>
                          <span className="text-[10px] text-slate-400 truncate">
                            ID: {mId || '-'} {m.alliance ? `/ ${m.alliance}` : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </td>
            );
          })}
        </tr>
      </React.Fragment>
    );
  };

  return (
    <div className="min-h-screen bg-[#0b0f19] text-slate-100 pb-10">
      {/* スマホ操作しやすい固定ヘッダー */}
      <header className="sticky top-0 z-40 bg-[#151c2c]/95 backdrop-blur border-b border-slate-800 px-3 py-3 sm:px-6 shadow-lg">
        <div className="max-w-[1600px] mx-auto flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base sm:text-xl font-bold text-white tracking-tight">
              砦・要塞 申請管理
            </h1>
            {statusMessage && (
              <span className="text-[11px] sm:text-xs px-2.5 py-1 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-700/60">
                {statusMessage}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* シーズン開始日プルダウン */}
            <label className="flex items-center gap-1.5 text-xs text-slate-300 flex-1 sm:flex-initial min-w-[165px]">
              <span className="shrink-0 text-slate-400">開始日:</span>
              <select
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                disabled={loading || seasons.length === 0}
                className="w-full min-h-[38px] bg-[#0b0f19] border border-slate-700 focus:border-cyan-500 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm text-white outline-none"
              >
                {seasons.length === 0 ? (
                  <option value="">日付なし</option>
                ) : (
                  seasons.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))
                )}
              </select>
            </label>

            {/* 次シーズン登録（最新日 + 56日） */}
            <button
              type="button"
              onClick={handleAddNextSeason}
              disabled={loading || addingSeason}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-700 text-white text-xs sm:text-sm font-semibold transition active:scale-[0.99] whitespace-nowrap"
            >
              {addingSeason ? '登録中...' : '次シーズンを登録'}
            </button>

            {/* 白背景でテーブル画像保存 */}
            <button
              type="button"
              onClick={handleExportTableAsWhiteImage}
              disabled={loading || !selectedDate}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 text-white text-xs sm:text-sm font-semibold transition active:scale-[0.99] whitespace-nowrap"
            >
              画像を保存
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto px-3 pt-4 sm:px-6 sm:pt-6">
        {loading ? (
          <div className="bg-[#151c2c] border border-slate-800 rounded-xl p-10 text-center text-sm text-slate-400">
            読み込み中...
          </div>
        ) : !selectedDate ? (
          <div className="bg-[#151c2c] border border-slate-800 rounded-xl p-8 text-center space-y-3">
            <p className="text-sm text-slate-300">
              <code className="text-cyan-300">fort-start</code> にシーズン開始日が登録されていません。
            </p>
            <button
              type="button"
              onClick={handleAddNextSeason}
              disabled={addingSeason}
              className="px-4 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-semibold"
            >
              次シーズンを登録
            </button>
          </div>
        ) : (
          <div className="bg-[#151c2c] border border-slate-800 rounded-xl shadow-xl">
            <div className="overflow-x-auto max-h-[75vh] overflow-y-auto rounded-xl">
              <table
                ref={tableRef}
                className="w-full border-collapse text-left select-none"
              >
                <thead className="sticky top-0 z-30">
                  <tr className="bg-slate-950 text-slate-200 border-b border-slate-700">
                    <th className="sticky left-0 z-40 bg-slate-950 border-r border-slate-700 px-2 py-2.5 text-center text-xs w-16 sm:w-20">
                      対象
                    </th>
                    <th className="sticky left-16 sm:left-20 z-40 bg-slate-950 border-r border-slate-700 px-2 py-2.5 text-center text-xs whitespace-nowrap">
                      項目
                    </th>
                    {WEEKS.map((w) => (
                      <th
                        key={w}
                        onClick={() => handleCopyWeekText(w)}
                        title={`${formatWeekLabel(selectedDate, w)} の内容をコピー`}
                        className="border-r border-slate-800 px-2 py-2.5 text-center text-xs font-bold text-slate-200 hover:bg-slate-800 hover:text-cyan-300 active:bg-cyan-950 min-w-[136px] whitespace-nowrap cursor-pointer transition"
                      >
                        {formatWeekLabel(selectedDate, w)}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {/* 2行目（1週目の下）: 週ごとのプルダウン行（fort-start の "1"〜"8" に保存） */}
                  <tr className="bg-slate-900 border-b-2 border-slate-700">
                    <th
                      colSpan={2}
                      className="sticky left-0 z-20 bg-slate-900 border-r border-slate-700 px-2 py-2 text-center text-xs font-bold text-cyan-300 whitespace-nowrap"
                    >
                      種別
                    </th>
                    {WEEKS.map((week) => {
                      const catKey = `week_${week}`;
                      return (
                        <td
                          key={week}
                          className="border-r border-slate-800 p-1.5 min-w-[136px]"
                        >
                          <select
                            value={weekCategories[week] || ''}
                            disabled={!selectedDate || savingKey === catKey}
                            onChange={(e) => handleWeekCategoryChange(week, e.target.value)}
                            aria-label={`${formatWeekLabel(selectedDate, week)}の種別`}
                            className="w-full min-h-[36px] bg-[#0b0f19] border border-slate-700 focus:border-cyan-500 rounded-lg px-2 py-1 text-xs text-slate-100 outline-none"
                          >
                            <option value="">-- 未選択 --</option>
                            {WEEK_EVENT_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </td>
                      );
                    })}
                  </tr>

                  {Array.from({ length: 12 }, (_, i) => i + 1).map((no) =>
                    renderEntityRows('t', no, TORIDE_REWARDS[no] || [])
                  )}
                  {Array.from({ length: 4 }, (_, i) => i + 1).map((no) =>
                    renderEntityRows('y', no, YOUSAI_REWARDS[no] || [])
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}