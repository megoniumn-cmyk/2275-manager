import { NextResponse } from 'next/server';

// Former manual Discord membership sync is permanently retired.
// Retain a non-writing endpoint for stale cached clients.
export async function POST() {
  return NextResponse.json(
    {status:'retired',message:'Discordの手動同期は廃止されました。'},
    {status:410,headers:{'Cache-Control':'no-store'}}
  );
}
