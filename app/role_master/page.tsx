// app/role_master/page.tsx
'use client';

import { useState, useEffect } from 'react';
import { getPermissions, updatePermissions } from '@/lib/glx-permissions-client';

interface RoleItem {
  web_role: string;
  role_name: string;
}

interface PageItem {
  path: string;
  page_name: string;
  display_order: number | null;
}

interface PermissionItem {
  web_role: string;
  path: string;
}

function RoleMasterContent() {
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [isMaster, setIsMaster] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const fetchData = async () => {
    try {
      setError('');
      const result = await getPermissions('matrix');
      setRoles(result.roles);
      setPages(result.pages);
      setPermissions(result.permissions);
      setIsMaster(true);
    } catch (err) {
      setIsMaster(false);
      setError(err instanceof Error ? err.message : 'データ取得エラー');
    } finally { setLoading(false); }
  };

  useEffect(() => { void fetchData(); }, []);

  const handleToggle = async (web_role: string, path: string, currentHasAccess: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await updatePermissions('update_page', { web_role, path, expected:currentHasAccess, enabled:!currentHasAccess });
    } catch (err) { alert(err instanceof Error ? err.message : '変更の保存に失敗しました。'); }
    finally { await fetchData(); setBusy(false); }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0b0f19] text-slate-100 flex items-center justify-center">
        <p className="text-sm text-slate-400">権限を確認中...</p>
      </div>
    );
  }

  if (!isMaster) {
    return (
      <div className="min-h-screen bg-[#0b0f19] text-slate-100 flex flex-col items-center justify-center p-4">
        <div className="bg-[#151c2c] border border-red-500/30 p-8 rounded-2xl text-center space-y-3">
          <h1 className="text-xl font-bold text-red-400">⛔ アクセス権限がありません</h1>
          <p className="text-sm text-slate-400">{error || 'この画面は最高権限を持つユーザーのみ閲覧できます。'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0b0f19] text-slate-100 font-sans flex flex-col">
      <main className="flex-1 max-w-[1400px] mx-auto p-6 w-full space-y-6 flex flex-col">
        <div className="bg-[#151c2c] border border-slate-800 rounded-xl p-6 shadow-xl shrink-0">
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">⚙️ ロール別ページアクセス権限設定</h1>
          <p className="text-sm text-slate-400 mt-1">ロールごとにどの機能・ページにアクセスできるかを設定できます。</p>
        </div>

        {/* スクロール可能なテーブルコンテナ（ヘッダー固定） */}
        <div className="flex-1 overflow-y-auto max-h-[calc(100vh-250px)] border border-slate-800 rounded-xl bg-[#151c2c] shadow-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#1e293b] text-slate-300 uppercase sticky top-0 z-10 border-b border-slate-800 shadow-md">
              <tr>
                <th className="p-3.5 bg-[#1e293b]">機能 / パスグループ</th>
                {roles.map((r) => (
                  <th key={r.web_role} className="p-3.5 text-center font-mono text-cyan-400 bg-[#1e293b]">
                    {r.role_name}<br />
                    <span className="text-[10px] text-slate-500">({r.web_role})</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {pages.map((page) => (
                <tr key={page.path} className="hover:bg-slate-800/50 transition">
                  <td className="p-3.5">
                    <div className="font-medium text-white">{page.page_name}</div>
                    <div className="font-mono text-slate-500 text-[10px]">{page.path}</div>
                  </td>
                  {roles.map((r) => {
                    const roleKey = r.web_role;
                    const hasAccess = permissions.some((p) => p.web_role === roleKey && (p.path === '*' || p.path === page.path));
                    
                    const isMasterRole = roleKey === 'master';
                    const isAdminRole = roleKey === 'admin';
                    
                    // ② ホーム、アンケート回答（全ロールでチェック入り・編集不可）
                    const isAlwaysAllowedPage =
                      page.path === '/' ||
                      page.path === '/answer' || page.path === '/surveys/answer' ||
                      page.page_name === 'ホーム' ||
                      page.page_name === 'アンケート回答';

                    // ③ Web権限（マスター、管理人のみチェック入り・全ユーザー編集不可）
                    const isWebRolePage =
                      page.path === '/roles' ||
                      page.page_name === 'Web権限';

                    // ④ ページアクセス権限（マスターのみチェック入り・全ユーザー編集不可）
                    const isRoleMasterPage =
                      page.path === '/role_master' ||
                      page.page_name === 'ページアクセス権限';

                    // 固定行以外はマスターが編集可能
                    let isChecked = hasAccess;
                    let isDisabled = false;

                    if (isMasterRole) {
                      isChecked = true;
                      isDisabled = true;
                    } else if (isAlwaysAllowedPage) {
                      isChecked = true;
                      isDisabled = true;
                    } else if (isWebRolePage) {
                      isChecked = isAdminRole;
                      isDisabled = true;
                    } else if (isRoleMasterPage) {
                      isChecked = false;
                      isDisabled = true;
                    }

                    return (
                      <td key={roleKey} className="p-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={isDisabled || busy || permissions.some(p => p.web_role === roleKey && p.path === '*')}
                          onChange={() => handleToggle(roleKey, page.path, hasAccess)}
                          className="w-4 h-4 accent-cyan-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

export default RoleMasterContent;