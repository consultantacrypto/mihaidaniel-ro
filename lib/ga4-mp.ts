import { GA_MEASUREMENT_ID } from './consent';
import { purchaseEventFromSession, type CheckoutSessionLike } from './purchase-event';

/**
 * GA4 Measurement Protocol, server-side purchase from the Stripe webhook.
 *
 * Consent: the browser sends analytics only after Accept. The webhook has no
 * browser cookies, so /api/checkout stamps the consent choice (and the GA
 * client id, when the _ga cookie exists) into the Stripe session metadata.
 * The purchase is sent only when that stamp says "granted".
 *
 * Guard: without GA4_API_SECRET the sender does nothing.
 * Dedupe: transaction_id is the Stripe Checkout session id, the same id the
 * success page sends from the browser, so GA4 counts one purchase.
 */

export const GA_CONSENT_METADATA_KEY = 'ga_consent';
export const GA_CLIENT_ID_METADATA_KEY = 'ga_client_id';

const GA_CLIENT_ID_RE = /^\d{1,20}\.\d{1,20}$/;
const MP_TIMEOUT_MS = 4000;

export type GaCheckoutStamp = {
  consent: 'granted' | 'denied' | null;
  clientId?: string;
};

function readCookie(header: string | null | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    if (trimmed.slice(0, eq) !== name) continue;
    const raw = trimmed.slice(eq + 1);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
}

/** GA client id from the _ga cookie: GA1.1.<a>.<b> -> "<a>.<b>". */
export function gaClientIdFromCookieHeader(header: string | null | undefined): string | undefined {
  const value = readCookie(header, '_ga');
  if (!value) return undefined;
  const parts = value.trim().split('.');
  if (parts.length < 4) return undefined;
  const clientId = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  return GA_CLIENT_ID_RE.test(clientId) ? clientId : undefined;
}

/**
 * Consent stamp for a checkout request. `consent` comes from the consent
 * cookie reader; the client id is kept only when analytics was granted.
 */
export function gaCheckoutStamp(
  consent: 'granted' | 'denied' | null | undefined,
  cookieHeader: string | null | undefined
): GaCheckoutStamp {
  if (consent !== 'granted') {
    return { consent: consent === 'denied' ? 'denied' : null };
  }
  const clientId = gaClientIdFromCookieHeader(cookieHeader);
  return clientId ? { consent: 'granted', clientId } : { consent: 'granted' };
}

/** Adds the stamp to Stripe metadata. Additive: existing keys are untouched. */
export function assignGaCheckoutMetadata(
  metadata: Record<string, string>,
  stamp: GaCheckoutStamp | undefined
): void {
  if (!stamp || !stamp.consent) return;
  metadata[GA_CONSENT_METADATA_KEY] = stamp.consent;
  if (stamp.consent === 'granted' && stamp.clientId && GA_CLIENT_ID_RE.test(stamp.clientId)) {
    metadata[GA_CLIENT_ID_METADATA_KEY] = stamp.clientId;
  }
}

/** Stable numeric fallback client id when the browser had no _ga cookie. */
export function fallbackClientId(seed: string): string {
  let a = 2166136261;
  let b = 5381;
  for (let i = 0; i < seed.length; i += 1) {
    const c = seed.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619) >>> 0;
    b = (Math.imul(b, 33) ^ c) >>> 0;
  }
  return `${a}.${b}`;
}

export type GaPurchaseSession = CheckoutSessionLike & {
  metadata?: (CheckoutSessionLike['metadata'] & Record<string, string | null | undefined>) | null;
};

export type MpPurchaseBody = {
  client_id: string;
  events: Array<{
    name: 'purchase';
    params: {
      transaction_id: string;
      value: number;
      currency: string;
      engagement_time_msec: number;
      items: Array<{ item_id: string; item_name: string; price: number; quantity: number }>;
    };
  }>;
};

export type MpPurchaseDecision =
  | { send: true; body: MpPurchaseBody }
  | { send: false; reason: 'no_secret' | 'not_paid' | 'no_consent' };

export function buildGaPurchase(
  session: GaPurchaseSession,
  apiSecret: string | null | undefined
): MpPurchaseDecision {
  if (!apiSecret || !apiSecret.trim()) return { send: false, reason: 'no_secret' };
  const purchase = purchaseEventFromSession(session);
  if (!purchase) return { send: false, reason: 'not_paid' };
  const metadata = session.metadata ?? {};
  if (metadata[GA_CONSENT_METADATA_KEY] !== 'granted') return { send: false, reason: 'no_consent' };

  const stored = metadata[GA_CLIENT_ID_METADATA_KEY];
  const clientId =
    typeof stored === 'string' && GA_CLIENT_ID_RE.test(stored)
      ? stored
      : fallbackClientId(purchase.transactionId);

  return {
    send: true,
    body: {
      client_id: clientId,
      events: [
        {
          name: 'purchase',
          params: {
            transaction_id: purchase.transactionId,
            value: purchase.value,
            currency: purchase.currency,
            engagement_time_msec: 1,
            items: [
              {
                item_id: purchase.productType,
                item_name: purchase.itemName,
                price: purchase.value,
                quantity: 1,
              },
            ],
          },
        },
      ],
    },
  };
}

export type MpSendResult = 'sent' | 'skipped' | 'failed';

/**
 * Sends the purchase to GA4. Never throws: a tracking failure must not make
 * the Stripe webhook fail (Stripe would retry and the confirmation email
 * could be sent twice).
 */
export async function sendGaPurchaseFromWebhook(
  session: GaPurchaseSession,
  options?: {
    apiSecret?: string | null;
    measurementId?: string;
    fetchImpl?: typeof fetch;
    log?: (message: string, fields?: Record<string, unknown>) => void;
  }
): Promise<MpSendResult> {
  const log = options?.log ?? ((message, fields) => console.info(message, fields ?? {}));
  try {
    const apiSecret =
      options && 'apiSecret' in options ? options.apiSecret : process.env.GA4_API_SECRET;
    const decision = buildGaPurchase(session, apiSecret);
    if (!decision.send) {
      if (decision.reason !== 'no_secret') {
        log('[ga4-mp] purchase netrimis', { reason: decision.reason, sessionId: session.id });
      }
      return 'skipped';
    }
    const measurementId = options?.measurementId ?? GA_MEASUREMENT_ID;
    const url =
      'https://www.google-analytics.com/mp/collect?measurement_id=' +
      encodeURIComponent(measurementId) +
      '&api_secret=' +
      encodeURIComponent(String(apiSecret).trim());
    const doFetch = options?.fetchImpl ?? fetch;
    const response = await doFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(decision.body),
      signal: AbortSignal.timeout(MP_TIMEOUT_MS),
    });
    if (!response.ok) {
      log('[ga4-mp] purchase eșuat', { status: response.status, sessionId: session.id });
      return 'failed';
    }
    log('[ga4-mp] purchase trimis', {
      sessionId: session.id,
      transactionId: decision.body.events[0]?.params.transaction_id,
    });
    return 'sent';
  } catch {
    log('[ga4-mp] purchase eșuat', { sessionId: session.id });
    return 'failed';
  }
}
