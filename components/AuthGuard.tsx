// @ts-nocheck
// components/AuthGuard.tsx
'use client';

import { useState, useEffect, ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { authGet, authPost, logout } from '@/lib/glx-auth-client';
import Navigation from '@/components/Navigation';

export default function AuthGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [loading, setLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);
  const [activeRoles, setActiveRoles] = useState<string[]>(['member']);
  const [userRoleForNav, setUserRoleForNav] = useState('member');
  const [allowedPaths, setAllowedPaths] = useState<string[]>([]);

  // 言語切替用のステート
  const [lang, setLang] = useState<'ja' | 'en'>('ja');

  // ヘルプモーダルの開閉ステート
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const [gameIdInput, setGameIdInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // 初期ロード時や言語変更イベントの同期
  useEffect(() => {
    const savedLang = localStorage.getItem('preferred_lang') as 'ja' | 'en';
    if (savedLang) {
      setLang(savedLang);
    }

    const handleLangChange = () => {
      const currentLang = localStorage.getItem('preferred_lang') as 'ja' | 'en';
      if (currentLang) setLang(currentLang);
    };

    window.addEventListener('preferred_lang_changed', handleLangChange);
    return () => {
      window.removeEventListener('preferred_lang_changed', handleLangChange);
    };
  }, []);

  const changeLang = (newLang: 'ja' | 'en') => {
    localStorage.setItem('preferred_lang', newLang);
    setLang(newLang);
    window.dispatchEvent(new Event('preferred_lang_changed'));
  };

  // 翻訳ヘルパー関数
  const t = (jaText: string, enText: string) => {
    return lang === 'en' ? enText : jaText;
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setHasPermission(false);
    if (pathname === '/login' || pathname.startsWith('/login/') || pathname === '/gen' || pathname.startsWith('/gen/')) {
      window.location.replace('/');
      return;
    }
    if (new URLSearchParams(window.location.search).get('auth_error') === 'discord') {
      setErrorMsg('Discordログインに失敗しました。ゲームIDでもお試しください。 / Discord login failed.');
      window.history.replaceState(null, '', pathname);
    }
    async function check() {
      try {
        const result = await authGet('session');
        if (!alive) return;
        if (result.status !== 'ok') {
          localStorage.removeItem('logged_in_game_id');
          setIsLoggedIn(false);
          if (result.status === 'error') setErrorMsg('認証を確認できません。 / Authentication unavailable.');
          return;
        }
        const p = result.profile;
        const roles = p.roles || ['member'];
        const paths = p.allowed_paths || [];
        // Compatibility display value only. Server never trusts this.
        localStorage.setItem('logged_in_game_id', p.game_id);
        setActiveRoles(roles);
        setUserRoleForNav(roles.find(r => r !== 'member') || 'member');
        setAllowedPaths(paths);
        setIsLoggedIn(true);
        setHasPermission(paths.some(p => p === '*' || p === pathname || (p !== '/' && pathname.startsWith(p + '/'))));
      } catch {
        if (alive) {
          setIsLoggedIn(false);
          setErrorMsg('認証を確認できません。 / Authentication unavailable.');
        }
      } finally {
        if (alive) setLoading(false);
      }
    }
    void check();
    return () => { alive = false; };
  }, [pathname]);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const result = await authPost('login', { game_id: gameIdInput.trim(), password: passwordInput });
      if (result.status === 'ok') {
        setPasswordInput('');
        window.location.replace('/');
        return;
      }
      setErrorMsg(result.status === 'rate_limited'
        ? t('試行回数が上限に達しました。15分ほど待ってからお試しください。', 'Too many attempts. Try again in about 15 minutes.')
        : result.status === 'error' ? t('認証サービスに接続できません。','Authentication service unavailable.')
        : t('ゲームIDまたはパスワードが違うか、利用できないアカウントです。', 'Invalid credentials or unavailable account.'));
    } catch {
      setErrorMsg(t('ログインに失敗しました。','Login failed.'));
    } finally {
      setSubmitting(false);
    }
  };
  const handleDiscordLogin = () => { window.location.assign('/api/glx-auth/discord/start'); };
  const handleLogout = async () => {
    try { await logout(); } catch { alert(t('ログアウトできませんでした。再試行してください。', 'Logout failed. Please retry.')); }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0b0f19] text-slate-100 flex items-center justify-center">
        <p className="text-sm text-slate-400">
          {t('認証情報を確認中...', 'Checking authentication data...')}
        </p>
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-[#0b0f19] text-slate-100 flex items-center justify-center p-4 relative">
        {/* 右上の言語切替スイッチ */}
        <div className="absolute top-6 right-6">
          <div className="flex bg-[#151c2c] border border-slate-800 rounded-xl p-1 shadow">
            <button
              onClick={() => changeLang('ja')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                lang === 'ja'
                  ? 'bg-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              日本語
            </button>
            <button
              onClick={() => changeLang('en')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                lang === 'en'
                  ? 'bg-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              English
            </button>
          </div>
        </div>

        {/* 画面の右下に固定配置する「？」ボタン */}
        <button
          onClick={() => setIsHelpOpen(true)}
          className="fixed bottom-6 right-6 z-50 w-12 h-12 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white rounded-full flex items-center justify-center font-bold text-lg shadow-xl transition cursor-pointer"
          title={t('ログイン方法ヘルプ', 'Login Help')}
        >
          ?
        </button>

        <div className="bg-[#151c2c] border border-slate-800 rounded-2xl w-full max-w-md p-8 shadow-2xl space-y-6">
          <h1 className="text-xl font-bold text-center text-white">
            {t('ログイン', 'Login')}
          </h1>

          {errorMsg && (
            <div className="bg-rose-500/25 border border-rose-500/50 text-rose-300 p-3 rounded-lg text-xs break-all">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {t('ゲームID', 'Game ID')}
              </label>
              <input
                type="text"
                required
                value={gameIdInput}
                onChange={(e) => setGameIdInput(e.target.value)}
                className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-cyan-500"
                placeholder={t('ゲームIDを入力', 'Enter Game ID')}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {t('パスワード', 'Password')}
              </label>
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full bg-[#0b0f19] border border-slate-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-cyan-500"
                placeholder={t('パスワードを入力', 'Enter Password')}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg font-medium text-sm transition shadow disabled:opacity-50 cursor-pointer"
            >
              {submitting ? t('ログイン中...', 'Logging in...') : t('ログイン', 'Login')}
            </button>
          </form>

          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-700"></div>
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-[#151c2c] px-2 text-slate-500">
                {t('または', 'or')}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDiscordLogin}
            className="w-full py-3 bg-[#5865F2] hover:bg-[#4752C4] text-white rounded-lg font-medium text-sm transition shadow flex items-center justify-center gap-2 cursor-pointer"
          >
            {t('Discordでログイン', 'Login with Discord')}
          </button>
        </div>

        {/* ログイン方法説明のオーバーレイ（モーダル） */}
        {isHelpOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-[#151c2c] border border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto text-left relative">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>❓</span> {t('ログイン方法の説明', 'How to Login')}
                </h2>
                <button
                  onClick={() => setIsHelpOpen(false)}
                  className="text-slate-400 hover:text-white text-sm font-bold px-2 py-1 bg-slate-800 rounded-lg transition cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-6 text-sm text-slate-300">
                {/* ①ゲームID、パスワードでログイン */}
                <div className="space-y-3 bg-[#0b0f19] p-4 rounded-xl border border-slate-800">
                  <h3 className="font-bold text-cyan-400 text-base">
                    {t('①ゲームID、パスワードでログイン', '1. Login with Game ID & Password')}
                  </h3>
                  <p className="text-xs text-slate-400">
                    <strong className="text-slate-200">{t('ゲームID：', 'Game ID: ')}</strong>
                    {t('ホワイトアウトサバイバルのゲームID', 'Your Whiteout Survival Game ID')}
                  </p>

                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <p className="font-semibold text-xs text-slate-200">
                      {t('パスワードの確認方法', 'How to check your password:')}
                    </p>
                    <ol className="list-decimal list-inside space-y-2 text-xs text-slate-300">
                      <li>
                        {t(
                          'GLX Discordサーバーの「ログイン(login)」のスレッドで /login-info のコマンドを入力',
                          'In the "login" thread on the GLX Discord server, type the /login-info command.'
                        )}
                        {/* 画像1の表示（public/images/login1.png または public/login1.png に合わせて指定） */}
                        
                      </li>
                      <li>
                        {t(
                          '配布用パスワードがある場合は確認できます。ない場合は必要なときだけ再発行してください。',
                          'If a distribution password is available, you can view it. Reissue only if necessary.'
                        )}
                        {/* 画像2の表示 */}
                        
                      </li>
                      <li>
                        {t(
                          '上記でもログインできなかった場合は同盟のR4以上に問い合わせしてください',
                          'If you still cannot log in, please contact an R4 or higher member of your alliance.'
                        )}
                      </li>
                    </ol>
                  </div>
                </div>

                {/* ②Discord接続でログイン */}
                <div className="space-y-3 bg-[#0b0f19] p-4 rounded-xl border border-slate-800">
                  <h3 className="font-bold text-indigo-400 text-base">
                    {t('②Discord接続でログイン', '2. Login with Discord')}
                  </h3>
                  <ol className="list-decimal list-inside space-y-2 text-xs text-slate-300">
                    <li>{t('Discordでログインを押す', 'Click "Login with Discord"')}</li>
                    <li>{t('Discordのログイン画面が表示されたらメールアドレス、パスワードやQRログイン等でログイン', 'When the Discord login screen appears, log in using your email/password or QR code.')}</li>
                    <li>
                      {t('スクロールを続けて認証', 'Scroll down and authorize')}
                      {/* 画像3の表示 */}
                      
                    </li>
                    <li>{t('元のWebページに戻るとログインができています', 'Return to the original web page to complete login.')}</li>
                    <li>{t('Discordのログインができない場合は①ゲームID、パスワードでログインを試してください', 'If Discord login is not available, please try method 1 (Game ID & Password).')}</li>
                  </ol>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-800">
                <button
                  onClick={() => setIsHelpOpen(false)}
                  className="px-5 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold transition shadow cursor-pointer"
                >
                  {t('閉じる', 'Close')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!hasPermission) {
    return (
      <div className="min-h-screen bg-[#0b0f19] text-slate-100 flex items-center justify-center p-4 relative">
        {/* 右上の言語切替スイッチ */}
        <div className="absolute top-6 right-6">
          <div className="flex bg-[#151c2c] border border-slate-800 rounded-xl p-1 shadow">
            <button
              onClick={() => changeLang('ja')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                lang === 'ja'
                  ? 'bg-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              日本語
            </button>
            <button
              onClick={() => changeLang('en')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                lang === 'en'
                  ? 'bg-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              English
            </button>
          </div>
        </div>

        <div className="bg-[#151c2c] border border-slate-800 rounded-2xl w-full max-w-md p-8 text-center space-y-4 shadow-2xl">
          <h1 className="text-xl font-bold text-rose-400">
            {t('アクセス権限がありません', 'Access Denied')}
          </h1>
          <p className="text-sm text-slate-400">
            {t(
              'このページを閲覧する権限がないか、ロールの設定を確認してください。',
              'You do not have permission to view this page, or please check your role settings.'
            )}
          </p>
          <button
            onClick={handleLogout}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-sm transition cursor-pointer"
          >
            {t('ログイン画面へ戻る', 'Back to Login')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 w-full min-h-screen">
      <Navigation userRoles={activeRoles} userRole={userRoleForNav} allowedPaths={allowedPaths} />
      {pathname === '/' || pathname === '/login-check' || pathname === '/2480' || (pathname === '/roles' && (activeRoles.includes('master') || activeRoles.includes('admin'))) || (pathname === '/role_master' && activeRoles.includes('master')) || pathname === '/members' || (pathname === '/transfer' && activeRoles.includes('master')) ? children :
        <section className="m-6 rounded-xl border border-slate-700 bg-[#151c2c] text-slate-100 p-6">
          <h1 className="text-lg font-bold">{t('メンテナンス中', 'Under maintenance')}</h1>
          <p className="mt-2 text-sm text-slate-400">{t('認証方式の移行中です。この機能はまだ利用できません。','Authentication migration is in progress. This feature is temporarily unavailable.')}</p>
          <a href="/" className="mt-4 inline-block text-cyan-400">{t('ホームに戻る','Return home')}</a>
        </section>}
    </div>
  );
}