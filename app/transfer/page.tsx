// @ts-nocheck
'use client';

import { normalizeSearch } from '@/lib/glx-search';

import { useEffect, useState, memo, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import html2canvas from 'html2canvas';

interface TransferItem {
  id?: string;
  is_checked: boolean;
  status: string;
  server_name: string;
  alliance_name: string;
  game_account_name: string;
  game_id: string;
  fc: string;
  shield_soldier: string;
  spear_soldier: string;
  bow_soldier: string;
  power_after: string | number;
  power_before: string | number;
  transfer_period: string;
  invitation_slot: string;
  alliance_after: string;
  remarks: string;
}

interface AllianceItem {
  id?: string;
  alliance: string;
  display_order: number;
}

const FC_OPTIONS = ['FC10', 'FC9', 'FC8', 'FC7', 'FC6以下'];
const SOLDIER_OPTIONS = ['FC10T11', 'FC9T11', 'FC8T11', 'FC7T11', 'FC6T11', 'FC5T11', 'FC10T10', 'FC9T10', 'FC8T10', 'FC7T10', 'FC6T10以下'];
const INVITATION_SLOT_OPTIONS = ['普通', '特枠', '自由'];
const STATUS_OPTIONS = [
  '問い合わせ',
  '移民検討中',
  '移民確定',
  '招待(余り分)',
  '招待状送付済み',
  '移民完了',
  'キャンセル',
];

// [数字] を抽出して数値としてソートするヘルパー関数
const sortTransferOptions = (options: { label: string }[]) => {
  return [...options].sort((a, b) => {
    const matchA = a.label.match(/\[(\d+)\]/);
    const matchB = b.label.match(/\[(\d+)\]/);
    const numA = matchA ? parseInt(matchA[1], 10) : Infinity;
    const numB = matchB ? parseInt(matchB[1], 10) : Infinity;
    if (numA !== numB) {
      return numA - numB;
    }
    return a.label.localeCompare(b.label);
  });
};

const getStatusBadgeStyle = (status: string) => {
  switch (status) {
    case '問い合わせ':
      return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
    case '移民検討中':
      return 'bg-blue-500/10 text-blue-400 border-blue-500/30';
    case '移民確定':
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
    case '招待(余り分)':
      return 'bg-teal-500/10 text-teal-400 border-teal-500/30';
    case '招待状送付済み':
      return 'bg-purple-500/10 text-purple-400 border-purple-500/30';
    case '移民完了':
      return 'bg-slate-700/30 text-slate-400 border-slate-600/30';
    case 'キャンセル':
      return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
    default:
      return 'bg-slate-800 text-slate-400 border-slate-700';
  }
};

// 同盟リスト管理モーダル
const AllianceListModal = memo(({
  isOpen,
  onClose,
  allianceItems,
  onRefresh
}: {
  isOpen: boolean;
  onClose: () => void;
  allianceItems: AllianceItem[];
  onRefresh: () => void;
}) => {
  const [newAllianceName, setNewAllianceName] = useState('');

  if (!isOpen) return null;

  const handleAddAlliance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAllianceName.trim()) return;

    const maxOrder = allianceItems.reduce((max, item) => (item.display_order > max ? item.display_order : max), 0);
    const nextOrder = maxOrder + 1;

    const { error } = await supabase.from('alliance_list').insert([{
      alliance: newAllianceName,
      display_order: nextOrder
    }]);

    if (error) {
      console.error('Failed to add alliance:', error);
      alert('同盟の登録に失敗しました。');
    } else {
      setNewAllianceName('');
      onRefresh();
    }
  };

  const handleMoveOrder = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= allianceItems.length) return;

    const currentItem = allianceItems[index];
    const targetItem = allianceItems[targetIndex];

    const { error: err1 } = await supabase.from('alliance_list').update({ display_order: targetItem.display_order }).eq('id', currentItem.id);
    const { error: err2 } = await supabase.from('alliance_list').update({ display_order: currentItem.display_order }).eq('id', targetItem.id);

    if (err1 || err2) {
      console.error('Failed to update order');
    } else {
      onRefresh();
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-[#151c2c] border border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="text-base font-bold text-white">同盟リスト管理</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white text-sm">✕</button>
        </div>

        <form onSubmit={handleAddAlliance} className="flex gap-2 items-end bg-[#0b0f19] p-3 rounded-xl border border-slate-800 text-xs">
          <div className="flex-1">
            <label className="block text-slate-400 mb-1">同盟名</label>
            <input
              type="text"
              value={newAllianceName}
              onChange={(e) => setNewAllianceName(e.target.value)}
              className="w-full bg-[#151c2c] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500"
            />
          </div>
          <button type="submit" className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg font-bold transition h-[34px]">
            追加
          </button>
        </form>

        <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
          {allianceItems.map((item, index) => (
            <div key={item.id || index} className="flex items-center justify-between bg-[#0b0f19] border border-slate-800 p-3 rounded-xl text-xs">
              <div className="flex items-center gap-3">
                <span className="text-slate-500 font-mono w-6">#{item.display_order}</span>
                <div>
                  <span className="font-bold text-white">{item.alliance}</span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleMoveOrder(index, 'up')}
                  disabled={index === 0}
                  className="px-2 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 rounded text-xs"
                >
                  ▲
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveOrder(index, 'down')}
                  disabled={index === allianceItems.length - 1}
                  className="px-2 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 rounded text-xs"
                >
                  ▼
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
AllianceListModal.displayName = 'AllianceListModal';

// 画像エクスポート用モーダル
const ExportModal = ({
  isOpen,
  onClose,
  transferOptions,
  allianceListOptions,
  onExport
}: {
  isOpen: boolean;
  onClose: () => void;
  transferOptions: { label: string }[];
  allianceListOptions: string[];
  onExport: (period: string, statuses: string[], invitationSlots: string[], alliancesAfter: string[]) => void;
}) => {
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(STATUS_OPTIONS);
  const [selectedSlots, setSelectedSlots] = useState<string[]>(INVITATION_SLOT_OPTIONS);
  const [selectedAlliancesAfter, setSelectedAlliancesAfter] = useState<string[]>(allianceListOptions);

  useEffect(() => {
    if (allianceListOptions.length > 0 && selectedAlliancesAfter.length === 0) {
      setSelectedAlliancesAfter(allianceListOptions);
    }
  }, [allianceListOptions]);

  if (!isOpen) return null;

  const handleToggleStatus = (status: string) => {
    if (selectedStatuses.includes(status)) {
      setSelectedStatuses(selectedStatuses.filter(s => s !== status));
    } else {
      setSelectedStatuses([...selectedStatuses, status]);
    }
  };

  const handleToggleSlot = (slot: string) => {
    if (selectedSlots.includes(slot)) {
      setSelectedSlots(selectedSlots.filter(s => s !== slot));
    } else {
      setSelectedSlots([...selectedSlots, slot]);
    }
  };

  const handleToggleAllianceAfter = (alliance: string) => {
    if (selectedAlliancesAfter.includes(alliance)) {
      setSelectedAlliancesAfter(selectedAlliancesAfter.filter(a => a !== alliance));
    } else {
      setSelectedAlliancesAfter([...selectedAlliancesAfter, alliance]);
    }
  };

  const handleExecute = () => {
    if (!selectedPeriod) {
      alert('移民時期を選択してください。');
      return;
    }
    if (selectedStatuses.length === 0) {
      alert('ステータスを少なくとも1つ選択してください。');
      return;
    }
    onExport(selectedPeriod, selectedStatuses, selectedSlots, selectedAlliancesAfter);
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-[#151c2c] border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="text-base font-bold text-white">移民リスト画像エクスポート</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white text-sm">✕</button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-slate-400 mb-1.5">エクスポートする移民時期を選択 <span className="text-rose-500">*</span></label>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2.5 text-white outline-none focus:border-cyan-500"
            >
              <option value="">- 選択してください -</option>
              {transferOptions.map((opt, idx) => (
                <option key={idx} value={opt.label}>{opt.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1.5">出力するステータス（複数選択可）</label>
            <div className="grid grid-cols-2 gap-2 bg-[#0b0f19] border border-slate-700 rounded-lg p-3 max-h-32 overflow-y-auto">
              {STATUS_OPTIONS.map((status) => (
                <label key={status} className="flex items-center gap-2 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={selectedStatuses.includes(status)}
                    onChange={() => handleToggleStatus(status)}
                    className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-0 cursor-pointer"
                  />
                  <span>{status}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1.5">招待枠条件（複数選択可）</label>
            <div className="grid grid-cols-3 gap-2 bg-[#0b0f19] border border-slate-700 rounded-lg p-3">
              {INVITATION_SLOT_OPTIONS.map((slot) => (
                <label key={slot} className="flex items-center gap-2 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={selectedSlots.includes(slot)}
                    onChange={() => handleToggleSlot(slot)}
                    className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-0 cursor-pointer"
                  />
                  <span>{slot}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1.5">同盟(移民後)条件（複数選択可）</label>
            <div className="grid grid-cols-2 gap-2 bg-[#0b0f19] border border-slate-700 rounded-lg p-3 max-h-32 overflow-y-auto">
              {allianceListOptions.map((alliance) => (
                <label key={alliance} className="flex items-center gap-2 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={selectedAlliancesAfter.includes(alliance)}
                    onChange={() => handleToggleAllianceAfter(alliance)}
                    className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-0 cursor-pointer"
                  />
                  <span className="truncate">{alliance}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
          <button type="button" onClick={onClose} className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-medium transition text-xs">キャンセル</button>
          <button type="button" onClick={handleExecute} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition shadow-lg shadow-indigo-950 text-xs">
            画像として保存
          </button>
        </div>
      </div>
    </div>
  );
};

// 新規登録・編集用モーダル
const MemberModal = ({
  isOpen,
  onClose,
  onSubmit,
  onDelete,
  item,
  setItem,
  transferOptions,
  allianceListOptions,
  isEditMode
}: {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onDelete?: () => void;
  item: TransferItem;
  setItem: React.Dispatch<React.SetStateAction<TransferItem>>;
  transferOptions: { label: string }[];
  allianceListOptions: string[];
  isEditMode: boolean;
}) => {
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setIsConfirmingDelete(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-[#151c2c] border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="text-base font-bold text-white">
            {isEditMode ? '移民メンバー編集' : '移民メンバー新規登録'}
          </h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white text-sm">✕</button>
        </div>

        <form onSubmit={onSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">サーバー名</label>
              <input type="text" value={item.server_name || ''} onChange={(e) => setItem(prev => ({ ...prev, server_name: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">同盟名</label>
              <input type="text" value={item.alliance_name || ''} onChange={(e) => setItem(prev => ({ ...prev, alliance_name: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">ゲームアカウント名</label>
              <input type="text" value={item.game_account_name || ''} onChange={(e) => setItem(prev => ({ ...prev, game_account_name: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">ゲームID</label>
              <input type="text" value={item.game_id || ''} onChange={(e) => setItem(prev => ({ ...prev, game_id: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">FC</label>
              <select value={item.fc || ''} onChange={(e) => setItem(prev => ({ ...prev, fc: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500">
                <option value="">- (未選択)</option>
                {FC_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">ステータス</label>
              <select value={item.status || ''} onChange={(e) => setItem(prev => ({ ...prev, status: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500">
                <option value="">- (未選択)</option>
                {STATUS_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-slate-400 mb-1">盾兵</label>
              <select value={item.shield_soldier || ''} onChange={(e) => setItem(prev => ({ ...prev, shield_soldier: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500">
                <option value="">- (未選択)</option>
                {SOLDIER_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">槍兵</label>
              <select value={item.spear_soldier || ''} onChange={(e) => setItem(prev => ({ ...prev, spear_soldier: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500">
                <option value="">- (未選択)</option>
                {SOLDIER_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">弓兵</label>
              <select value={item.bow_soldier || ''} onChange={(e) => setItem(prev => ({ ...prev, bow_soldier: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500">
                <option value="">- (未選択)</option>
                {SOLDIER_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">総力(削減前)</label>
              <input type="text" value={item.power_before || ''} onChange={(e) => setItem(prev => ({ ...prev, power_before: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">総力(削減後)</label>
              <input type="text" value={item.power_after || ''} onChange={(e) => setItem(prev => ({ ...prev, power_after: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">移民時期</label>
              <select value={item.transfer_period || ''} onChange={(e) => setItem(prev => ({ ...prev, transfer_period: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500">
                <option value="">- (未選択)</option>
                {transferOptions.map((opt, idx) => <option key={idx} value={opt.label}>{opt.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">招待枠</label>
              <select value={item.invitation_slot || ''} onChange={(e) => setItem(prev => ({ ...prev, invitation_slot: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500">
                <option value="">- (未選択)</option>
                {INVITATION_SLOT_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">同盟(移民後)</label>
            <select value={item.alliance_after || ''} onChange={(e) => setItem(prev => ({ ...prev, alliance_after: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500">
              <option value="">- (未選択)</option>
              {allianceListOptions.map((allianceName, idx) => (
                <option key={idx} value={allianceName}>{allianceName}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">備考</label>
            <textarea rows={3} value={item.remarks || ''} onChange={(e) => setItem(prev => ({ ...prev, remarks: e.target.value }))} className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-2 text-white outline-none focus:border-cyan-500 resize-y" />
          </div>

          <div className="pt-2">
            {isConfirmingDelete && (
              <div className="mb-3 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-center justify-between text-rose-300">
                <span>本当に削除してもいいですか？</span>
                <button
                  type="button"
                  onClick={onDelete}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-bold transition text-xs shadow"
                >
                  はい、削除する
                </button>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-800">
              <div>
                {isEditMode && onDelete && !isConfirmingDelete && (
                  <button
                    type="button"
                    onClick={() => setIsConfirmingDelete(true)}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold transition text-xs shadow-lg shadow-rose-950"
                  >
                    削除する
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={onClose} className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-medium transition">キャンセル</button>
                <button type="submit" className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold transition shadow-lg shadow-cyan-900/40">
                  {isEditMode ? '更新する' : '登録する'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

const initialFormState: TransferItem = {
  is_checked: false,
  status: '',
  server_name: '',
  alliance_name: '',
  game_account_name: '',
  game_id: '',
  fc: '',
  shield_soldier: '',
  spear_soldier: '',
  bow_soldier: '',
  power_after: '',
  power_before: '',
  transfer_period: '',
  invitation_slot: '',
  alliance_after: '',
  remarks: '',
};

export default function TransferManagementPage() {
  const [items, setItems] = useState<TransferItem[]>([]);
  const [transferOptions, setTransferOptions] = useState<{ label: string }[]>([]);
  const [allianceListRecords, setAllianceListRecords] = useState<AllianceItem[]>([]);
  const [allianceListOptions, setAllianceListOptions] = useState<string[]>([]);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [selectedPeriodFilter, setSelectedPeriodFilter] = useState('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('ALL');
  const [selectedSlotFilter, setSelectedSlotFilter] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAllianceModalOpen, setIsAllianceModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isBulkDeleteConfirming, setIsBulkDeleteConfirming] = useState(false);

  // ヘッダーフィルタの状態管理
  const [activeFilterColumn, setActiveFilterColumn] = useState<string | null>(null);
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({
    server_name: [],
    status: [],
    alliance_name: [],
    fc: [],
    invitation_slot: [],
    alliance_after: [],
    transfer_period: []
  });
  
  const [editingItem, setEditingItem] = useState<TransferItem>(initialFormState);
  const exportTableRef = useRef<HTMLDivElement>(null);
  const [exportTargetPeriod, setExportTargetPeriod] = useState<string | null>(null);
  const [exportTargetStatuses, setExportTargetStatuses] = useState<string[]>([]);
  const [exportTargetSlots, setExportTargetSlots] = useState<string[]>([]);
  const [exportTargetAlliancesAfter, setExportTargetAlliancesAfter] = useState<string[]>([]);

  useEffect(() => {
    fetchData();
    fetchTransferOptions();
    fetchAllianceList();
  }, []);

  const fetchData = async () => {
    const { data, error } = await supabase.from('transfer_management').select('*').order('created_at', { ascending: false });
    if (error) console.error('Error fetching data:', error);
    else setItems(data || []);
  };

  const fetchTransferOptions = async () => {
    const { data, error } = await supabase.from('transfer_options').select('label');
    if (error) {
      console.error('Error fetching options:', error);
    } else {
      const sorted = sortTransferOptions(data || []);
      setTransferOptions(sorted);
    }
  };

  const fetchAllianceList = async () => {
    const { data, error } = await supabase.from('alliance_list').select('*').order('display_order', { ascending: true });
    if (error) console.error('Error fetching alliance list:', error);
    else {
      setAllianceListRecords(data || []);
      setAllianceListOptions((data || []).map(row => row.alliance).filter(Boolean));
    }
  };

  const handleUpdateField = async (id: string, field: keyof TransferItem, value: any) => {
    const { error } = await supabase
      .from('transfer_management')
      .update({ [field]: value === '' ? null : value })
      .eq('id', id);

    if (error) {
      console.error('Update failed:', error);
    } else {
      setItems(items.map(item => item.id === id ? { ...item, [field]: value } : item));
    }
  };

  const handleDeleteItem = async (id: string) => {
    const { error } = await supabase
      .from('transfer_management')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Delete failed:', error);
      alert('削除に失敗しました。');
    } else {
      setItems(items.filter(i => i.id !== id));
      setIsModalOpen(false);
      setEditingItem(initialFormState);
    }
  };

  const handleDeleteCheckedItems = async () => {
    const checkedItems = items.filter(i => i.is_checked && i.id);
    if (checkedItems.length === 0) return;

    if (!isBulkDeleteConfirming) {
      setIsBulkDeleteConfirming(true);
      return;
    }

    const ids = checkedItems.map(i => i.id!);
    const { error } = await supabase
      .from('transfer_management')
      .delete()
      .in('id', ids);

    if (error) {
      console.error('Bulk delete failed:', error);
      alert('一括削除に失敗しました。');
    } else {
      setItems(items.filter(i => !i.is_checked));
    }
    setIsBulkDeleteConfirming(false);
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();

    const hasValues = Object.entries(editingItem).some(([key, val]) => {
      if (key === 'id' || key === 'is_checked') return false;
      return val !== '' && val !== null && val !== undefined;
    });

    if (!hasValues) {
      alert('少なくとも1つの項目を入力してください。');
      return;
    }

    const payload = {
      ...editingItem,
      status: editingItem.status === '' ? null : editingItem.status,
      shield_soldier: editingItem.shield_soldier === '' ? null : editingItem.shield_soldier,
      spear_soldier: editingItem.spear_soldier === '' ? null : editingItem.spear_soldier,
      bow_soldier: editingItem.bow_soldier === '' ? null : editingItem.bow_soldier,
      power_after: editingItem.power_after === '' ? null : editingItem.power_after,
      power_before: editingItem.power_before === '' ? null : editingItem.power_before,
      transfer_period: editingItem.transfer_period === '' ? null : editingItem.transfer_period,
      invitation_slot: editingItem.invitation_slot === '' ? null : editingItem.invitation_slot,
      alliance_after: editingItem.alliance_after === '' ? null : editingItem.alliance_after,
      remarks: editingItem.remarks === '' ? null : editingItem.remarks,
    };

    if (editingItem.id) {
      const { error } = await supabase
        .from('transfer_management')
        .update(payload)
        .eq('id', editingItem.id);

      if (error) {
        console.error('Update failed:', error);
        alert('更新に失敗しました。');
        return;
      }

      setItems(items.map(i => i.id === editingItem.id ? { ...i, ...editingItem } : i));
    } else {
      const { data, error } = await supabase
        .from('transfer_management')
        .insert([payload])
        .select();

      if (error) {
        console.error('Insert failed:', error);
        alert('登録に失敗しました。');
        return;
      }

      if (data) setItems([...data, ...items]);
    }

    setIsModalOpen(false);
    setEditingItem(initialFormState);
  };

  const handleOpenCreateModal = () => {
    let maxTransferPeriod = '';
    if (transferOptions.length > 0) {
      maxTransferPeriod = transferOptions[transferOptions.length - 1].label;
    }
    setEditingItem({
      ...initialFormState,
      transfer_period: maxTransferPeriod
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (item: TransferItem) => {
    setEditingItem({ ...item });
    setIsModalOpen(true);
  };

  const handleRegisterToMembers = async () => {
    const checkedItems = items.filter(i => i.is_checked);
    if (checkedItems.length === 0) {
      alert('メンバーが選択されていません。');
      return;
    }

    let successCount = 0;
    const now = new Date().toISOString();

    for (const item of checkedItems) {
      if (!item.game_id) continue;

      const { data: existingMembers, error: memberFetchErr } = await supabase
        .from('members')
        .select('*')
        .eq('game_id', item.game_id);

      if (!memberFetchErr) {
        const targetServerName = item.server_name ? String(item.server_name) : '';

        if (existingMembers && existingMembers.length > 0) {
          const existingMember = existingMembers[0];
          let updatedState = existingMember.state || '';

          if (targetServerName) {
            const statesArray = updatedState ? updatedState.split(',').map((s: string) => s.trim()) : [];
            if (!statesArray.includes(targetServerName)) {
              statesArray.push(targetServerName);
              updatedState = statesArray.join(',');
            }
          }

          const newValues: Record<string, any> = {
            name: item.game_account_name || null,
            fc_level: item.fc || null,
            shield_soldier: item.shield_soldier || null,
            spear_soldier: item.spear_soldier || null,
            bow_soldier: item.bow_soldier || null,
            current_power: item.power_after || null,
            power_before_migration: item.power_before || null,
            transfer: item.transfer_period || null,
            alliance: item.alliance_after || null,
            note: item.remarks || null,
            status: 'active',
            state: targetServerName || updatedState || null,
          };

          const updatePayload: Record<string, any> = {};
          for (const key of Object.keys(newValues)) {
            if (existingMember[key] !== newValues[key]) {
              updatePayload[key] = newValues[key];
            }
          }

          if (Object.keys(updatePayload).length > 0) {
            updatePayload.updated_at = now;

            const { error: updateErr } = await supabase
              .from('members')
              .update(updatePayload)
              .eq('id', existingMember.id);

            if (!updateErr) {
              successCount++;
            }
          } else {
            successCount++;
          }
        } else {
          const discordId = `no_discord${item.game_id}`;
          const memberPayload = {
            name: item.game_account_name || null,
            game_id: item.game_id,
            fc_level: item.fc || null,
            shield_soldier: item.shield_soldier || null,
            spear_soldier: item.spear_soldier || null,
            bow_soldier: item.bow_soldier || null,
            current_power: item.power_after || null,
            power_before_migration: item.power_before || null,
            transfer: item.transfer_period || null,
            alliance: item.alliance_after || null,
            note: item.remarks || null,
            status: 'active',
            discord_id: discordId,
            state: targetServerName || null,
            updated_at: now,
          };

          const { error: insertErr } = await supabase.from('members').insert([memberPayload]);
          if (!insertErr) {
            successCount++;
          }
        }
      }
    }

    alert(`${successCount}件のメンバー情報をmembersテーブルに反映（新規登録/変更差分上書き）しました。`);
  };

  const handleExecuteExport = async (period: string, statuses: string[], invitationSlots: string[], alliancesAfter: string[]) => {
    setExportTargetPeriod(period);
    setExportTargetStatuses(statuses);
    setExportTargetSlots(invitationSlots);
    setExportTargetAlliancesAfter(alliancesAfter);
    setIsExportModalOpen(false);

    setTimeout(async () => {
      if (!exportTableRef.current) return;
      try {
        const canvas = await html2canvas(exportTableRef.current, {
          backgroundColor: '#0b0f19',
          scale: 2,
          logging: false,
          useCORS: true,
        });
        const image = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = image;
        link.download = `移民リスト_${period}.png`;
        link.click();
      } catch (err) {
        console.error('Failed to export image:', err);
        alert('画像の出力に失敗しました。');
      } finally {
        setExportTargetPeriod(null);
      }
    }, 150);
  };

  const filteredItems = items.filter(item => {
    const keyword = normalizeSearch(searchKeyword);
    const name = normalizeSearch(String(item.game_account_name || ''));
    const gameId = normalizeSearch(String(item.game_id || ''));
    const alliance = normalizeSearch(String(item.alliance_name || ''));
    
    const matchesKeyword = name.includes(keyword) || gameId.includes(keyword) || alliance.includes(keyword);
    const matchesPeriod = selectedPeriodFilter === 'ALL' || item.transfer_period === selectedPeriodFilter;
    const matchesStatus = selectedStatusFilter === 'ALL' || item.status === selectedStatusFilter;
    const matchesSlotFilter = selectedSlotFilter === 'ALL' || item.invitation_slot === selectedSlotFilter;

    const matchesColServer = columnFilters.server_name.length === 0 || columnFilters.server_name.includes(item.server_name || '');
    const matchesColStatus = columnFilters.status.length === 0 || columnFilters.status.includes(item.status || '');
    const matchesColAllianceName = columnFilters.alliance_name.length === 0 || columnFilters.alliance_name.includes(item.alliance_name || '');
    const matchesColFc = columnFilters.fc.length === 0 || columnFilters.fc.includes(item.fc || '');
    const matchesColSlot = columnFilters.invitation_slot.length === 0 || columnFilters.invitation_slot.includes(item.invitation_slot || '');
    const matchesColAllianceAfter = columnFilters.alliance_after.length === 0 || columnFilters.alliance_after.includes(item.alliance_after || '');
    const matchesColPeriod = columnFilters.transfer_period.length === 0 || columnFilters.transfer_period.includes(item.transfer_period || '');

    return matchesKeyword && matchesPeriod && matchesStatus && matchesSlotFilter && matchesColServer && matchesColStatus && matchesColAllianceName && matchesColFc && matchesColSlot && matchesColAllianceAfter && matchesColPeriod;
  });

  // ステータス別人数集計（ステータス以外のすべての検索・絞り込み条件を反映）
  const statusCountsForPeriod = STATUS_OPTIONS.reduce((acc, status) => {
    acc[status] = items.filter(item => {
      const keyword = normalizeSearch(searchKeyword);
      const name = normalizeSearch(String(item.game_account_name || ''));
      const gameId = normalizeSearch(String(item.game_id || ''));
      const alliance = normalizeSearch(String(item.alliance_name || ''));
      
      const matchesKeyword = name.includes(keyword) || gameId.includes(keyword) || alliance.includes(keyword);
      const matchesPeriod = selectedPeriodFilter === 'ALL' || item.transfer_period === selectedPeriodFilter;
      const matchesStatus = selectedStatusFilter === 'ALL' || item.status === selectedStatusFilter;
      const matchesSlotFilter = selectedSlotFilter === 'ALL' || item.invitation_slot === selectedSlotFilter;

      const matchesColServer = columnFilters.server_name.length === 0 || columnFilters.server_name.includes(item.server_name || '');
      const matchesColStatus = columnFilters.status.length === 0 || columnFilters.status.includes(item.status || '');
      const matchesColAllianceName = columnFilters.alliance_name.length === 0 || columnFilters.alliance_name.includes(item.alliance_name || '');
      const matchesColFc = columnFilters.fc.length === 0 || columnFilters.fc.includes(item.fc || '');
      const matchesColSlot = columnFilters.invitation_slot.length === 0 || columnFilters.invitation_slot.includes(item.invitation_slot || '');
      const matchesColAllianceAfter = columnFilters.alliance_after.length === 0 || columnFilters.alliance_after.includes(item.alliance_after || '');
      const matchesColPeriod = columnFilters.transfer_period.length === 0 || columnFilters.transfer_period.includes(item.transfer_period || '');

      return matchesKeyword && matchesPeriod && matchesStatus && matchesSlotFilter && matchesColServer && matchesColStatus && matchesColAllianceName && matchesColFc && matchesColSlot && matchesColAllianceAfter && matchesColPeriod && item.status === status;
    }).length;
    return acc;
  }, {} as Record<string, number>);

  const parsePowerToNumber = (val: string | number | null | undefined): number => {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') return val;
    const str = String(val).trim().toUpperCase();
    let multiplier = 1;
    if (str.endsWith('B')) {
      multiplier = 1_000_000_000;
    } else if (str.endsWith('M')) {
      multiplier = 1_000_000;
    } else if (str.endsWith('K')) {
      multiplier = 1_000;
    }
    const num = parseFloat(str.replace(/[^0-9.]/g, ''));
    return isNaN(num) ? 0 : num * multiplier;
  };

  const exportFilteredItems = exportTargetPeriod
    ? items
        .filter(i => {
          const matchesPeriod = i.transfer_period === exportTargetPeriod;
          const matchesStatus = exportTargetStatuses.includes(i.status);
          const matchesSlot = exportTargetSlots.length === 0 || exportTargetSlots.includes(i.invitation_slot);
          const matchesAllianceAfter = exportTargetAlliancesAfter.length === 0 || exportTargetAlliancesAfter.includes(i.alliance_after);
          return matchesPeriod && matchesStatus && matchesSlot && matchesAllianceAfter;
        })
        .sort((a, b) => {
          const statusAIndex = STATUS_OPTIONS.indexOf(a.status);
          const statusBIndex = STATUS_OPTIONS.indexOf(b.status);
          const orderA = statusAIndex === -1 ? 999 : statusAIndex;
          const orderB = statusBIndex === -1 ? 999 : statusBIndex;
          if (orderA !== orderB) return orderA - orderB;

          const fcAIndex = FC_OPTIONS.indexOf(a.fc);
          const fcBIndex = FC_OPTIONS.indexOf(b.fc);
          const fcOrderA = fcAIndex === -1 ? 999 : fcAIndex;
          const fcOrderB = fcBIndex === -1 ? 999 : fcBIndex;
          if (fcOrderA !== fcOrderB) return fcOrderA - fcOrderB;

          const powerA = parsePowerToNumber(a.power_before);
          const powerB = parsePowerToNumber(b.power_before);
          return powerB - powerA;
        })
    : [];

  const hasCheckedItems = items.some(i => i.is_checked);

  const getUniqueValuesForColumn = (columnKey: string) => {
    const values = new Set<string>();
    items.forEach(i => {
      const val = i[columnKey as keyof TransferItem];
      if (val !== null && val !== undefined && val !== '') {
        values.add(String(val));
      }
    });
    return Array.from(values).sort();
  };

  const toggleColumnFilter = (columnKey: string, val: string) => {
    setColumnFilters(prev => {
      const current = prev[columnKey] || [];
      if (current.includes(val)) {
        return { ...prev, [columnKey]: current.filter(v => v !== val) };
      } else {
        return { ...prev, [columnKey]: [...current, val] };
      }
    });
  };

  const clearColumnFilter = (columnKey: string) => {
    setColumnFilters(prev => ({ ...prev, [columnKey]: [] }));
  };

  // 集計条件ラベルの生成
  const getFilterLabelSummary = () => {
    const labels = [];
    if (selectedPeriodFilter !== 'ALL') labels.push(`時期: ${selectedPeriodFilter}`);
    if (selectedStatusFilter !== 'ALL') labels.push(`ステータス: ${selectedStatusFilter}`);
    if (selectedSlotFilter !== 'ALL') labels.push(`招待枠: ${selectedSlotFilter}`);
    if (labels.length === 0) return 'すべての条件';
    return labels.join(' / ');
  };

  return (
    <div className="min-h-screen bg-[#0b0f19] text-slate-100 p-6 flex flex-col relative" onClick={() => setActiveFilterColumn(null)}>
      <div className="bg-[#151c2c] border border-slate-800 rounded-xl p-6 shadow-xl mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <span>📋</span> 移民管理
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            移民予定メンバーの一覧確認、詳細データの編集、新規追加を行います。
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {hasCheckedItems && (
            <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/30 px-3 py-1.5 rounded-xl">
              {isBulkDeleteConfirming && (
                <span className="text-xs text-rose-300 font-medium">本当に削除してもいいですか？</span>
              )}
              <button
                onClick={handleDeleteCheckedItems}
                className="px-3 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold transition shadow-lg shadow-rose-950 flex items-center gap-1 shrink-0"
              >
                <span>🗑️</span> {isBulkDeleteConfirming ? 'はい、削除する' : '選択した項目を削除'}
              </button>
              {isBulkDeleteConfirming && (
                <button
                  onClick={() => setIsBulkDeleteConfirming(false)}
                  className="text-xs text-slate-400 hover:text-white px-1"
                >
                  取消
                </button>
              )}
            </div>
          )}
          <button
            onClick={handleRegisterToMembers}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-900/40 flex items-center gap-1.5 shrink-0"
          >
            <span>👥</span> 選択したメンバーを登録
          </button>
          <button
            onClick={() => setIsExportModalOpen(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-indigo-950 flex items-center gap-1.5 shrink-0"
          >
            <span>📷</span> 画像Export
          </button>
          <button
            onClick={() => setIsAllianceModalOpen(true)}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition border border-slate-700 flex items-center gap-1.5 shrink-0"
          >
            <span>⚙️</span> 同盟リスト
          </button>
          <button
            onClick={handleOpenCreateModal}
            className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-cyan-900/40 flex items-center gap-1.5 shrink-0"
          >
            <span>＋</span> 新規登録
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 mb-4 items-start sm:items-center justify-between">
        <div className="max-w-md w-full">
          <input
            type="text"
            placeholder="名前、ゲームID、同盟で検索..."
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            className="w-full bg-[#151c2c] border border-slate-700 text-slate-200 text-xs rounded-xl px-4 py-2.5 outline-none focus:border-cyan-500 shadow"
          />
        </div>

        <div className="flex items-center gap-4 flex-wrap text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-400">ステータス:</span>
            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className="bg-[#151c2c] border border-slate-700 text-slate-200 rounded-xl px-3 py-2 outline-none focus:border-cyan-500"
            >
              <option value="ALL">すべて表示</option>
              {STATUS_OPTIONS.map((opt, idx) => (
                <option key={idx} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-400">招待枠:</span>
            <select
              value={selectedSlotFilter}
              onChange={(e) => setSelectedSlotFilter(e.target.value)}
              className="bg-[#151c2c] border border-slate-700 text-slate-200 rounded-xl px-3 py-2 outline-none focus:border-cyan-500"
            >
              <option value="ALL">すべて表示</option>
              {INVITATION_SLOT_OPTIONS.map((opt, idx) => (
                <option key={idx} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-400">移民時期フィルター:</span>
            <select
              value={selectedPeriodFilter}
              onChange={(e) => setSelectedPeriodFilter(e.target.value)}
              className="bg-[#151c2c] border border-slate-700 text-slate-200 rounded-xl px-3 py-2 outline-none focus:border-cyan-500"
            >
              <option value="ALL">すべて表示</option>
              {transferOptions.map((opt, idx) => (
                <option key={idx} value={opt.label}>{opt.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="bg-[#151c2c] border border-slate-800 rounded-xl p-4 mb-4 shadow-xl">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
            <span>📊</span> ステータス別人数集計
            <span className="text-[11px] text-cyan-400 font-normal">
              （適用条件: {getFilterLabelSummary()}）
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
          {STATUS_OPTIONS.map((status) => (
            <div key={status} className="bg-[#0b0f19] border border-slate-800 rounded-lg p-2.5 text-center flex flex-col justify-between">
              <span className={`inline-block border rounded px-1 py-0.5 font-medium text-[10px] truncate mb-1 ${getStatusBadgeStyle(status)}`}>
                {status}
              </span>
              <div className="text-white font-bold text-sm">
                {statusCountsForPeriod[status] || 0} <span className="text-[10px] text-slate-400 font-normal">名</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-[#151c2c] border border-slate-800 rounded-xl shadow-xl overflow-x-auto flex-1 max-h-[70vh]">
        <table className="w-full text-left border-collapse min-w-[1700px] table-fixed">
          <thead>
            <tr className="border-b border-slate-800 bg-[#0b0f19] text-[11px] text-slate-400 sticky top-0 z-30 whitespace-nowrap">
              <th className="p-0 sticky left-0 z-30 bg-[#0b0f19] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.5)] w-[330px]">
                <div className="flex items-center">
                  <div className="p-3 font-semibold text-center w-[50px] shrink-0 border-b border-slate-800">作業</div>
                  <div className="p-3 font-semibold text-center w-[65px] shrink-0 border-b border-slate-800">編集</div>
                  <div className="p-3 font-semibold w-[85px] shrink-0 border-b border-slate-800 flex items-center justify-between">
                    <span>サーバー</span>
                    <button onClick={(e) => { e.stopPropagation(); setActiveFilterColumn(activeFilterColumn === 'server_name' ? null : 'server_name'); }} className="hover:text-cyan-400">🔍</button>
                  </div>
                  <div className="p-3 font-semibold w-[130px] shrink-0 border-b border-slate-800">アカウント名</div>
                </div>
              </th>

              {/* ステータス列ヘッダーフィルタ */}
              <th className="p-3 font-semibold w-[120px] border-b border-slate-800 relative">
                <div className="flex items-center justify-between">
                  <span>ステータス</span>
                  <button onClick={(e) => { e.stopPropagation(); setActiveFilterColumn(activeFilterColumn === 'status' ? null : 'status'); }} className="hover:text-cyan-400">🔍</button>
                </div>
                {activeFilterColumn === 'status' && (
                  <div className="absolute top-full left-0 mt-1 w-48 bg-[#151c2c] border border-slate-700 rounded-xl p-3 shadow-2xl z-50 text-slate-200" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-2 pb-1 border-b border-slate-700 text-[10px]">
                      <span>絞り込み選択</span>
                      <button onClick={() => clearColumnFilter('status')} className="text-cyan-400 hover:underline">クリア</button>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1">
                      {STATUS_OPTIONS.map(val => (
                        <label key={val} className="flex items-center gap-2 cursor-pointer text-xs">
                          <input type="checkbox" checked={columnFilters.status.includes(val)} onChange={() => toggleColumnFilter('status', val)} className="rounded border-slate-700 bg-slate-900 text-cyan-500" />
                          <span className="truncate">{val}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </th>

              {/* 同盟名列ヘッダーフィルタ */}
              <th className="p-3 font-semibold w-[110px] border-b border-slate-800 relative">
                <div className="flex items-center justify-between">
                  <span>同盟名</span>
                  <button onClick={(e) => { e.stopPropagation(); setActiveFilterColumn(activeFilterColumn === 'alliance_name' ? null : 'alliance_name'); }} className="hover:text-cyan-400">🔍</button>
                </div>
                {activeFilterColumn === 'alliance_name' && (
                  <div className="absolute top-full left-0 mt-1 w-48 bg-[#151c2c] border border-slate-700 rounded-xl p-3 shadow-2xl z-50 text-slate-200" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-2 pb-1 border-b border-slate-700 text-[10px]">
                      <span>絞り込み選択</span>
                      <button onClick={() => clearColumnFilter('alliance_name')} className="text-cyan-400 hover:underline">クリア</button>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1">
                      {getUniqueValuesForColumn('alliance_name').map(val => (
                        <label key={val} className="flex items-center gap-2 cursor-pointer text-xs">
                          <input type="checkbox" checked={columnFilters.alliance_name.includes(val)} onChange={() => toggleColumnFilter('alliance_name', val)} className="rounded border-slate-700 bg-slate-900 text-cyan-500" />
                          <span className="truncate">{val}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </th>

              <th className="p-3 font-semibold w-[110px] border-b border-slate-800">ゲームID</th>

              {/* FC列ヘッダーフィルタ */}
              <th className="p-3 font-semibold w-[120px] border-b border-slate-800 relative">
                <div className="flex items-center justify-between">
                  <span>FC</span>
                  <button onClick={(e) => { e.stopPropagation(); setActiveFilterColumn(activeFilterColumn === 'fc' ? null : 'fc'); }} className="hover:text-cyan-400">🔍</button>
                </div>
                {activeFilterColumn === 'fc' && (
                  <div className="absolute top-full left-0 mt-1 w-48 bg-[#151c2c] border border-slate-700 rounded-xl p-3 shadow-2xl z-50 text-slate-200" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-2 pb-1 border-b border-slate-700 text-[10px]">
                      <span>絞り込み選択</span>
                      <button onClick={() => clearColumnFilter('fc')} className="text-cyan-400 hover:underline">クリア</button>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1">
                      {FC_OPTIONS.map(val => (
                        <label key={val} className="flex items-center gap-2 cursor-pointer text-xs">
                          <input type="checkbox" checked={columnFilters.fc.includes(val)} onChange={() => toggleColumnFilter('fc', val)} className="rounded border-slate-700 bg-slate-900 text-cyan-500" />
                          <span className="truncate">{val}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </th>

              <th className="p-3 font-semibold w-[110px] border-b border-slate-800">盾兵</th>
              <th className="p-3 font-semibold w-[110px] border-b border-slate-800">槍兵</th>
              <th className="p-3 font-semibold w-[110px] border-b border-slate-800">弓兵</th>
              <th className="p-3 font-semibold w-[110px] border-b border-slate-800">総力(後)</th>
              <th className="p-3 font-semibold w-[110px] border-b border-slate-800">総力(前)</th>

              {/* 移民時期列ヘッダーフィルタ */}
              <th className="p-3 font-semibold w-[120px] border-b border-slate-800 relative">
                <div className="flex items-center justify-between">
                  <span>移民時期</span>
                  <button onClick={(e) => { e.stopPropagation(); setActiveFilterColumn(activeFilterColumn === 'transfer_period' ? null : 'transfer_period'); }} className="hover:text-cyan-400">🔍</button>
                </div>
                {activeFilterColumn === 'transfer_period' && (
                  <div className="absolute top-full left-0 mt-1 w-48 bg-[#151c2c] border border-slate-700 rounded-xl p-3 shadow-2xl z-50 text-slate-200" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-2 pb-1 border-b border-slate-700 text-[10px]">
                      <span>絞り込み選択</span>
                      <button onClick={() => clearColumnFilter('transfer_period')} className="text-cyan-400 hover:underline">クリア</button>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1">
                      {transferOptions.map(opt => (
                        <label key={opt.label} className="flex items-center gap-2 cursor-pointer text-xs">
                          <input type="checkbox" checked={columnFilters.transfer_period.includes(opt.label)} onChange={() => toggleColumnFilter('transfer_period', opt.label)} className="rounded border-slate-700 bg-slate-900 text-cyan-500" />
                          <span className="truncate">{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </th>

              {/* 招待枠列ヘッダーフィルタ */}
              <th className="p-3 font-semibold w-[90px] border-b border-slate-800 relative">
                <div className="flex items-center justify-between">
                  <span>招待枠</span>
                  <button onClick={(e) => { e.stopPropagation(); setActiveFilterColumn(activeFilterColumn === 'invitation_slot' ? null : 'invitation_slot'); }} className="hover:text-cyan-400">🔍</button>
                </div>
                {activeFilterColumn === 'invitation_slot' && (
                  <div className="absolute top-full left-0 mt-1 w-48 bg-[#151c2c] border border-slate-700 rounded-xl p-3 shadow-2xl z-50 text-slate-200" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-2 pb-1 border-b border-slate-700 text-[10px]">
                      <span>絞り込み選択</span>
                      <button onClick={() => clearColumnFilter('invitation_slot')} className="text-cyan-400 hover:underline">クリア</button>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1">
                      {INVITATION_SLOT_OPTIONS.map(val => (
                        <label key={val} className="flex items-center gap-2 cursor-pointer text-xs">
                          <input type="checkbox" checked={columnFilters.invitation_slot.includes(val)} onChange={() => toggleColumnFilter('invitation_slot', val)} className="rounded border-slate-700 bg-slate-900 text-cyan-500" />
                          <span className="truncate">{val}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </th>

              {/* 同盟(移民後)列ヘッダーフィルタ */}
              <th className="p-3 font-semibold w-[120px] border-b border-slate-800 relative">
                <div className="flex items-center justify-between">
                  <span>同盟(移民後)</span>
                  <button onClick={(e) => { e.stopPropagation(); setActiveFilterColumn(activeFilterColumn === 'alliance_after' ? null : 'alliance_after'); }} className="hover:text-cyan-400">🔍</button>
                </div>
                {activeFilterColumn === 'alliance_after' && (
                  <div className="absolute top-full left-0 mt-1 w-48 bg-[#151c2c] border border-slate-700 rounded-xl p-3 shadow-2xl z-50 text-slate-200" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-2 pb-1 border-b border-slate-700 text-[10px]">
                      <span>絞り込み選択</span>
                      <button onClick={() => clearColumnFilter('alliance_after')} className="text-cyan-400 hover:underline">クリア</button>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1">
                      {allianceListOptions.map(val => (
                        <label key={val} className="flex items-center gap-2 cursor-pointer text-xs">
                          <input type="checkbox" checked={columnFilters.alliance_after.includes(val)} onChange={() => toggleColumnFilter('alliance_after', val)} className="rounded border-slate-700 bg-slate-900 text-cyan-500" />
                          <span className="truncate">{val}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </th>

              <th className="p-3 font-semibold w-[180px] border-b border-slate-800">備考</th>
            </tr>
          </thead>
          <tbody className="text-xs whitespace-nowrap">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={14} className="text-center py-12 text-slate-500">
                  データがありません
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => (
                <tr key={item.id} className="hover:bg-slate-800/30 transition group">
                  <td className="p-0 sticky left-0 z-20 bg-[#151c2c] group-hover:bg-[#1a2338] transition shadow-[2px_0_5px_-2px_rgba(0,0,0,0.5)] border-b border-slate-800/60 w-[330px]">
                    <div className="flex items-center">
                      <div className="p-3 text-center w-[50px] shrink-0">
                        <input
                          type="checkbox"
                          checked={item.is_checked}
                          onChange={(e) => handleUpdateField(item.id!, 'is_checked', e.target.checked)}
                          className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-0 cursor-pointer"
                        />
                      </div>
                      <div className="p-3 text-center w-[65px] shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(item)}
                          className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-bold transition text-[11px] shadow-sm shadow-cyan-950 whitespace-nowrap"
                        >
                          編集
                        </button>
                      </div>
                      <div className="p-3 text-slate-300 w-[85px] shrink-0 truncate">
                        {item.server_name || '-'}
                      </div>
                      <div className="p-3 font-bold text-white w-[130px] shrink-0 truncate">
                        {item.game_account_name || '-'}
                      </div>
                    </div>
                  </td>

                  <td className="p-3 w-[120px] shrink-0 border-b border-slate-800/60">
                    <span className={`inline-block border rounded-md px-1.5 py-0.5 font-medium text-[10px] text-center w-full truncate ${getStatusBadgeStyle(item.status)}`}>
                      {item.status || '-'}
                    </span>
                  </td>

                  <td className="p-3 text-slate-300 w-[110px] truncate border-b border-slate-800/60">
                    {item.alliance_name || '-'}
                  </td>

                  <td className="p-3 font-mono text-slate-400 w-[110px] truncate border-b border-slate-800/60">
                    {item.game_id || '-'}
                  </td>

                  <td className="p-3 text-slate-200 w-[120px] truncate border-b border-slate-800/60">
                    {item.fc || '-'}
                  </td>

                  <td className="p-3 text-slate-200 w-[110px] truncate border-b border-slate-800/60">
                    {item.shield_soldier || '-'}
                  </td>

                  <td className="p-3 text-slate-200 w-[110px] truncate border-b border-slate-800/60">
                    {item.spear_soldier || '-'}
                  </td>

                  <td className="p-3 text-slate-200 w-[110px] truncate border-b border-slate-800/60">
                    {item.bow_soldier || '-'}
                  </td>

                  <td className="p-3 text-slate-300 w-[110px] truncate border-b border-slate-800/60">
                    {item.power_after || '-'}
                  </td>

                  <td className="p-3 text-slate-300 w-[110px] truncate border-b border-slate-800/60">
                    {item.power_before || '-'}
                  </td>

                  <td className="p-3 text-slate-200 w-[120px] truncate border-b border-slate-800/60">
                    {item.transfer_period || '-'}
                  </td>

                  <td className="p-3 text-slate-200 w-[90px] truncate border-b border-slate-800/60">
                    {item.invitation_slot || '-'}
                  </td>

                  <td className="p-3 text-slate-200 w-[120px] truncate border-b border-slate-800/60">
                    {item.alliance_after || '-'}
                  </td>

                  <td className="p-3 text-slate-300 w-[180px] truncate border-b border-slate-800/60">
                    {item.remarks || '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {exportTargetPeriod && (
        <div className="absolute -top-[9999px] left-0 pointer-events-none">
          <div ref={exportTableRef} style={{ backgroundColor: '#0b0f19', color: '#f8fafc', padding: '24px', width: '1600px' }}>
            <div style={{ marginBottom: '16px' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 'bold', color: '#ffffff', margin: 0 }}>📋 移民予定リスト</h2>
              <p style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px' }}>
                移民時期: {exportTargetPeriod}
              </p>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #1e293b', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: '#151c2c', color: '#94a3b8', fontSize: '11px', borderBottom: '1px solid #1e293b' }}>
                  <th style={{ padding: '12px', textAlign: 'left' }}>サーバー</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>アカウント名</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>ステータス</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>同盟名</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>ゲームID</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>FC</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>盾兵</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>槍兵</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>弓兵</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>総力(後)</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>総力(前)</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>招待枠</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>同盟(移民後)</th>
                  <th style={{ padding: '12px', textAlign: 'left' }}>備考</th>
                </tr>
              </thead>
              <tbody>
                {exportFilteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={14} style={{ textAlign: 'center', padding: '24px', color: '#64748b', backgroundColor: '#0b0f19' }}>
                      該当するデータがありません
                    </td>
                  </tr>
                ) : (
                  exportFilteredItems.map((item, idx) => {
                    let badgeBg = '#1e293b';
                    let badgeColor = '#94a3b8';
                    let badgeBorder = '#334155';
                    if (item.status === '問い合わせ') {
                      badgeBg = 'rgba(245, 158, 11, 0.1)';
                      badgeColor = '#fbbf24';
                      badgeBorder = 'rgba(245, 158, 11, 0.3)';
                    } else if (item.status === '移民検討中') {
                      badgeBg = 'rgba(59, 130, 246, 0.1)';
                      badgeColor = '#60a5fa';
                      badgeBorder = 'rgba(59, 130, 246, 0.3)';
                    } else if (item.status === '移民確定') {
                      badgeBg = 'rgba(16, 185, 129, 0.1)';
                      badgeColor = '#34d399';
                      badgeBorder = 'rgba(16, 185, 129, 0.3)';
                    } else if (item.status === '招待(余り分)') {
                      badgeBg = 'rgba(20, 184, 166, 0.1)';
                      badgeColor = '#2dd4bf';
                      badgeBorder = 'rgba(20, 184, 166, 0.3)';
                    } else if (item.status === '招待状送付済み') {
                      badgeBg = 'rgba(168, 85, 247, 0.1)';
                      badgeColor = '#c084fc';
                      badgeBorder = 'rgba(168, 85, 247, 0.3)';
                    } else if (item.status === '移民完了') {
                      badgeBg = 'rgba(51, 65, 85, 0.3)';
                      badgeColor = '#94a3b8';
                      badgeBorder = 'rgba(71, 85, 105, 0.3)';
                    } else if (item.status === 'キャンセル') {
                      badgeBg = 'rgba(244, 63, 94, 0.1)';
                      badgeColor = '#fb7185';
                      badgeBorder = 'rgba(244, 63, 94, 0.3)';
                    }

                    return (
                      <tr key={idx} style={{ backgroundColor: '#0b0f19', borderBottom: '1px solid #1e293b' }}>
                        <td style={{ padding: '12px', color: '#cbd5e1' }}>{item.server_name || '-'}</td>
                        <td style={{ padding: '12px', fontWeight: 'bold', color: '#ffffff' }}>{item.game_account_name || '-'}</td>
                        <td style={{ padding: '12px' }}>
                          <span style={{
                            display: 'inline-block',
                            backgroundColor: badgeBg,
                            color: badgeColor,
                            border: `1px solid ${badgeBorder}`,
                            borderRadius: '6px',
                            padding: '1px 8px 7px 8px',
                            fontSize: '10px',
                            fontWeight: 500,
                            textAlign: 'center',
                            whiteSpace: 'nowrap',
                          }}>
                            {item.status || '-'}
                          </span>
                        </td>
                        <td style={{ padding: '12px', color: '#cbd5e1' }}>{item.alliance_name || '-'}</td>
                        <td style={{ padding: '12px', fontFamily: 'monospace', color: '#94a3b8' }}>{item.game_id || '-'}</td>
                        <td style={{ padding: '12px', color: '#e2e8f0' }}>{item.fc || '-'}</td>
                        <td style={{ padding: '12px', color: '#e2e8f0' }}>{item.shield_soldier || '-'}</td>
                        <td style={{ padding: '12px', color: '#e2e8f0' }}>{item.spear_soldier || '-'}</td>
                        <td style={{ padding: '12px', color: '#e2e8f0' }}>{item.bow_soldier || '-'}</td>
                        <td style={{ padding: '12px', color: '#cbd5e1' }}>{item.power_after || '-'}</td>
                        <td style={{ padding: '12px', color: '#cbd5e1' }}>{item.power_before || '-'}</td>
                        <td style={{ padding: '12px', color: '#e2e8f0' }}>{item.invitation_slot || '-'}</td>
                        <td style={{ padding: '12px', color: '#e2e8f0' }}>{item.alliance_after || '-'}</td>
                        <td style={{ padding: '12px', color: '#cbd5e1' }}>{item.remarks || '-'}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <MemberModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSubmitModal}
        onDelete={editingItem.id ? () => handleDeleteItem(editingItem.id!) : undefined}
        item={editingItem}
        setItem={setEditingItem}
        transferOptions={transferOptions}
        allianceListOptions={allianceListOptions}
        isEditMode={!!editingItem.id}
      />

      <AllianceListModal
        isOpen={isAllianceModalOpen}
        onClose={() => setIsAllianceModalOpen(false)}
        allianceItems={allianceListRecords}
        onRefresh={fetchAllianceList}
      />

      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        transferOptions={transferOptions}
        allianceListOptions={allianceListOptions}
        onExport={handleExecuteExport}
      />
    </div>
  );
}