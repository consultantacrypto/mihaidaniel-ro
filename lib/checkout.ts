import { captureAttributionFromLocation } from '@/lib/attribution';
import {
  trackBeginCheckout,
  trackBuyConsultancy,
  trackBuyCourse,
  waitForGoogleAnalytics,
} from '@/lib/analytics';
import { CheckoutEmailError, INVALID_CHECKOUT_EMAIL, parseCustomerEmail } from '@/lib/checkout-email';
import type { CheckoutLocale, CheckoutProductType } from '@/lib/stripe';

type CheckoutResponse = { url: string };
type CheckoutErrorResponse = { error: string };

export async function startCheckout(
  type: CheckoutProductType,
  trackingLabel = 'Stripe',
  options?: { email?: string; locale?: CheckoutLocale; recoveryConsent?: boolean }
): Promise<void> {
  const email = type === 'consultancy' ? parseCustomerEmail(options?.email) : null;
  if (type === 'consultancy' && !email) {
    throw new CheckoutEmailError();
  }

  // Fire-and-forget analytics — NEVER allow it to block the Stripe redirect.
  try {
    if (type === 'consultancy') {
      trackBuyConsultancy(trackingLabel);
    } else {
      trackBuyCourse(trackingLabel);
    }
    trackBeginCheckout(type);
  } catch (error) {
    console.error('[checkout] Tracking failed (ignored):', error);
  }

  let attribution = {};
  try {
    attribution = captureAttributionFromLocation();
  } catch (error) {
    console.error('[checkout] UTM capture failed (ignored):', error);
  }

  const startPath = readCheckoutStartPath();
  const response = await fetch('/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type,
      attribution,
      ...(email ? { email } : {}),
      ...(options?.locale === 'en' ? { locale: 'en' } : {}),
      ...(startPath ? { start_path: startPath } : {}),
      ...(options?.recoveryConsent === true ? { recoveryConsent: true } : {}),
    }),
  });

  let data: CheckoutResponse | CheckoutErrorResponse;
  try {
    data = await response.json();
  } catch {
    throw new Error('Răspuns invalid de la server.');
  }

  if (!response.ok || !('url' in data) || !data.url) {
    const message =
      'error' in data && data.error
        ? data.error
        : 'Nu am putut porni plata. Încearcă din nou.';
    if (response.status === 400 && message === INVALID_CHECKOUT_EMAIL) {
      throw new CheckoutEmailError();
    }
    throw new Error(message);
  }

  // Give a still-loading GA4 a short moment to deliver begin_checkout.
  try {
    await waitForGoogleAnalytics();
  } catch (error) {
    console.error('[checkout] GA wait failed (ignored):', error);
  }

  window.location.href = data.url;
}

/** Page that started checkout. Query and hash stay off this value. */
function readCheckoutStartPath(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const path = window.location.pathname;
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return undefined;
  return path;
}
