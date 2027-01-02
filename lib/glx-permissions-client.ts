'use client';
export async function getPermissions(action: 'profiles' | 'matrix') {
  const res = await fetch('/api/glx-permissions?action=' + action, { cache: 'no-store' });
  const result = await res.json();
  if (!res.ok || result.status !== 'ok') throw new Error('権限の取得に失敗しました。アクセス権限または接続状況を確認してください。');
  return result;
}
export async function updatePermissions(action: 'update_roles' | 'update_page', data: Record<string, unknown>) {
  const res = await fetch('/api/glx-permissions', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
    body: JSON.stringify({ action, data })
  });
  const result = await res.json();
  if (!res.ok || result.status !== 'ok') throw new Error(
    result.status === 'forbidden' ? 'この権限は変更できません。' :
    result.status === 'conflict' ? '登録内容が変わりました。最新の情報で再確認してください。' :
    '権限の保存に失敗しました。');
  return result;
}
