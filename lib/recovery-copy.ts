import { escapeHtml } from './html';

/**
 * Contractual copy for the consultancy payment reminder.
 * Tests lock these strings. Do not paraphrase them.
 */

export const RECOVERY_SUBJECT = {
  ro: 'Poți relua plata pentru consultanța crypto',
  en: 'You can finish payment for the crypto consultation',
} as const;

export const RECOVERY_TEXT = {
  ro: [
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
  ].join('\n'),
  en: [
    'Hi,',
    '',
    'You started checkout for the one-hour crypto consultation (€200), but the payment wasn’t completed. If you’d still like to book it, you can use the link below. It’s valid for 30 days, and the price stays the same.',
    '',
    'Finish payment: {{RECOVERY_URL}}',
    '',
    'If you’ve changed your mind, that’s completely fine. You don’t need to do anything.',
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
  ].join('\n'),
} as const;

export const RECOVERY_CONSENT_TEXT = {
  ro: 'Sunt de acord ca Mihai Daniel / QuickExit, LLC să îmi trimită un email de reamintire dacă nu finalizez plata consultanței. Mă pot dezabona oricând.',
  en: 'I agree that Mihai Daniel / QuickExit, LLC may email me a reminder if I don’t finish paying for the consultation. I can unsubscribe at any time.',
} as const;

export const UNSUBSCRIBE_CONFIRMATION = {
  ro: 'Te-am scos din lista de reminder-e de plată. Nu vei mai primi acest tip de email.',
  en: 'You’ve been unsubscribed from payment reminders.',
} as const;

export const RECOVERY_PRIVACY = {
  ro: 'Emailul de reamintire pentru plata consultanței se trimite doar cu acord. Este un singur email, cu dezabonare oricând. Adresa de email și data acordului se păstrează 30 de zile.',
  en: 'The payment reminder is sent only with consent. It is a single email, and you can unsubscribe at any time. The email address and the date of consent are kept for 30 days.',
} as const;

export const PREVIEW_RECOVERY_URL = 'https://example.invalid/recovery';
export const PREVIEW_UNSUBSCRIBE_URL = 'https://example.invalid/unsubscribe';

export type RecoveryLocale = 'ro' | 'en';

export function isRecoveryLocale(value: unknown): value is RecoveryLocale {
  return value === 'ro' || value === 'en';
}

/** Preview is for Dani. Production must not expose the dummy email. */
export function isRecoveryPreviewBlocked(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV === 'production';
}

type TextPart = string | { url: string };

function formatBlock(block: string, urls: string[]): string {
  let parts: TextPart[] = [block];
  for (const url of urls) {
    const next: TextPart[] = [];
    for (const part of parts) {
      if (typeof part !== 'string') {
        next.push(part);
        continue;
      }
      const bits = part.split(url);
      bits.forEach((bit, index) => {
        if (bit) next.push(bit);
        if (index < bits.length - 1) next.push({ url });
      });
    }
    parts = next;
  }
  return parts
    .map((part) =>
      typeof part === 'string'
        ? escapeHtml(part)
        : `<a href="${escapeHtml(part.url)}">${escapeHtml(part.url)}</a>`
    )
    .join('')
    .replaceAll('\n', '<br>');
}

/** Simple HTML of the same text. The visible words stay exact. */
export function recoveryEmailHtml(text: string, recoveryUrl: string, unsubscribeUrl: string): string {
  const urls = [recoveryUrl, unsubscribeUrl];
  const body = text
    .split('\n\n')
    .map((block) => `<p>${formatBlock(block, urls)}</p>`)
    .join('');
  return `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#111;">${body}</div>`;
}

export function renderRecoveryEmail(
  locale: RecoveryLocale,
  recoveryUrl: string,
  unsubscribeUrl: string
): { subject: string; text: string; html: string } {
  const text = RECOVERY_TEXT[locale]
    .replaceAll('{{RECOVERY_URL}}', recoveryUrl)
    .replaceAll('{{UNSUBSCRIBE_URL}}', unsubscribeUrl);
  return {
    subject: RECOVERY_SUBJECT[locale],
    text,
    html: recoveryEmailHtml(text, recoveryUrl, unsubscribeUrl),
  };
}

export function recoveryListUnsubscribeHeaders(unsubscribeUrl: string): Record<string, string> {
  return {
    'List-Unsubscribe': `<${unsubscribeUrl}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

export function recoveryPreviewDocument(locale: RecoveryLocale): string {
  const email = renderRecoveryEmail(locale, PREVIEW_RECOVERY_URL, PREVIEW_UNSUBSCRIBE_URL);
  return `<!DOCTYPE html><html lang="${locale}"><head><meta charset="utf-8"><title>${escapeHtml(email.subject)}</title></head><body style="margin:0;background:#f6f7f9;color:#111;font-family:Arial,sans-serif;"><main style="max-width:40rem;margin:0 auto;padding:2rem 1.25rem;"><p style="margin:0 0 1rem;font-size:14px;color:#444;">${escapeHtml(email.subject)}</p>${email.html}</main></body></html>`;
}

function confirmationDocument(locale: RecoveryLocale, text: string): string {
  return `<!DOCTYPE html><html lang="${locale}"><head><meta charset="utf-8"><title>${escapeHtml(text)}</title></head><body style="margin:0;background:#020617;color:#ffffff;font-family:Arial,sans-serif;"><main style="max-width:36rem;margin:0 auto;padding:4rem 1.5rem;line-height:1.6;"><p>${escapeHtml(text)}</p></main></body></html>`;
}

export function unsubscribeConfirmationHtml(locale: RecoveryLocale): string {
  return confirmationDocument(locale, UNSUBSCRIBE_CONFIRMATION[locale]);
}

export function unsubscribeInvalidHtml(): string {
  return confirmationDocument('ro', 'Linkul de dezabonare nu este valid.');
}

/**
 * Consultancy session metadata only. `recovery_consent` is sent solely when
 * the box was checked. `consent_collection` is never set here.
 */
export function assignRecoveryConsentMetadata(
  metadata: Record<string, string>,
  input: {
    locale?: string;
    recoveryConsent?: boolean;
    recoveryConsentAt?: string;
  }
): void {
  if (input.locale === 'ro' || input.locale === 'en') {
    metadata.locale = input.locale;
  }
  if (input.recoveryConsent !== true) return;
  metadata.recovery_consent = 'true';
  const parsed = input.recoveryConsentAt ? Date.parse(input.recoveryConsentAt) : Number.NaN;
  metadata.recovery_consent_at = new Date(Number.isNaN(parsed) ? Date.now() : parsed).toISOString();
}
