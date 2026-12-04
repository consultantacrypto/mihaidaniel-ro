import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { buildCheckoutSessionCreateParams } from './checkout-session';
import {
  PREVIEW_RECOVERY_URL,
  PREVIEW_UNSUBSCRIBE_URL,
  RECOVERY_CONSENT_TEXT,
  RECOVERY_PRIVACY,
  RECOVERY_SUBJECT,
  RECOVERY_TEXT,
  UNSUBSCRIBE_CONFIRMATION,
  isRecoveryPreviewBlocked,
  renderRecoveryEmail,
  unsubscribeConfirmationHtml,
} from './recovery-copy';
import {
  RECOVERY_COOLDOWN_MS,
  RECOVERY_DELAY_MS,
  createRecoveryJournal,
  decideRecoveryEmail,
  deliverRecoveryJob,
  isRecoveryEmailEnabled,
  memoryRecoveryJournal,
  recoveryJobFromSession,
  runDueRecoveryEmails,
  scheduleRecoveryEmail,
  signUnsubscribeToken,
  verifyUnsubscribeToken,
  type RecoveryJob,
  type RecoveryOutbound,
} from './recovery-email';

const a = '\u2019';
const BASE = 'https://www.mihaidaniel.ro';
const lineItem = { quantity: 1, price: 'price_consultancy' };
const SECRET = 'test-unsubscribe-secret';
const RECOVERY_URL = 'https://buy.stripe.com/recovery?foo=1&bar=2';

function messages(locale: 'ro' | 'en'): { common: { recoveryConsent: string } } {
  return JSON.parse(readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8'));
}

function visibleText(html: string): string {
  return html
    .replace(/<br>/g, '\n')
    .replace(/<\/p><p>/g, '\n\n')
    .replace(/<\/?p>/g, '')
    .replace(/<div[^>]*>|<\/div>/g, '')
    .replace(/<a [^>]*>/g, '')
    .replace(/<\/a>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
}

function job(overrides: Partial<RecoveryJob> = {}): RecoveryJob {
  return {
    sessionId: 'cs_test_1',
    email: 'ana@example.com',
    locale: 'ro',
    recoveryUrl: RECOVERY_URL,
    checkoutStartedAt: '2026-01-01T00:00:00.000Z',
    dueAt: '2026-01-03T00:00:00.000Z',
    recoveryExpiresAt: '2026-02-02T00:00:00.000Z',
    ...overrides,
  };
}

function expiredSession(overrides: Record<string, unknown> = {}) {
  return {
    id: 'cs_test_1',
    metadata: {
      type: 'consultancy',
      recovery_consent: 'true',
      locale: 'ro',
      customer_email: 'ana@example.com',
    },
    customer_details: { email: 'Ana@Example.com' },
    created: 1_767_225_600,
    expires_at: 1_767_312_000,
    after_expiration: { recovery: { url: RECOVERY_URL, expires_at: 1_769_904_000 } },
    ...overrides,
  };
}

async function deliver(options: {
  job: RecoveryJob;
  now: string;
  enabled?: boolean;
  unsubscribed?: boolean;
  paidAt?: string | null;
  lastSentAt?: string | null;
}) {
  const journal = memoryRecoveryJournal();
  await journal.enqueue(options.job);
  if (options.unsubscribed) await journal.unsubscribe(options.job.email);
  if (options.paidAt) await journal.markPaid(options.job.email, options.paidAt);
  if (options.lastSentAt) await journal.markSent(options.job.email, options.lastSentAt);
  const sent: RecoveryOutbound[] = [];
  const logs: Array<{ event: string; fields: Record<string, string> }> = [];
  const action = await deliverRecoveryJob({
    job: options.job,
    journal,
    now: new Date(options.now),
    enabled: options.enabled ?? true,
    secret: SECRET,
    baseUrl: BASE,
    send: async (message) => {
      sent.push(message);
    },
    log: (event, fields) => logs.push({ event, fields }),
  });
  return { action, sent, logs, journal };
}

describe('recovery consent metadata', () => {
  it('stores consent, its time, and locale only for a checked consultancy box', () => {
    const consented = buildCheckoutSessionCreateParams({
      type: 'consultancy',
      baseUrl: BASE,
      lineItem,
      customerEmail: 'ana@example.com',
      locale: 'en',
      recoveryConsent: true,
      recoveryConsentAt: '2026-12-04T12:00:00.000Z',
    });
    assert.equal(consented.metadata.recovery_consent, 'true');
    assert.equal(consented.metadata.recovery_consent_at, '2026-12-04T12:00:00.000Z');
    assert.equal(consented.metadata.locale, 'en');
    assert.equal(consented.locale, 'en');
    assert.equal(consented.allow_promotion_codes, true);
    assert.equal(consented.line_items?.[0]?.price, 'price_consultancy');
    assert.equal('consent_collection' in consented, false);
    assert.deepEqual(consented.after_expiration, {
      recovery: { enabled: true, allow_promotion_codes: true },
    });

    const declined = buildCheckoutSessionCreateParams({
      type: 'consultancy',
      baseUrl: BASE,
      lineItem,
      customerEmail: 'ana@example.com',
      locale: 'ro',
      recoveryConsent: false,
      recoveryConsentAt: '2026-12-04T12:00:00.000Z',
    });
    assert.equal('recovery_consent' in declined.metadata, false);
    assert.equal('recovery_consent_at' in declined.metadata, false);
    assert.equal(declined.metadata.locale, 'ro');
    assert.equal('locale' in declined, false);
    assert.equal('consent_collection' in declined, false);
    assert.equal(declined.allow_promotion_codes, true);
    assert.equal(declined.line_items?.[0], lineItem);

    const course = buildCheckoutSessionCreateParams({
      type: 'course',
      baseUrl: BASE,
      lineItem: { quantity: 1, price: 'price_course' },
      locale: 'en',
      recoveryConsent: true,
      recoveryConsentAt: '2026-12-04T12:00:00.000Z',
    });
    assert.equal(course.metadata.type, 'course');
    assert.equal(course.metadata.business, 'mihaidaniel');
    assert.equal('recovery_consent' in course.metadata, false);
    assert.equal('recovery_consent_at' in course.metadata, false);
    assert.equal('locale' in course.metadata, false);
    assert.equal('consent_collection' in course, false);
  });
});

describe('recovery email delivery', () => {
  it('does not send when consent or the recovery url is missing', async () => {
    assert.equal(
      decideRecoveryEmail({
        consent: false,
        recoveryUrl: RECOVERY_URL,
        unsubscribed: false,
        checkoutStartedAt: '2026-01-01T00:00:00.000Z',
        now: '2026-01-03T00:00:00.000Z',
        enabled: true,
      }),
      'skip'
    );
    const journal = memoryRecoveryJournal();
    const logs: string[] = [];
    const scheduled = await scheduleRecoveryEmail(
      expiredSession({ metadata: { type: 'consultancy', locale: 'ro' } }),
      journal,
      { enabled: true, log: (event) => logs.push(event) }
    );
    assert.equal(scheduled, 'ignored');
    assert.deepEqual(await journal.listDue('2099-01-01T00:00:00.000Z'), []);
    assert.equal(logs.length, 0);
    assert.equal(recoveryJobFromSession(expiredSession({ after_expiration: { recovery: { url: null } } })), null);
    assert.equal(recoveryJobFromSession(expiredSession({ metadata: { type: 'course', recovery_consent: 'true' } })), null);
  });

  it('sends one email per address inside 30 days, then allows another', async () => {
    const first = await deliver({ job: job({ sessionId: 'cs_a' }), now: '2026-01-03T00:00:00.000Z' });
    assert.equal(first.action, 'send');
    assert.equal(first.sent.length, 1);
    const sentAt = '2026-01-03T00:00:00.000Z';
    const inside = await deliver({
      job: job({ sessionId: 'cs_b' }),
      now: new Date(Date.parse(sentAt) + RECOVERY_COOLDOWN_MS - 1).toISOString(),
      lastSentAt: sentAt,
    });
    assert.equal(inside.action, 'skip');
    assert.equal(inside.sent.length, 0);
    const boundary = await deliver({
      job: job({ sessionId: 'cs_c' }),
      now: new Date(Date.parse(sentAt) + RECOVERY_COOLDOWN_MS).toISOString(),
      lastSentAt: sentAt,
    });
    assert.equal(boundary.action, 'send');
    assert.equal(boundary.sent.length, 1);
  });

  it('does not send when the address is unsubscribed', async () => {
    const result = await deliver({
      job: job(),
      now: '2026-01-03T00:00:00.000Z',
      unsubscribed: true,
    });
    assert.equal(result.action, 'skip');
    assert.equal(result.sent.length, 0);
    const journal = memoryRecoveryJournal();
    const queued = job();
    assert.equal(await journal.enqueue(queued), 'queued');
    await journal.unsubscribe(queued.email);
    assert.equal(await journal.enqueue(queued), 'duplicate');
    assert.equal(await journal.isUnsubscribed(queued.email), true);
  });

  it('does not send when a consultancy payment succeeded in the meantime', async () => {
    const paid = await deliver({
      job: job(),
      now: '2026-01-03T00:00:00.000Z',
      paidAt: '2026-01-02T00:00:00.000Z',
    });
    assert.equal(paid.action, 'skip');
    assert.equal(paid.sent.length, 0);
    const earlier = await deliver({
      job: job({ sessionId: 'cs_old' }),
      now: '2026-01-03T00:00:00.000Z',
      paidAt: '2025-12-01T00:00:00.000Z',
    });
    assert.equal(earlier.action, 'send');
  });

  it('logs a dry-run and does not send when the flag is off', async () => {
    assert.equal(isRecoveryEmailEnabled({}), false);
    assert.equal(isRecoveryEmailEnabled({ RECOVERY_EMAIL_ENABLED: 'false' }), false);
    assert.equal(isRecoveryEmailEnabled({ RECOVERY_EMAIL_ENABLED: 'true' }), true);
    const result = await deliver({
      job: job(),
      now: '2026-01-03T00:00:00.000Z',
      enabled: false,
    });
    assert.equal(result.action, 'dry-run');
    assert.equal(result.sent.length, 0);
    assert.equal(await result.journal.lastSentAt('ana@example.com'), null);
    const blob = JSON.stringify(result.logs);
    assert.match(blob, /dry-run/);
    assert.equal(blob.includes('ana@example.com'), false);
    assert.match(blob, /a\*\*\*@example.com/);
    assert.equal(blob.includes(RECOVERY_URL), false);
  });

  it('waits 24 hours after expiry and leaves a future job untouched', async () => {
    const session = expiredSession();
    const queued = recoveryJobFromSession(session);
    assert.ok(queued);
    assert.equal(
      Date.parse(queued.dueAt) - (session.expires_at as number) * 1000,
      RECOVERY_DELAY_MS
    );
    assert.equal(queued.email, 'ana@example.com');
    assert.equal(queued.locale, 'ro');
    const journal = memoryRecoveryJournal();
    await journal.enqueue(queued);
    const early = await runDueRecoveryEmails({
      journal,
      now: new Date(Date.parse(queued.dueAt) - 1000),
      enabled: true,
      secret: SECRET,
      baseUrl: BASE,
      send: async () => {
        throw new Error('should not send yet');
      },
      log: () => undefined,
    });
    assert.deepEqual(early, { sent: 0, dryRun: 0, skipped: 0, retry: 0 });
    const due = await runDueRecoveryEmails({
      journal,
      now: new Date(queued.dueAt),
      enabled: true,
      secret: SECRET,
      baseUrl: BASE,
      send: async () => undefined,
      log: () => undefined,
    });
    assert.equal(due.sent, 1);
  });
});

describe('recovery email copy', () => {
  it('uses the exact Romanian and English text in plain text and simple HTML', () => {
    const recovery = 'https://example.invalid/recovery';
    const unsubscribe = 'https://example.invalid/unsubscribe';
    const ro = renderRecoveryEmail('ro', recovery, unsubscribe);
    const en = renderRecoveryEmail('en', recovery, unsubscribe);
    assert.equal(ro.subject, 'Poți relua plata pentru consultanța crypto');
    assert.equal(en.subject, 'You can finish payment for the crypto consultation');
    assert.equal(ro.subject, RECOVERY_SUBJECT.ro);
    assert.equal(en.subject, RECOVERY_SUBJECT.en);
    assert.equal(
      ro.text,
      RECOVERY_TEXT.ro.replaceAll('{{RECOVERY_URL}}', recovery).replaceAll('{{UNSUBSCRIBE_URL}}', unsubscribe)
    );
    assert.equal(
      en.text,
      RECOVERY_TEXT.en.replaceAll('{{RECOVERY_URL}}', recovery).replaceAll('{{UNSUBSCRIBE_URL}}', unsubscribe)
    );
    assert.equal(ro.text.includes('{{'), false);
    assert.equal(en.text.includes('{{'), false);
    assert.equal(visibleText(ro.html), ro.text);
    assert.equal(visibleText(en.html), en.text);
    assert.match(ro.html, new RegExp(`<a href="${recovery}">${recovery}</a>`));
    assert.match(en.html, new RegExp(`<a href="${unsubscribe}">${unsubscribe}</a>`));
    assert.equal(
      RECOVERY_TEXT.ro,
      [
        'Bună,',
        '',
        'Ai început plata pentru consultația crypto de o oră (200 €), dar nu s-a finalizat. Dacă vrei să o reiei, poți folosi linkul de mai jos. Este valabil 30 de zile, iar prețul rămâne același.',
        '',
        'Reia plata: {{RECOVERY_URL}}',
        '',
        'Dacă te-ai răzgândit, e în regulă. Nu trebuie să faci nimic.',
        '',
        'Cu respect,',
        'Mihai Daniel',
        '',
        'QuickExit, LLC',
        '131 Continental Dr, Suite 305',
        'Newark, DE 19713, US',
        'contact@mihaidaniel.ro',
        '',
        'Dezabonare: {{UNSUBSCRIBE_URL}}',
      ].join('\n')
    );
    assert.equal(
      RECOVERY_TEXT.en,
      [
        'Hi,',
        '',
        `You started checkout for the one-hour crypto consultation (€200), but the payment wasn${a}t completed. If you${a}d still like to book it, you can use the link below. It${a}s valid for 30 days, and the price stays the same.`,
        '',
        'Finish payment: {{RECOVERY_URL}}',
        '',
        `If you${a}ve changed your mind, that${a}s completely fine. You don${a}t need to do anything.`,
        '',
        'Kind regards,',
        'Mihai Daniel',
        '',
        'QuickExit, LLC',
        '131 Continental Dr, Suite 305',
        'Newark, DE 19713, US',
        'contact@mihaidaniel.ro',
        '',
        'Unsubscribe: {{UNSUBSCRIBE_URL}}',
      ].join('\n')
    );
    assert.equal(messages('ro').common.recoveryConsent, RECOVERY_CONSENT_TEXT.ro);
    assert.equal(messages('en').common.recoveryConsent, RECOVERY_CONSENT_TEXT.en);
    assert.equal(
      RECOVERY_CONSENT_TEXT.ro,
      'Sunt de acord ca Mihai Daniel / QuickExit, LLC să îmi trimită un email de reamintire dacă nu finalizez plata consultanței. Mă pot dezabona oricând.'
    );
    assert.equal(
      RECOVERY_CONSENT_TEXT.en,
      `I agree that Mihai Daniel / QuickExit, LLC may email me a reminder if I don${a}t finish paying for the consultation. I can unsubscribe at any time.`
    );
    assert.equal(
      UNSUBSCRIBE_CONFIRMATION.ro,
      'Te-am scos din lista de reminder-e de plată. Nu vei mai primi acest tip de email.'
    );
    assert.equal(
      UNSUBSCRIBE_CONFIRMATION.en,
      `You${a}ve been unsubscribed from payment reminders.`
    );
    assert.match(unsubscribeConfirmationHtml('ro'), new RegExp(UNSUBSCRIBE_CONFIRMATION.ro));
    assert.match(unsubscribeConfirmationHtml('en'), new RegExp(UNSUBSCRIBE_CONFIRMATION.en));
    assert.equal(
      RECOVERY_PRIVACY.ro,
      'Emailul de reamintire pentru plata consultanței se trimite doar cu acord. Este un singur email, cu dezabonare oricând. Adresa de email și data acordului se păstrează 30 de zile.'
    );
    assert.equal(
      RECOVERY_PRIVACY.en,
      'The payment reminder is sent only with consent. It is a single email, and you can unsubscribe at any time. The email address and the date of consent are kept for 30 days.'
    );
    const preview = renderRecoveryEmail('ro', PREVIEW_RECOVERY_URL, PREVIEW_UNSUBSCRIBE_URL);
    assert.match(preview.text, /Reia plata: https:\/\/example.invalid\/recovery/);
    assert.equal(isRecoveryPreviewBlocked({ VERCEL_ENV: 'production' }), true);
    assert.equal(isRecoveryPreviewBlocked({ VERCEL_ENV: 'preview' }), false);
    assert.equal(isRecoveryPreviewBlocked({}), false);
  });

  it('puts List-Unsubscribe on the message that would be sent', async () => {
    const result = await deliver({ job: job({ locale: 'en' }), now: '2026-01-03T00:00:00.000Z' });
    const message = result.sent[0];
    assert.ok(message);
    const url = message.headers['List-Unsubscribe'];
    assert.match(url, /^<https:\/\/www\.mihaidaniel\.ro\/api\/recovery-email\/unsubscribe\?token=/);
    assert.equal(message.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    const token = decodeURIComponent(url.slice(url.indexOf('token=') + 6, -1));
    assert.deepEqual(verifyUnsubscribeToken(token, SECRET), {
      email: 'ana@example.com',
      locale: 'en',
    });
    assert.equal(message.subject, 'You can finish payment for the crypto consultation');
    assert.match(message.text, /Finish payment: https:\/\/buy\.stripe\.com\/recovery\?foo=1&bar=2/);
    assert.equal(message.text.includes('{{'), false);
  });
});

describe('unsubscribe token', () => {
  it('accepts a signed token and rejects tampering or the wrong secret', () => {
    const token = signUnsubscribeToken('  Ana@Example.com ', 'ro', SECRET);
    assert.ok(token);
    assert.deepEqual(verifyUnsubscribeToken(token, SECRET), {
      email: 'ana@example.com',
      locale: 'ro',
    });
    assert.equal(verifyUnsubscribeToken(token, 'other-secret'), null);
    assert.equal(verifyUnsubscribeToken(`${token}x`, SECRET), null);
    const [payload, sig] = token.split('.');
    assert.equal(verifyUnsubscribeToken(`${payload}.${sig.slice(0, -1)}a`, SECRET), null);
    assert.equal(signUnsubscribeToken('ana@example.com', 'en', '   '), null);
    assert.equal(verifyUnsubscribeToken(token, ''), null);
    assert.equal(verifyUnsubscribeToken('not-a-token', SECRET), null);
  });

  it('stores the unsubscribe flag as a hash, not the raw address', async () => {
    const commands: string[][] = [];
    const journal = createRecoveryJournal(
      {
        KV_REST_API_URL: 'https://example.upstash.io',
        KV_REST_API_TOKEN: 'token',
      },
      async (_url, init) => {
        commands.push(JSON.parse(String(init?.body)) as string[]);
        return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
      }
    );
    assert.ok(journal);
    await journal.unsubscribe('ana@example.com');
    const command = commands[0];
    assert.ok(command);
    assert.equal(command[0], 'SET');
    assert.match(command[1], /^recovery:v1:unsub:[a-f0-9]{64}$/);
    assert.equal(command.join(' ').includes('ana@example.com'), false);
  });
});
