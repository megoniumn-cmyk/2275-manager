import type { NextRequest } from 'next/server';
import { allowed, db, json, sameOrigin, session, UUID } from '@/lib/glx-auth-server';
import { MEMBER_CSV_HEADERS, makeMemberCsvPlan, memberCsvCell, parseMemberCsv, type Member } from '@/lib/glx-member-csv';

export const dynamic = 'force-dynamic';
const fields = ['is_checked','status','server_name','alliance_name','game_account_name','game_id','fc','shield_soldier','spear_soldier','bow_soldier','power_after','power_before','transfer_period','invitation_slot','alliance_after','remarks'] as const;
const columns = ['id','created_at',...fields].join(',');
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const bad = (message = '入力内容を確認してください。') => json({status:'error',message},400);
const denied = () => json({status:'error',message:'アクセス権限がありません。'},403);
const failed = () => json({status:'error',message:'データベース操作に失敗しました。再読み込みして確認してください。'},500);
async function authorized(req: NextRequest) {
  const p = await session(req);
  return p && Array.isArray(p.roles) && p.roles.includes('master') && allowed(p,'/transfer');
}
type Client = ReturnType<typeof db>;
async function list(client: Client, table: string, cols: string, order: string, asc = true) {
  const all: any[] = [];
  for(let offset=0; offset<10000; offset+=500) {
    const {data,error} = await client.from(table).select(cols).order(order,{ascending:asc}).order('id').range(offset,offset+499);
    if(error || !data) throw new Error('list');
    all.push(...data);
    if(data.length<500) return all;
  }
  throw new Error('limit');
}
function payload(input: unknown) {
  if(!object(input)) return null;
  const p: Record<string,unknown> = {};
  for(const [k,v] of Object.entries(input)){
    if(!fields.includes(k as typeof fields[number])) return null;
    if(k==='is_checked') { if(typeof v!=='boolean') return null; }
    else if(v!==null && (typeof v!=='string' || v.length>20000)) return null;
    if(k==='game_id' && v!==null && v!=='' && !/^\d{1,20}$/.test(String(v))) return null;
    p[k]=v===''?null:v;
  }
  return Object.keys(p).length?p:null;
}
const validId = (x: unknown): x is string => typeof x==='string' && UUID.test(x);
const validIds = (x: unknown): x is string[] => Array.isArray(x) && x.length>0 && x.length<=500 && x.every(validId) && new Set(x).size===x.length;
async function register(client: Client, ids: string[]) {
  const results: {id:string; result:string; message?:string}[] = [];
  const [alliance,transfer] = await Promise.all([list(client,'alliance_list','id,alliance','display_order'),list(client,'transfer_options','id,label','created_at')]);
  const alliances=alliance.map(x=>x.alliance), transfers=transfer.map(x=>x.label);
  const {data,error}=await client.from('transfer_management').select(columns).in('id',ids);
  if(error || !data) throw new Error('transfer rows');
  const rows=data as unknown as Record<string,any>[];
  for(const id of ids) {
    const row=rows.find(x=>x.id===id);
    if(!row || !row.is_checked || !/^\d{1,20}$/.test(row.game_id||'') || !String(row.game_account_name||'').trim()) {
      results.push({id,result:'error',message:'選択状態・ゲームID・名前を確認してください。'}); continue;
    }
    if(row.status !== '移民完了') {
      results.push({id,result:'error',message:'移民完了後に正式登録してください。'}); continue;
    }
    try {
      const {data:members,error:readError}=await client.from('members').select(MEMBER_CSV_HEADERS.join(',')).eq('game_id',row.game_id).limit(2);
      if(readError || !members || members.length>1) throw new Error('read');
      const current=(members[0]??null) as unknown as Member|null;
      if(current && current.status!=='active') {
        results.push({id,result:'error',message:'非在籍メンバーです。メンバー管理で復帰してから登録してください。'}); continue;
      }
      // 空欄の移民情報で既存のメンバーデータを消さない。認証情報・役職は更新対象外。
      const values: Record<string,string> = {game_id:row.game_id,name:row.game_account_name};
      const map = {fc:'fc_level',shield_soldier:'shield_soldier',spear_soldier:'spear_soldier',bow_soldier:'bow_soldier',power_after:'current_power',power_before:'power_before_migration',transfer_period:'transfer',alliance_after:'alliance',remarks:'note'};
      for(const [src,dst] of Object.entries(map)){
        const v=String(row[src]??'').trim();
        if(v && !['-','未設定','未設定/空欄','nan'].includes(v)) values[dst]=src==='fc'&&v==='FC6以下'?'FC6 以下':v;
      }
      const state=String(row.server_name??'').trim();
      if(state) values.state=[...new Set([...String(current?.state??'').split(',').map(x=>x.trim()).filter(Boolean),state])].join(',');
      // 新規・更新は既存CSVと同一バリデーションを使う。
      const keys=Object.keys(values);
      const parsed=parseMemberCsv(keys.join(',')+'\n'+keys.map(k=>memberCsvCell(values[k])).join(','))[0];
      let plan;
      try { plan=makeMemberCsvPlan(parsed,current,alliances,transfers); }
      catch(e) {results.push({id,result:'error',message:e instanceof Error?e.message:'入力値が不正です。'});continue;}
      // The DB function rechecks the candidate and member snapshots under locks.
      // Only this explicit action creates member/profile/credential records.
      const patch={...plan.payload};
      for(const k of ['game_id','discord_id','status','is_in_2275','discord_checked','leader']) delete patch[k];
      const {data:written,error:writeError}=await client.rpc('glx_transfer_register_v1',{
        p_source:row, p_expected:current, p_patch:patch,
      });
      if(writeError || !['inserted','updated','unchanged'].includes(written)) throw new Error('registration conflict');
      results.push({id,result:written});
    }catch{results.push({id,result:'error',message:'登録できませんでした。重複や更新状況を確認してください。'});}
  }
  return results;
}
export async function GET(req: NextRequest){
  try{
    if(!await authorized(req)) return denied();
    const client=db();
    const [items,transfers,alliances]=await Promise.all([
      list(client,'transfer_management',columns,'created_at',false),
      list(client,'transfer_options','id,label','created_at'),
      list(client,'alliance_list','id,alliance,display_order','display_order')]);
    return json({status:'ok',items,transfers,alliances});
  }catch{return failed();}
}
export async function POST(req: NextRequest){
  if(!sameOrigin(req)) return denied();
  try{
    if(!await authorized(req)) return denied();
    if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return bad();
    const raw=await req.text(); if(raw.length>100000) return bad();
    let b:unknown;try{b=JSON.parse(raw);}catch{return bad();}
    if(!object(b)) return bad();
    const client=db();
    switch(b.action){
      case 'save': {
        const p=payload(b.values); if(!p || (b.id!==null && !validId(b.id))) return bad();
        const q=b.id===null?client.from('transfer_management').insert(p):client.from('transfer_management').update(p).eq('id',b.id);
        const {data,error}=await q.select(columns).single(); if(error||!data)return failed();
        return json({status:'ok',item:data});
      }
      case 'check': {
        if(!validId(b.id)||typeof b.checked!=='boolean')return bad();
        const {data,error}=await client.from('transfer_management').update({is_checked:b.checked}).eq('id',b.id).select('id').single();
        return error||!data?failed():json({status:'ok'});
      }
      case 'delete': {
        if(!validIds(b.ids))return bad();
        const {data,error}=await client.from('transfer_management').delete().in('id',b.ids).select('id');
        return error||!data?failed():json({status:'ok',ids:data.map(x=>x.id)});
      }
      case 'register': {
        if(!validIds(b.ids) || b.ids.length>20)return bad();
        return json({status:'ok',results:await register(client,b.ids)});
      }
      case 'alliance-add': {
        if(typeof b.name!=='string'||!b.name.trim()||b.name.length>100)return bad();
        const {data,error}=await client.rpc('glx_transfer_alliance_v1',{p_action:'add',p_name:b.name.trim(),p_id:null,p_other:null});
        return error||data!==true?failed():json({status:'ok'});
      }
      case 'alliance-move': {
        if(typeof b.id!=='number'||!Number.isSafeInteger(b.id)||typeof b.other!=='number'||!Number.isSafeInteger(b.other)||b.id===b.other)return bad();
        const {data,error}=await client.rpc('glx_transfer_alliance_v1',{p_action:'swap',p_name:null,p_id:b.id,p_other:b.other});
        return error||data!==true?failed():json({status:'ok'});
      }
      default:return bad();
    }
  }catch{return failed();}
}
