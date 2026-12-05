import { NextResponse } from 'next/server';
import { unsubscribeConfirmationHtml, unsubscribeInvalidHtml } from '@/lib/recovery-copy';
import { createRecoveryJournal, maskEmail, verifyUnsubscribeToken } from '@/lib/recovery-email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HTML = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
};

function unavailableHtml(): string {
  return '<!DOCTYPE html><html lang="ro"><head><meta charset="utf-8"><title>Dezabonare</title></head><body style="margin:0;background:#020617;color:#ffffff;font-family:Arial,sans-serif;"><main style="max-width:36rem;margin:0 auto;padding:4rem 1.5rem;line-height:1.6;"><p>Nu am putut salva dezabonarea. Încearcă din nou.</p></main></body></html>';
}

async function applyUnsubscribe(token: string): Promise<NextResponse> {
  const parsed = verifyUnsubscribeToken(token, process.env.RECOVERY_UNSUBSCRIBE_SECRET ?? '');
  if (!parsed) {
    return new NextResponse(unsubscribeInvalidHtml(), { status: 400, headers: HTML });
  }
  const journal = createRecoveryJournal();
  if (!journal) {
    console.error('[recovery-email] KV lipsește — dezabonarea nu a fost salvată');
    return new NextResponse(unavailableHtml(), { status: 500, headers: HTML });
  }
  try {
    await journal.unsubscribe(parsed.email);
  } catch {
    console.error('[recovery-email] Dezabonarea nu a fost salvată');
    return new NextResponse(unavailableHtml(), { status: 500, headers: HTML });
  }
  console.info('[recovery-email] unsubscribed', {
    email: maskEmail(parsed.email),
    locale: parsed.locale,
  });
  return new NextResponse(unsubscribeConfirmationHtml(parsed.locale), {
    status: 200,
    headers: HTML,
  });
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token') ?? '';
  return applyUnsubscribe(token);
}

export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get('token') ?? '';
  const result = await applyUnsubscribe(token);
  return new NextResponse(null, {
    status: result.status,
    headers: { 'Cache-Control': 'no-store' },
  });
}
