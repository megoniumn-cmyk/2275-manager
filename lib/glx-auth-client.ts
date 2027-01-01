'use client';
export async function authGet(action: string) {
  const response = await fetch('/api/glx-auth/' + action, { cache: 'no-store' });
  return response.json();
}
export async function authPost(action: string, body: Record<string, unknown> = {}) {
  const response = await fetch('/api/glx-auth/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  return response.json();
}
export async function logout() {
  const result = await authPost('logout');
  if (result.status !== 'ok') throw new Error('logout');
  localStorage.removeItem('logged_in_game_id');
  localStorage.removeItem('redirect_after_login');
  window.location.replace('/');
}
