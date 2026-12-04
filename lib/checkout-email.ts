/** Practical mailbox length (RFC 5321). Stripe accepts a longer string; this stays inside it. */
export const CHECKOUT_EMAIL_MAX_LENGTH = 254;

export const INVALID_CHECKOUT_EMAIL = 'Introdu un email valid.';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Shared by the consultancy page and POST /api/checkout.
 * Returns the trimmed address, or null when it cannot be sent to Stripe.
 */
export function parseCustomerEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (/[\u0000-\u001F\u007F]/.test(value)) return null;
  const email = value.trim();
  if (!email || email.length > CHECKOUT_EMAIL_MAX_LENGTH) return null;
  if (email.includes(' ')) return null;
  if (!EMAIL_RE.test(email)) return null;
  return email;
}

/** Consultancy checkout requires an email. Course checkout does not. */
export function checkoutEmailRejection(
  type: 'course' | 'consultancy',
  email: unknown
): string | null {
  if (type !== 'consultancy') return null;
  return parseCustomerEmail(email) ? null : INVALID_CHECKOUT_EMAIL;
}
