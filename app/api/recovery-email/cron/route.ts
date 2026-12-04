import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { cronAuthorized } from '@/lib/verifica-adresa/request';
import {
  createRecoveryJournal,
  isRecoveryEmailEnabled,
  runDueRecoveryEmails,
  type RecoveryOutbound,
} from '@/lib/recovery-email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function sendRecoveryEmail(message: RecoveryOutbound): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('missing resend');
  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from: 'Mihai Daniel <contact@mihaidaniel.ro>',
    to: message.to,
    replyTo: 'contact@mihaidaniel.ro',
    subject: message.subject,
    text: message.text,
    html: message.html,
    headers: message.headers,
  });
  if (error) throw new Error('resend');
}

export async function GET(request: Request) {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const journal = createRecoveryJournal();
  if (!journal) {
    console.error('[recovery-email] KV lipsește');
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  try {
    const counts = await runDueRecoveryEmails({
      journal,
      now: new Date(),
      enabled: isRecoveryEmailEnabled(),
      secret: process.env.RECOVERY_UNSUBSCRIBE_SECRET,
      baseUrl: process.env.NEXT_PUBLIC_BASE_URL,
      send: sendRecoveryEmail,
      log: (event, fields) => {
        console.info(`[recovery-email] ${event}`, fields);
      },
    });
    return NextResponse.json({ ok: true, ...counts });
  } catch {
    console.error('[recovery-email] Cronul a eșuat');
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
