'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { authGet } from '@/lib/glx-auth-client';
export default function HomePage() {
  const [profile, setProfile] = useState<any>(null);
  const [pages, setPages] = useState<{ path: string; page_name: string; note?: string; manage: boolean }[]>([]);
  const [lang,setLang] = useState('ja');
  const [error,setError] = useState(false);
  useEffect(() => {
    setLang(localStorage.getItem('preferred_lang') || 'ja');
    Promise.all([authGet('session'),authGet('pages')]).then(([s,p]) => {
      if (s.status !== 'ok' || p.status !== 'ok') { setError(true); return; }
      setProfile(s.profile); setPages(p.pages);
    }).catch(()=>setError(true));
  }, []);
  const t = (ja: string,en: string) => lang === 'en' ? en : ja;
  const setLanguage = (value: string) => { localStorage.setItem('preferred_lang',value); setLang(value); window.dispatchEvent(new Event('preferred_lang_changed')); };
  return <div className="min-h-screen flex-1 bg-[#0b0f19] text-slate-100"><div className="max-w-6xl w-full mx-auto p-6 space-y-6">
    <div className="flex justify-end gap-2"><button onClick={()=>setLanguage('ja')} className="px-3 py-2 rounded bg-slate-800">日本語</button><button onClick={()=>setLanguage('en')} className="px-3 py-2 rounded bg-slate-800">English</button></div>
    <section className="bg-[#151c2c] border border-slate-800 rounded-2xl p-8 text-center">
      <h1 className="text-3xl font-bold">2480 MANAGER</h1>
      <p className="mt-2 text-slate-300">{profile?.name || ''}</p>
      {profile && <p className="text-sm text-slate-400">Game ID: {profile.game_id}</p>}
      {error && <p className="text-rose-300 mt-3">{t('情報の取得に失敗しました。再読み込みしてください。','Unable to load data. Please reload.')}</p>}
    </section>
    <section className="rounded-xl bg-[#151c2c] border border-amber-500/40 p-4 text-sm text-amber-200">
      {t('一部機能は認証方式の移行中です。利用できる機能はページアクセス権限に従います。','Some features are being migrated. Available features depend on your page permissions.')}
    </section>
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {pages.filter(p=>p.path !== '/').map(p=><Link key={p.path} href={p.path} className="rounded-xl border border-slate-700 bg-[#151c2c] p-5 hover:border-cyan-500">
        <h2 className="font-bold">{p.page_name}</h2><p className="mt-2 text-sm text-slate-400">{(p.path === '/login-check' || p.path === '/2480' || p.path === '/members' || (p.path === '/transfer' && profile?.roles?.includes('master')) || (p.path === '/roles' && (profile?.roles?.includes('master') || profile?.roles?.includes('admin'))) || (p.path === '/role_master' && profile?.roles?.includes('master'))) ? t('画面を開く','Open') : t('メンテナンス中','Maintenance')}</p>
      </Link>)}
    </div>
  </div></div>;
}
