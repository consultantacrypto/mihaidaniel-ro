import { NextResponse } from 'next/server';
import { resolveRequestAttribution } from '@/lib/attribution';
import { checkoutEmailRejection, parseCustomerEmail } from '@/lib/checkout-email';
import { readConsentFromCookieHeader } from '@/lib/consent';
import { gaCheckoutStamp } from '@/lib/ga4-mp';
import { buildCheckoutSessionCreateParams } from '@/lib/checkout-session';
import {
  getStripe,
  buildCheckoutLineItem,
  isCheckoutLocale,
  type CheckoutProductType,
} from '@/lib/stripe';

export const dynamic = 'force-dynamic';

function isCheckoutProductType(value: unknown): value is CheckoutProductType {
  return value === 'course' || value === 'consultancy';
}

export async function POST(request: Request) {
  try {
    if (!process.env.STRIPE_SECRET_KEY) {
      console.error('[checkout] STRIPE_SECRET_KEY lipsește');
      return NextResponse.json(
        { error: 'Configurare plată indisponibilă.' },
        { status: 500 }
      );
    }

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;
    if (!baseUrl) {
      console.error('[checkout] NEXT_PUBLIC_BASE_URL lipsește');
      return NextResponse.json(
        { error: 'Configurare URL indisponibilă.' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const {
      type,
      attribution: rawAttribution,
      email: rawEmail,
      locale: rawLocale,
      recoveryConsent: rawRecoveryConsent,
      start_path: rawStartPath,
    } = body as {
      type?: unknown;
      attribution?: unknown;
      email?: unknown;
      locale?: unknown;
      recoveryConsent?: unknown;
      start_path?: unknown;
    };

    if (!isCheckoutProductType(type)) {
      return NextResponse.json(
        { error: 'Tip de produs invalid.' },
        { status: 400 }
      );
    }

    const emailError = checkoutEmailRejection(type, rawEmail);
    if (emailError) {
      return NextResponse.json({ error: emailError }, { status: 400 });
    }
    const customerEmail =
      type === 'consultancy' ? parseCustomerEmail(rawEmail) ?? undefined : undefined;
    const locale = isCheckoutLocale(rawLocale) ? rawLocale : 'ro';

    let attribution = {};
    try {
      attribution = resolveRequestAttribution(
        rawAttribution,
        request.headers.get('cookie')
      );
    } catch (error) {
      console.error('[checkout] Atribuirea UTM a fost ignorată:', error);
    }

    // Stamp the analytics choice so the Stripe webhook can send purchase to GA4
    // only for visitors who accepted analytics. Never blocks the payment.
    let gaStamp;
    try {
      const cookieHeader = request.headers.get('cookie');
      gaStamp = gaCheckoutStamp(
        readConsentFromCookieHeader(cookieHeader)?.analytics ?? null,
        cookieHeader
      );
    } catch (error) {
      console.error('[checkout] Consimțământul GA a fost ignorat:', error);
    }

    const session = await getStripe().checkout.sessions.create(
      buildCheckoutSessionCreateParams({
        type,
        baseUrl,
        lineItem: buildCheckoutLineItem(type),
        attribution,
        customerEmail,
        locale,
        startPath: rawStartPath,
        referer: request.headers.get('referer'),
        requestHost: request.headers.get('x-forwarded-host') ?? request.headers.get('host'),
        recoveryConsent: type === 'consultancy' && rawRecoveryConsent === true,
        recoveryConsentAt:
          type === 'consultancy' && rawRecoveryConsent === true
            ? new Date().toISOString()
            : undefined,
        gaStamp,
      })
    );

    if (!session.url) {
      console.error('[checkout] Sesiunea Stripe nu a returnat URL');
      return NextResponse.json(
        { error: 'Nu am putut genera linkul de plată.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ url: session.url });
  } catch (error) {
    // Expunem mesajul real de la Stripe in log-urile serverului pentru debug.
    const stripeError = error as {
      type?: string;
      code?: string;
      statusCode?: number;
      message?: string;
      raw?: { message?: string };
    };
    console.error('[Stripe Checkout Error]:', {
      message: stripeError?.message,
      type: stripeError?.type,
      code: stripeError?.code,
      statusCode: stripeError?.statusCode,
      raw: stripeError?.raw?.message,
      error,
    });
    return NextResponse.json(
      { error: 'Plata nu a putut fi inițiată. Încearcă din nou.' },
      { status: 500 }
    );
  }
}
