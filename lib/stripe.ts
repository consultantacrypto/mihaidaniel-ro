import Stripe from 'stripe';

const STRIPE_API_VERSION = '2025-04-30.basil' as const;

let stripeClient: Stripe | undefined;

/** Lazy init — evită evaluarea cheii Stripe la build-time (Vercel). */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error('STRIPE_SECRET_KEY is not configured');
  }
  if (!stripeClient) {
    stripeClient = new Stripe(key, { apiVersion: STRIPE_API_VERSION });
  }
  return stripeClient;
}

export type CheckoutProductType = 'course' | 'consultancy';
export type CheckoutLocale = 'ro' | 'en';

export const CHECKOUT_CURRENCY = 'eur';

export const CHECKOUT_PRODUCTS: Record<
  CheckoutProductType,
  { name: string; unitAmount: number; priceIdEnv: string }
> = {
  course: {
    name: 'Curs Trading Crypto Premium',
    unitAmount: 25000, // 250 EUR
    priceIdEnv: 'STRIPE_PRICE_ID_COURSE',
  },
  consultancy: {
    name: 'Consultanță Crypto VIP (1h)',
    unitAmount: 20000, // 200 EUR
    priceIdEnv: 'STRIPE_PRICE_ID_CONSULTANCY',
  },
};

/** English Checkout copy. Amounts stay on CHECKOUT_PRODUCTS. */
export const EN_CHECKOUT_PRODUCTS: Record<
  CheckoutProductType,
  { name: string; description: string }
> = {
  course: {
    name: 'Premium Crypto Trading Course',
    description: 'Premium crypto trading course.',
  },
  consultancy: {
    name: 'Crypto Consultation',
    description: 'Private 60-minute VIP crypto consultation.',
  },
};

export function isCheckoutLocale(value: unknown): value is CheckoutLocale {
  return value === 'ro' || value === 'en';
}

/**
 * Preferă Price ID-uri din catalogul Stripe (Live/Test) pentru compatibilitate
 * cu cupoanele care au restricție applies_to.products.
 * Fallback: price_data (funcționează doar cu cupoane fără restricție de produs).
 */
export function buildCheckoutLineItem(
  type: CheckoutProductType,
  locale: CheckoutLocale = 'ro'
): Stripe.Checkout.SessionCreateParams.LineItem {
  const product = CHECKOUT_PRODUCTS[type];

  // A catalog Price cannot rename the product. English checkout uses price_data
  // at the same unit amount so the session shows an English name and description.
  if (locale === 'en') {
    const copy = EN_CHECKOUT_PRODUCTS[type];
    return {
      quantity: 1,
      price_data: {
        currency: CHECKOUT_CURRENCY,
        unit_amount: product.unitAmount,
        product_data: {
          name: copy.name,
          description: copy.description,
          metadata: {
            checkout_type: type,
          },
        },
      },
    };
  }

  const catalogPriceId = process.env[product.priceIdEnv]?.trim();

  if (catalogPriceId) {
    return {
      quantity: 1,
      price: catalogPriceId,
    };
  }

  return {
    quantity: 1,
    price_data: {
      currency: CHECKOUT_CURRENCY,
      unit_amount: product.unitAmount,
      product_data: {
        name: product.name,
        metadata: {
          checkout_type: type,
        },
      },
    },
  };
}
