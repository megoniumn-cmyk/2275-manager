import { NextResponse } from 'next/server';
export async function POST() {
  return NextResponse.json({ status: 'maintenance', error: 'メンテナンス中' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
}
