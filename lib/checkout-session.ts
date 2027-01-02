import { parseCustomerEmail } from './checkout-email';
import { assignRecoveryConsentMetadata } from './recovery-copy';
import {
  hasAttribution,
  sanitizeAttribution,
  toClientReferenceId,
  type Attribution,
} from './attribution';
import { assignGaCheckoutMetadata, type GaCheckoutStamp } from './ga4-mp';
import type { CheckoutLocale, CheckoutProductType } from './stripe';

type CheckoutLineItem = {
  quantity: number;
  price?: string;
  price_data?: {
    currency: string;
    unit_amount: number;
    product_data: {
      name: string;
      metadata?: Record<string, string>;
    };
  };
};

export type CheckoutSessionCreateParams = {
  mode: 'payment';
  allow_promotion_codes: true;
  line_items: CheckoutLineItem[];
  success_url: string;
  cancel_url: string;
  metadata: Record<string, string>;
  client_reference_id?: string;
  customer_email?: string;
  /** Set only for English pages. Romanian sessions keep Stripe's default locale. */
  locale?: 'en';
  after_expiration?: {
    recovery: {
      enabled: true;
      allow_promotion_codes: true;
    };
  };
};

/** Stripe metadata: key ≤ 40, value ≤ 500. https://docs.stripe.com/api/metadata */
export const STRIPE_METADATA_KEY_MAX = 40;
export const STRIPE_METADATA_VALUE_MAX = 500;
/** Path of the page that started checkout. Query and hash are not stored. */
export const START_PATH_MAX = 200;

const PRODUCTION_HOSTS = new Set(['mihaidaniel.ro', 'www.mihaidaniel.ro']);

function bareHostname(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const first = value.split(',')[0]?.trim();
  if (!first) return undefined;
  try {
    if (first.includes('://')) return new URL(first).hostname.toLowerCase();
  } catch {
    return undefined;
  }
  const withoutBrackets = first.startsWith('[')
    ? first.slice(1, first.indexOf(']'))
    : first.replace(/:\d+$/, '');
  const host = withoutBrackets.toLowerCase().replace(/\.$/, '');
  return host || undefined;
}

function isLocalHost(host: string | undefined): boolean {
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

/** Production, the configured site, or the host that received this checkout. */
export function isOwnCheckoutHost(
  hostname: string,
  options?: { baseUrl?: string; requestHost?: string | null }
): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host.includes('..')) return false;
  if (PRODUCTION_HOSTS.has(host)) return true;
  const baseHost = bareHostname(options?.baseUrl);
  const requestHost = bareHostname(options?.requestHost);
  if (baseHost && host === baseHost) return true;
  if (requestHost && host === requestHost) return true;
  return isLocalHost(host) && (isLocalHost(baseHost) || isLocalHost(requestHost));
}

/**
 * Pathname only. A client value may include a query or hash; both are cut.
 * A full URL is kept only when its host is ours.
 */
export function sanitizeStartPath(
  value: unknown,
  options?: { baseUrl?: string; requestHost?: string | null }
): string | undefined {
  if (typeof value !== 'string') return undefined;
  let cleaned = value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return undefined;

  if (/^[a-z][a-z0-9+.-]*:/i.test(cleaned) || cleaned.startsWith('//')) {
    let url: URL;
    try {
      url = new URL(cleaned);
    } catch {
      return undefined;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    if (!isOwnCheckoutHost(url.hostname, options)) return undefined;
    cleaned = url.pathname;
  } else {
    const cut = cleaned.search(/[?#]/);
    if (cut !== -1) cleaned = cleaned.slice(0, cut);
  }

  if (!cleaned.startsWith('/') || cleaned.startsWith('//')) return undefined;
  if (/[\\?#]/.test(cleaned) || cleaned.includes('://')) return undefined;
  return cleaned.slice(0, START_PATH_MAX) || undefined;
}

/** Client pathname wins. Referer is used only when its host is ours. */
export function resolveCheckoutStartPath(input: {
  startPath?: unknown;
  referer?: string | null;
  baseUrl?: string;
  requestHost?: string | null;
}): string | undefined {
  const fromClient = sanitizeStartPath(input.startPath, input);
  if (fromClient) return fromClient;
  if (!input.referer) return undefined;

  let url: URL;
  try {
    url = new URL(input.referer);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
  if (!isOwnCheckoutHost(url.hostname, input)) return undefined;
  return sanitizeStartPath(url.pathname, input);
}

/**
 * Manual bonus on the 200 EUR consultation. Not a Stripe product, coupon, or price.
 * Delivered by hand after payment.
 */
export const CONSULTANCY_BONUS_METADATA = 'wallet_check+qe_listing';

export function toStripeMetadataValue(value: string): string | undefined {
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, STRIPE_METADATA_VALUE_MAX);
}

function assignMetadata(
  metadata: Record<string, string>,
  key: string,
  value: string | undefined
): void {
  if (!value || key.length > STRIPE_METADATA_KEY_MAX) return;
  const clipped = toStripeMetadataValue(value);
  if (clipped) metadata[key] = clipped;
}

/**
 * Additive wrapper around the existing Checkout session.
 * Products, prices, mode, and promotion codes stay as they are.
 * Romanian return URLs stay on `/` and `/consultanta-crypto`. English checkout
 * returns to the same pages under `/en`, and the success URL still appends
 * Stripe's `{CHECKOUT_SESSION_ID}` so the page can verify the payment.
 *
 * Recovery is set only on the hosted consultancy session. This builder never
 * sets `ui_mode`, and it always sends `success_url` / `cancel_url`, which
 * Stripe rejects for embedded and custom Checkout. On API 2025-04-30.basil
 * the default UI is hosted, and `after_expiration` is rejected only when
 * `ui_mode` is custom (installed stripe SDK). `recovery.allow_promotion_codes`
 * follows the session, which already has `allow_promotion_codes: true`.
 *
 * `consent_collection.promotions` is not set. On this API version it is
 * documented as available only to US merchants. Forcing `auto` can make
 * `sessions.create` fail for a non-US account and take the payment button down.
 *
 * Metadata also records `business` (`mihaidaniel`), `start_path` (pathname of
 * the page that started checkout, at most 200 characters, no query or hash),
 * and `utm_term`. Empty values are omitted. `start_path` prefers the client
 * body and falls back to the Referer pathname only when that host is ours.
 */
export function buildCheckoutSessionCreateParams(input: {
  type: CheckoutProductType;
  baseUrl: string;
  lineItem: CheckoutLineItem;
  attribution?: Attribution;
  customerEmail?: string;
  locale?: CheckoutLocale;
  startPath?: unknown;
  referer?: string | null;
  requestHost?: string | null;
  /** Buyer checked the recovery-email box. Omitted from metadata otherwise. */
  recoveryConsent?: boolean;
  /** ISO-8601 consent time. Used only when recoveryConsent is true. */
  recoveryConsentAt?: string;
  /** Analytics consent (and GA client id) read from the checkout request cookies. */
  gaStamp?: GaCheckoutStamp;
}): CheckoutSessionCreateParams {
  const successPath =
    input.locale === 'en'
      ? input.type === 'consultancy'
        ? '/en/consultanta-crypto'
        : '/en'
      : input.type === 'consultancy'
        ? '/consultanta-crypto'
        : '/';
  const attribution = sanitizeAttribution(input.attribution);
  const metadata: Record<string, string> = { type: input.type };
  const email =
    input.type === 'consultancy' ? parseCustomerEmail(input.customerEmail) : null;

  if (input.type === 'consultancy') {
    assignMetadata(metadata, 'bonus', CONSULTANCY_BONUS_METADATA);
  }
  if (email) assignMetadata(metadata, 'customer_email', email);
  assignMetadata(metadata, 'utm_source', attribution.utm_source);
  assignMetadata(metadata, 'utm_medium', attribution.utm_medium);
  assignMetadata(metadata, 'utm_campaign', attribution.utm_campaign);
  assignMetadata(metadata, 'utm_content', attribution.utm_content);
  assignMetadata(metadata, 'utm_term', attribution.utm_term);
  assignMetadata(metadata, 'ref', attribution.ref);
  assignMetadata(metadata, 'landing_path', attribution.landing_path);
  assignMetadata(metadata, 'business', 'mihaidaniel');
  assignGaCheckoutMetadata(metadata, input.gaStamp);
  assignMetadata(
    metadata,
    'start_path',
    resolveCheckoutStartPath({
      startPath: input.startPath,
      referer: input.referer,
      baseUrl: input.baseUrl,
      requestHost: input.requestHost,
    })
  );

  const params: CheckoutSessionCreateParams = {
    mode: 'payment',
    allow_promotion_codes: true,
    line_items: [input.lineItem],
    success_url: `${input.baseUrl}${successPath}?success=true&type=${input.type}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.baseUrl}${successPath}?canceled=true`,
    metadata,
  };

  if (input.locale === 'en') {
    params.locale = 'en';
  }

  if (input.type === 'consultancy') {
    params.after_expiration = {
      recovery: {
        enabled: true,
        allow_promotion_codes: true,
      },
    };
    if (email) params.customer_email = email;
    assignRecoveryConsentMetadata(metadata, {
      locale: input.locale,
      recoveryConsent: input.recoveryConsent,
      recoveryConsentAt: input.recoveryConsentAt,
    });
  }

  const reference = toClientReferenceId(attribution);
  if (hasAttribution(attribution) && reference) {
    params.client_reference_id = reference;
  }

  return params;
}
