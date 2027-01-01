'use client';

import { normalizeSearch } from '@/lib/glx-search';

import { useState, useEffect, useMemo } from 'react';
import { authGet, authPost } from '@/lib/glx-auth-client';

type Profile = {
  id: string;
  game_id: string | null;
  name: string | null;
  rank_role: string | null;
  discord_id: string | null;
  alliance: string | null;
  banned?: boolean | null;
  last_login_at?: string | null;
  can_manage_password?: boolean;
  delivery_available?: boolean;
  delivery_expires_at?: string | null;
};

type AllianceItem = {
  id: string;
  alliance: string;
  display_order: number;
};

const PRODUCTION_URL = 'https://wos2480-manager.vercel.app/';

export default function LoginCheckPage() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [alliances, setAlliances] = useState<AllianceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError,setLoadError] = useState('');
  const [selected,setSelected] = useState<Profile | null>(null);
  
  // フィルター・検索用ステート
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAlliance, setSelectedAlliance] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedNotification, setCopiedNotification] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  async function fetchData() {
    try {
      setLoadError('');
      setLoading(true);
      const result = await authGet('staff/list');
      if (result.status !== 'ok') throw new Error('権限がないか、取得できませんでした。');
      setProfiles(result.profiles || []);
      setAlliances(result.alliances || []);
    } catch {
      setProfiles([]);
      setLoadError('ログイン管理情報を取得できません。権限と接続状況を確認してください。');
    } finally { setLoading(false); }
  }
  useEffect(() => { void fetchData(); }, []);

  // 有効なDiscord連携かどうかを判定するヘルパー
  const hasValidDiscord = (discordId: string | null) => {
    if (!discordId) return false;
    if (discordId.startsWith('no_discord') || discordId.startsWith('temp')) {
      return false;
    }
    return true;
  };

  // ログイン履歴 / 連携状態の判定（bannedを最優先）
  const getLoginStatus = (p: Profile) => {
    if (p.banned) return { text: 'アクセス停止 (Banned)', type: 'banned' };

    const hasGameId = Boolean(p.game_id);
    const discordValid = hasValidDiscord(p.discord_id);
    const hasLoggedInTime = Boolean(p.last_login_at);

    if (hasLoggedInTime) return { text: 'ログイン記録あり', type: 'active' };
    if (hasGameId && discordValid) return { text: 'GameID / Discord 連携済み', type: 'both' };
    if (hasGameId) return { text: 'GameID 登録のみ', type: 'game_id' };
    if (discordValid) return { text: 'Discord 連携のみ', type: 'discord' };
    return { text: '未設定', type: 'none' };
  };

  // フィルタリング処理
  const filteredProfiles = useMemo(() => {
    return profiles.filter(p => {
      const matchesSearch = 
        (p.name && normalizeSearch(p.name).includes(normalizeSearch(searchQuery))) ||
        (p.game_id && normalizeSearch(p.game_id).includes(normalizeSearch(searchQuery))) ||
        (p.alliance && normalizeSearch(p.alliance).includes(normalizeSearch(searchQuery)));
      
      const matchesAlliance = selectedAlliance === '' || p.alliance === selectedAlliance;

      const statusObj = getLoginStatus(p);
      const matchesStatus = selectedStatus === '' || statusObj.type === selectedStatus;

      return matchesSearch && matchesAlliance && matchesStatus;
    });
  }, [profiles, searchQuery, selectedAlliance, selectedStatus]);

  // コピー機能
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // ログイン通知文章のコピー
  const handleCopyNotification = () => {
    const text = 
`【重要：Webサイトログインとアンケートご協力のお願い】
今後、イベント等のアンケートをこちらのWebサイト上で実施いたします。
お手数ですが、以下のURL・ゲームID・パスワードを用いてログインし、アクセスできるかご確認をお願いいたします。

■ ログインURL: ${PRODUCTION_URL}
■ ゲームID / パスワード: 各自のアカウント情報をご利用ください

--------------------------------------------------
[Important: Website Login & Survey Cooperation Request]
Surveys for upcoming events will be conducted on this website.
Please log in using the URL, Game ID, and Password below to check your access.

■ Login URL: ${PRODUCTION_URL}
■ Game ID / Password: Please use your respective account credentials.`;

    navigator.clipboard.writeText(text);
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 2000);
  };

  // URL単体コピー
  const handleCopyUrl = () => {
    navigator.clipboard.writeText(PRODUCTION_URL);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen w-full bg-[#0b0f19] p-8 text-center text-slate-400">
        データを読み込み中...
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#0b0f19] text-slate-100 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <h1 className="text-2xl font-bold text-white">ログイン管理</h1>
        {loadError && <p role="alert" className="text-rose-300">{loadError}</p>}

        {/* ヘッダーエリア */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-[#151c2c] border border-slate-800 p-4 rounded-xl shadow">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            {/* 検索窓 */}
            <input
              type="text"
              placeholder="アカウント名、ゲームID、同盟で検索..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-[#0b0f19] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500 min-w-[240px]"
            />

            {/* 同盟プルダウン */}
            <select
              value={selectedAlliance}
              onChange={(e) => setSelectedAlliance(e.target.value)}
              className="bg-[#0b0f19] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            >
              <option value="">すべての同盟</option>
              {alliances.map((item) => (
                <option key={item.id} value={item.alliance}>{item.alliance}</option>
              ))}
            </select>

            {/* ログイン履歴 / 連携状態プルダウン */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-[#0b0f19] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            >
              <option value="">すべての状態</option>
              <option value="banned">アクセス停止 (Banned)</option>
              <option value="active">ログイン記録あり</option>
              <option value="both">GameID / Discord 連携済み</option>
              <option value="game_id">GameID 登録のみ</option>
              <option value="discord">Discord 連携のみ</option>
              <option value="none">未設定</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* ログインステータス表示 */}
            <div className="text-sm text-slate-300">
              表示中: <span className="text-cyan-400 font-bold">{filteredProfiles.length}</span> / {profiles.length} 名
            </div>

            {/* URLコピーボタン */}
            <button
              onClick={handleCopyUrl}
              className="bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 px-4 py-2 rounded-lg text-sm font-medium transition cursor-pointer shadow"
            >
              {copiedUrl ? 'URLコピー完了！' : 'URLコピー'}
            </button>

            {/* ログイン通知文章コピーボタン */}
            <button
              onClick={handleCopyNotification}
              className="bg-cyan-600 hover:bg-cyan-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition cursor-pointer shadow"
            >
              {copiedNotification ? 'コピーしました！' : 'ログイン通知文章コピー'}
            </button>
          </div>
        </div>

        {/* テーブルエリア */}
        <div className="bg-[#151c2c] border border-slate-800 rounded-xl shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#1b253b] text-slate-300 text-xs uppercase tracking-wider border-b border-slate-800">
                  <th className="p-4">アカウント名</th>
                  <th className="p-4">ゲームID</th>
                  <th className="p-4">同盟</th>
                  <th className="p-4">ログイン履歴 / 連携状態</th>
                  <th className="p-4">最終ログイン日時</th>
                  <th className="p-4 text-center">ゲームIDコピー</th>
                  <th className="p-4 text-center">パスワード管理</th>
                </tr>
              </thead>
              <tbody className="text-sm divide-y divide-slate-800 text-slate-200">
                {filteredProfiles.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      該当するメンバーが見つかりません。
                    </td>
                  </tr>
                ) : (
                  filteredProfiles.map((p) => {
                    const status = getLoginStatus(p);
                    return (
                      <tr key={p.id} className="hover:bg-slate-800/50 transition">
                        <td className="p-4 font-medium text-white">{p.name || '未設定'}</td>
                        <td className="p-4 font-mono text-slate-400">{p.game_id || '-'}</td>
                        <td className="p-4 text-slate-300">{p.alliance || '-'}</td>
                        <td className="p-4">
                          <span className={`inline-block px-2 py-1 rounded text-xs font-semibold ${
                            status.type === 'banned' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' :
                            status.type === 'active' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                            status.type === 'both' ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' :
                            status.type !== 'none' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                            'bg-slate-700/50 text-slate-400'
                          }`}>
                            {status.text}
                          </span>
                        </td>
                        <td className="p-4 text-slate-400 text-xs">
                          {p.last_login_at ? new Date(p.last_login_at).toLocaleString('ja-JP') : '記録なし'}
                        </td>
                        <td className="p-4 text-center">
                          {p.game_id ? (
                            <button
                              onClick={() => handleCopy(p.game_id!, `id-${p.id}`)}
                              className="bg-slate-800 hover:bg-slate-700 text-cyan-400 px-3 py-1.5 rounded text-xs font-medium transition cursor-pointer border border-slate-700"
                            >
                              {copiedId === `id-${p.id}` ? 'コピー完了!' : 'IDコピー'}
                            </button>
                          ) : (
                            <span className="text-slate-600 text-xs">-</span>
                          )}
                        </td>
                        <td className="p-4 text-center">
                          {p.can_manage_password ? (
                            <button onClick={() => setSelected(p)} className="bg-slate-800 hover:bg-slate-700 text-cyan-400 px-3 py-1.5 rounded text-xs border border-slate-700">
                              {p.delivery_available ? '配布用PW確認' : 'PW管理'}
                            </button>
                          ) : <span className="text-slate-500 text-xs">対象外</span>}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      {selected && <PasswordModal key={selected.id} profile={selected} onClose={() => {setSelected(null); void fetchData();}} />}
    </div>
  );
}
type Delivery = { status: string; generation?: string; expires_at?: string; password?: string };
function PasswordModal({profile,onClose}:{profile:Profile;onClose:()=>void}) {
  const [delivery,setDelivery] = useState<Delivery | null>(null);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState('');
  const [copied,setCopied] = useState(false);
  const [confirm,setConfirm] = useState<'reissue'|'mark_delivered'|null>(null);
  const [timedOut,setTimedOut] = useState(false);
  useEffect(()=>{
    let active = true;
    authPost('staff/password',{profile_id:profile.id,action:'status'}).then(result=>{
      if(active) setDelivery(result);
    }).catch(()=>{if(active)setError('取得できませんでした。');}).finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[profile.id]);
  useEffect(()=>{
    const expiry = delivery?.expires_at ? new Date(delivery.expires_at).getTime() : Infinity;
    const timeout = setTimeout(()=>{
      setTimedOut(true);
      setDelivery(old=>old ? {...old,password:undefined}:null);
    },Math.min(600000,Math.max(0,expiry-Date.now())));
    return ()=>clearTimeout(timeout);
  },[delivery?.generation,delivery?.expires_at]);
  async function run(action:'get'|'reissue'|'mark_delivered'|'status') {
    if(busy || timedOut) return;
    setBusy(true);setError('');setCopied(false);setConfirm(null);
    setDelivery(old=>old ? {...old,password:undefined}:null);
    try {
      const result = await authPost('staff/password',{profile_id:profile.id,action,generation:delivery?.generation});
      if(result.status==='stale') { setError('別の操作で変更されました。現在の情報を確認してください。'); setDelivery(await authPost('staff/password',{profile_id:profile.id,action:'status'})); }
      else setDelivery(result);
    } catch { setError('処理結果を確認できません。再発行を繰り返さず、画面を閉じて現在の状態を確認してください。'); }
    finally {setBusy(false);}
  }
  const available = delivery?.status === 'available';
  const manageable = available || delivery?.status === 'reissue_required' || delivery?.status === 'delivered';
  const btn = 'px-4 py-2 rounded-lg text-sm border border-slate-600 disabled:opacity-50';
  return <div className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-4">
    <section role="dialog" aria-modal="true" aria-label="パスワード管理" className="w-full max-w-lg bg-[#151c2c] border border-slate-700 rounded-2xl p-6 space-y-4">
      <div className="flex justify-between items-center"><h2 className="text-xl font-bold">パスワード管理</h2><button disabled={busy} onClick={onClose} aria-label="閉じる" className="text-slate-300 text-xl">×</button></div>
      <p className="text-slate-200">{profile.name}　<span className="text-slate-400">ID: {profile.game_id}</span></p>
      {busy && <p className="text-slate-400">確認中...</p>}
      {error && <p role="alert" className="text-rose-300 text-sm">{error}</p>}
      {timedOut ? <p className="text-amber-300">表示時間が終了しました。閉じてもう一度開いてください。</p> : <>
      {!busy && available && <div className="space-y-2">
        <p className="text-sm text-emerald-300">配布用パスワードあり</p>
        <p className="text-xs text-slate-400">確認期限: {delivery?.expires_at ? new Date(delivery.expires_at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+' JST':'-'}</p>
        {delivery?.password ? <div className="flex flex-wrap items-center gap-2"><code className="break-all bg-slate-950 rounded px-3 py-2">{delivery.password}</code><button className={btn+' bg-cyan-700'} onClick={async()=>{try{await navigator.clipboard.writeText(delivery.password!);setCopied(true);}catch{setError('コピーできませんでした。');}}}>{copied?'コピー済み':'コピー'}</button></div>
          : <button className={btn+' bg-cyan-700'} onClick={()=>run('get')}>パスワードを表示</button>}
      </div>}
      {!busy && (delivery?.status==='reissue_required' || delivery?.status==='delivered') && <p className="text-sm text-slate-300">配布用パスワードはありません。既存のパスワードは引き続き有効です。必要な場合のみ再発行してください。</p>}
      {!busy && delivery && !manageable && <p className="text-sm text-rose-300">このアカウントのパスワードを管理できません。</p>}
      {!busy && manageable && delivery?.generation && !confirm && <div className="flex flex-wrap gap-2">
        {available && <button className={btn} onClick={()=>setConfirm('mark_delivered')}>配布完了</button>}
        <button className={btn+' text-rose-300'} onClick={()=>setConfirm('reissue')}>再発行</button>
      </div>}
      {confirm && <div className="border border-amber-500/60 p-3 rounded-xl space-y-3">
        <p className="text-sm text-amber-200">{confirm==='reissue'?'再発行すると現在のパスワードとログインセッションが無効になります。実行しますか？':'配布が完了しましたか？ 配布用の保存データを削除します。パスワード自体は引き続き利用できます。'}</p>
        <div className="flex gap-2"><button className={btn} onClick={()=>setConfirm(null)}>キャンセル</button><button className={btn+' bg-rose-800'} onClick={()=>run(confirm)}>実行する</button></div>
      </div>}
      {manageable && <p className="text-xs text-slate-400">新規・再発行の配布用パスワードは最長30日間保存されます。コピーしただけでは配布完了になりません。</p>}
      </>}
      <button onClick={onClose} disabled={busy} className={btn+' w-full bg-slate-800'}>閉じる</button>
    </section>
  </div>;
}
