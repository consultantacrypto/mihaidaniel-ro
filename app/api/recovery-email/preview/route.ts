import { NextResponse } from 'next/server';
import {
  isRecoveryLocale,
  isRecoveryPreviewBlocked,
  recoveryPreviewDocument,
} from '@/lib/recovery-copy';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (isRecoveryPreviewBlocked()) {
    return new NextResponse(null, { status: 404 });
  }
  const locale = new URL(request.url).searchParams.get('locale');
  if (!isRecoveryLocale(locale)) {
    return NextResponse.json({ error: 'locale' }, { status: 400 });
  }
  return new NextResponse(recoveryPreviewDocument(locale), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
