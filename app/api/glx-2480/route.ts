import type { NextRequest } from 'next/server';
import { allowed, db, json, sameOrigin, session, UUID } from '@/lib/glx-auth-server';

export const dynamic = 'force-dynamic';
const textFields = ['server_name','game_account_name','game_id','current_power','transfer_period','memo'] as const;
const flags = ['is_special_slot','is_regular_slot','is_free_slot','is_invited','is_transfer_completed'] as const;
const columns = ['id','created_at',...textFields,...flags].join(',');
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const validId = (x: unknown): x is string => typeof x === 'string' && UUID.test(x);
const denied = () => json({status:'error',message:'アクセス権限がありません。'},403);
const bad = () => json({status:'error',message:'入力内容を確認してください。'},400);
const failed = () => json({status:'error',message:'データベース操作に失敗しました。再読み込みして確認してください。'},500);
async function authorized(req: NextRequest) {
  const p = await session(req);
  return !!p && allowed(p,'/2480');
}
function payload(input: unknown) {
  if(!object(input)) return null;
  const out: Record<string, unknown> = {};
  for(const [k,v] of Object.entries(input)){
    if(flags.includes(k as typeof flags[number])) {
      if(typeof v !== 'boolean' && v !== null) return null;
      out[k]=v;
    } else if(textFields.includes(k as typeof textFields[number])) {
      if(v !== null && (typeof v !== 'string' || v.length > (k==='memo'?20000:500))) return null;
      if(k==='game_id' && (typeof v!=='string' || !/^\d{1,20}$/.test(v))) return null;
      if(k==='server_name' && (typeof v!=='string' || !v.trim())) return null;
      out[k]=v===''?null:v;
    } else return null;
  }
  return Object.keys(out).length?out:null;
}
export async function GET(req: NextRequest){
  try {
    if(!await authorized(req)) return denied();
    const client=db(), items: unknown[]=[];
    for(let offset=0;offset<10000;offset+=500){
      const {data,error}=await client.from('transfer_2480').select(columns).order('created_at',{ascending:false}).order('id').range(offset,offset+499);
      if(error||!data)return failed();
      items.push(...data);
      if(data.length<500)return json({status:'ok',items});
    }
    return failed();
  }catch{return failed();}
}
export async function POST(req: NextRequest){
  if(!sameOrigin(req))return denied();
  try {
    if(!await authorized(req))return denied();
    if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return bad();
    const raw=await req.text();if(raw.length>100000)return bad();
    let b: unknown;try{b=JSON.parse(raw);}catch{return bad();}
    if(!object(b))return bad();
    const client=db();
    switch(b.action){
      case 'save':{
        const p=payload(b.values);
        if(!p || (b.id!==null&&!validId(b.id)) || !p.server_name || !p.game_id)return bad();
        const q=b.id===null?client.from('transfer_2480').insert(p):client.from('transfer_2480').update(p).eq('id',b.id);
        const {data,error}=await q.select(columns).single();
        if(error?.code==='23505')return json({status:'error',message:'このゲームIDは既に登録されています。'},409);
        return error||!data?failed():json({status:'ok',item:data});
      }
      case 'flag':{
        if(!validId(b.id)||!flags.includes(b.field as typeof flags[number])||typeof b.value!=='boolean')return bad();
        const {data,error}=await client.from('transfer_2480').update({[b.field as string]:b.value}).eq('id',b.id).select(columns).single();
        return error||!data?failed():json({status:'ok',item:data});
      }
      case 'delete':{
        if(!Array.isArray(b.ids)||b.ids.length===0||b.ids.length>500||!b.ids.every(validId)||new Set(b.ids).size!==b.ids.length)return bad();
        const {data,error}=await client.from('transfer_2480').delete().in('id',b.ids).select('id');
        return error||!data?failed():json({status:'ok',ids:data.map(x=>x.id)});
      }
      default:return bad();
    }
  }catch{return failed();}
}
