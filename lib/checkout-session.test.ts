import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkoutEmailRejection, parseCustomerEmail } from './checkout-email';
import {
  CONSULTANCY_BONUS_METADATA,
  STRIPE_METADATA_VALUE_MAX,
  buildCheckoutSessionCreateParams,
  toStripeMetadataValue,
} from './checkout-session';
import { CHECKOUT_PRODUCTS, buildCheckoutLineItem } from './stripe';

const BASE = 'https://www.mihaidaniel.ro';
const lineItem = { quantity: 1, price: 'price_consultancy' };
const email = 'ana@example.com';

describe('parseCustomerEmail', () => {
  it('accepts a trimmed address and rejects missing or invalid ones', () => {
    assert.equal(parseCustomerEmail('  ana@example.com  '), 'ana@example.com');
    assert.equal(parseCustomerEmail('Ana@Example.com'), 'Ana@Example.com');
    assert.equal(parseCustomerEmail(''), null);
    assert.equal(parseCustomerEmail('   '), null);
    assert.equal(parseCustomerEmail(undefined), null);
    assert.equal(parseCustomerEmail(null), null);
    assert.equal(parseCustomerEmail('not-an-email'), null);
    assert.equal(parseCustomerEmail('a@b'), null);
    assert.equal(parseCustomerEmail('ana@example.com\n'), null);
    assert.equal(parseCustomerEmail('ana example@example.com'), null);
    assert.equal(parseCustomerEmail(`${'a'.repeat(250)}@example.com`), null);
    assert.equal(checkoutEmailRejection('consultancy', ''), 'Introdu un email valid.');
    assert.equal(checkoutEmailRejection('consultancy', 'ana@example.com'), null);
    assert.equal(checkoutEmailRejection('course', undefined), null);
  });
});

describe('buildCheckoutSessionCreateParams', () => {
  it('keeps the consultancy price, mode, and return URLs', () => {
    const params = buildCheckoutSessionCreateParams({
      type: 'consultancy',
      baseUrl: BASE,
      lineItem,
      customerEmail: email,
    });

    assert.equal(params.mode, 'payment');
    assert.equal(params.allow_promotion_codes, true);
    assert.equal(params.line_items?.[0], lineItem);
    assert.equal(params.line_items?.[0]?.price, 'price_consultancy');
    assert.equal(
      params.cancel_url,
      `${BASE}/consultanta-crypto?canceled=true`
    );
    assert.equal(
      params.success_url,
      `${BASE}/consultanta-crypto?success=true&type=consultancy&session_id={CHECKOUT_SESSION_ID}`
    );
    assert.equal(params.customer_email, email);
    assert.equal(params.metadata.customer_email, email);
    assert.equal(params.metadata.bonus, CONSULTANCY_BONUS_METADATA);
    assert.equal(params.metadata.type, 'consultancy');
    assert.deepEqual(params.after_expiration, {
      recovery: { enabled: true, allow_promotion_codes: true },
    });
    assert.equal('consent_collection' in params, false);
    assert.equal(params.client_reference_id, undefined);
    assert.deepEqual(Object.keys(params).sort(), [
      'after_expiration',
      'allow_promotion_codes',
      'cancel_url',
      'customer_email',
      'line_items',
      'metadata',
      'mode',
      'success_url',
    ]);
  });

  it('keeps the course success and cancel paths', () => {
    const params = buildCheckoutSessionCreateParams({
      type: 'course',
      baseUrl: BASE,
      lineItem: { quantity: 1, price: 'price_course' },
    });
    assert.equal(
      params.success_url,
      `${BASE}/?success=true&type=course&session_id={CHECKOUT_SESSION_ID}`
    );
    assert.equal(params.cancel_url, `${BASE}/?canceled=true`);
    assert.equal('bonus' in params.metadata, false);
    assert.equal(params.customer_email, undefined);
    assert.equal(params.after_expiration, undefined);
    assert.equal('consent_collection' in params, false);
    assert.equal(params.metadata.business, 'mihaidaniel');
    assert.equal('start_path' in params.metadata, false);
    assert.equal('utm_term' in params.metadata, false);
    assert.deepEqual(params.metadata, { type: 'course', business: 'mihaidaniel' });
  });

  it('adds UTM metadata and a client reference without touching the price', () => {
    const params = buildCheckoutSessionCreateParams({
      type: 'consultancy',
      baseUrl: BASE,
      lineItem,
      customerEmail: email,
      attribution: {
        utm_source: '  x\n',
        utm_medium: 'bio',
        utm_campaign: 'c'.repeat(800),
        utm_content: 'pin-v1',
      },
    });

    assert.equal(params.metadata.type, 'consultancy');
    assert.equal(params.metadata.customer_email, email);
    assert.equal(params.metadata.bonus, CONSULTANCY_BONUS_METADATA);
    assert.equal(params.metadata.utm_source, 'x');
    assert.equal(params.metadata.utm_medium, 'bio');
    assert.equal(params.metadata.utm_campaign, 'c'.repeat(120));
    assert.equal(params.metadata.utm_content, 'pin-v1');
    assert.ok((params.metadata.utm_campaign?.length ?? 0) <= STRIPE_METADATA_VALUE_MAX);
    for (const [key, value] of Object.entries(params.metadata)) {
      assert.ok(key.length <= 40);
      assert.ok(value.length <= STRIPE_METADATA_VALUE_MAX);
    }
    assert.equal(toStripeMetadataValue(` ${'z'.repeat(800)}\n`)?.length, STRIPE_METADATA_VALUE_MAX);
    assert.equal(params.customer_email, email);
    assert.ok(params.client_reference_id?.startsWith('source:x|medium:bio|campaign:'));
    assert.ok(params.client_reference_id?.includes('c'.repeat(120)));
    assert.ok((params.client_reference_id?.length ?? 0) <= 200);
    assert.equal(params.line_items?.[0], lineItem);
    assert.equal(params.mode, 'payment');
  });

  it('uses the same catalog Price ID for EN and RO, and returns EN checkout to /en', () => {
    const previousConsultancy = process.env.STRIPE_PRICE_ID_CONSULTANCY;
    const previousCourse = process.env.STRIPE_PRICE_ID_COURSE;
    const consultancyPrice = 'price_consultancy_catalog';
    const coursePrice = 'price_course_catalog';
    process.env.STRIPE_PRICE_ID_CONSULTANCY = consultancyPrice;
    process.env.STRIPE_PRICE_ID_COURSE = coursePrice;
    try {
      const romanianConsultancy = buildCheckoutLineItem('consultancy');
      const englishConsultancy = buildCheckoutLineItem('consultancy');
      assert.deepEqual(englishConsultancy, romanianConsultancy);
      assert.equal(englishConsultancy.price, process.env[CHECKOUT_PRODUCTS.consultancy.priceIdEnv]);
      assert.equal(romanianConsultancy.price, consultancyPrice);
      assert.equal(englishConsultancy.price, romanianConsultancy.price);
      assert.equal(englishConsultancy.price_data, undefined);
      assert.equal(romanianConsultancy.price_data, undefined);

      const romanianCourse = buildCheckoutLineItem('course');
      const englishCourse = buildCheckoutLineItem('course');
      assert.deepEqual(englishCourse, romanianCourse);
      assert.equal(englishCourse.price, process.env[CHECKOUT_PRODUCTS.course.priceIdEnv]);
      assert.equal(englishCourse.price, coursePrice);
      assert.equal(englishCourse.price_data, undefined);
    } finally {
      if (previousConsultancy === undefined) delete process.env.STRIPE_PRICE_ID_CONSULTANCY;
      else process.env.STRIPE_PRICE_ID_CONSULTANCY = previousConsultancy;
      if (previousCourse === undefined) delete process.env.STRIPE_PRICE_ID_COURSE;
      else process.env.STRIPE_PRICE_ID_COURSE = previousCourse;
    }

    const sharedLine = { quantity: 1, price: consultancyPrice };
    const english = buildCheckoutSessionCreateParams({
      type: 'consultancy',
      baseUrl: BASE,
      lineItem: sharedLine,
      customerEmail: email,
      locale: 'en',
      attribution: { utm_source: 'x', utm_medium: 'bio', utm_campaign: 'consult' },
    });
    const romanian = buildCheckoutSessionCreateParams({
      type: 'consultancy',
      baseUrl: BASE,
      lineItem: sharedLine,
      customerEmail: email,
      attribution: { utm_source: 'x', utm_medium: 'bio', utm_campaign: 'consult' },
    });

    assert.equal(english.line_items?.[0]?.price, romanian.line_items?.[0]?.price);
    assert.equal(english.line_items?.[0]?.price_data, undefined);
    assert.equal(english.locale, 'en');
    assert.equal(romanian.locale, undefined);
    assert.equal('locale' in romanian, false);
    assert.equal(
      english.success_url,
      `${BASE}/en/consultanta-crypto?success=true&type=consultancy&session_id={CHECKOUT_SESSION_ID}`
    );
    assert.equal(english.cancel_url, `${BASE}/en/consultanta-crypto?canceled=true`);
    assert.equal(
      romanian.success_url,
      `${BASE}/consultanta-crypto?success=true&type=consultancy&session_id={CHECKOUT_SESSION_ID}`
    );
    assert.equal(romanian.cancel_url, `${BASE}/consultanta-crypto?canceled=true`);
    assert.equal(english.metadata.bonus, romanian.metadata.bonus);
    assert.equal(english.metadata.customer_email, email);
    assert.equal(english.metadata.utm_source, 'x');
    assert.equal(english.allow_promotion_codes, true);
    assert.equal('consent_collection' in english, false);
    assert.deepEqual(english.after_expiration, romanian.after_expiration);

    const englishCourse = buildCheckoutSessionCreateParams({
      type: 'course',
      baseUrl: BASE,
      lineItem: { quantity: 1, price: coursePrice },
      locale: 'en',
    });
    const romanianCourse = buildCheckoutSessionCreateParams({
      type: 'course',
      baseUrl: BASE,
      lineItem: { quantity: 1, price: coursePrice },
    });
    assert.equal(
      englishCourse.success_url,
      `${BASE}/en?success=true&type=course&session_id={CHECKOUT_SESSION_ID}`
    );
    assert.equal(englishCourse.cancel_url, `${BASE}/en?canceled=true`);
    assert.equal(
      romanianCourse.success_url,
      `${BASE}/?success=true&type=course&session_id={CHECKOUT_SESSION_ID}`
    );
    assert.equal(romanianCourse.cancel_url, `${BASE}/?canceled=true`);
    assert.equal(englishCourse.locale, 'en');
    assert.equal(romanianCourse.locale, undefined);
  });

  it('adds business, a sanitized start_path, and utm_term without changing existing metadata', () => {
    const baseline = buildCheckoutSessionCreateParams({
      type: 'consultancy',
      baseUrl: BASE,
      lineItem,
      customerEmail: email,
      attribution: {
        utm_source: 'x',
        utm_medium: 'bio',
        utm_campaign: 'consult',
        utm_content: 'pin-v1',
      },
    });
    const params = buildCheckoutSessionCreateParams({
      type: 'consultancy',
      baseUrl: BASE,
      lineItem,
      customerEmail: email,
      startPath: '/consultanta-crypto?utm_source=x&utm_term=wallet#oferta',
      referer: 'https://evil.example/stolen?q=1#hash',
      attribution: {
        utm_source: 'x',
        utm_medium: 'bio',
        utm_campaign: 'consult',
        utm_content: 'pin-v1',
        utm_term: '  wallet\n',
      },
    });

    assert.equal(params.metadata.business, 'mihaidaniel');
    assert.equal(params.metadata.start_path, '/consultanta-crypto');
    assert.equal(params.metadata.start_path?.includes('?'), false);
    assert.equal(params.metadata.start_path?.includes('#'), false);
    assert.equal(params.metadata.utm_term, 'wallet');
    assert.equal(params.metadata.type, baseline.metadata.type);
    assert.equal(params.metadata.customer_email, baseline.metadata.customer_email);
    assert.equal(params.metadata.bonus, baseline.metadata.bonus);
    assert.equal(params.metadata.utm_source, baseline.metadata.utm_source);
    assert.equal(params.metadata.utm_medium, baseline.metadata.utm_medium);
    assert.equal(params.metadata.utm_campaign, baseline.metadata.utm_campaign);
    assert.equal(params.metadata.utm_content, baseline.metadata.utm_content);
    assert.equal(params.customer_email, email);
    assert.equal(params.line_items?.[0], lineItem);
    assert.equal(params.line_items?.[0]?.price, 'price_consultancy');
    assert.equal(params.success_url, baseline.success_url);
    assert.equal(params.cancel_url, baseline.cancel_url);
    assert.equal(params.locale, baseline.locale);
    assert.equal(params.allow_promotion_codes, true);
    assert.equal('consent_collection' in params, false);
    assert.deepEqual(params.after_expiration, baseline.after_expiration);
    assert.equal(
      params.client_reference_id,
      'source:x|medium:bio|campaign:consult|content:pin-v1|term:wallet'
    );
    for (const [key, value] of Object.entries(params.metadata)) {
      assert.ok(key.length <= 40);
      assert.ok(value.length > 0);
      assert.ok(value.length <= STRIPE_METADATA_VALUE_MAX);
    }
    assert.ok((params.metadata.start_path?.length ?? 0) <= 200);

    const english = buildCheckoutSessionCreateParams({
      type: 'consultancy',
      baseUrl: BASE,
      lineItem,
      customerEmail: email,
      locale: 'en',
      startPath: '/en/consultanta-crypto?x=1',
      attribution: { utm_term: 'keyword' },
    });
    assert.equal(english.locale, 'en');
    assert.equal(
      english.success_url,
      `${BASE}/en/consultanta-crypto?success=true&type=consultancy&session_id={CHECKOUT_SESSION_ID}`
    );
    assert.equal(english.cancel_url, `${BASE}/en/consultanta-crypto?canceled=true`);
    assert.equal(english.metadata.start_path, '/en/consultanta-crypto');
    assert.equal(english.metadata.utm_term, 'keyword');
    assert.equal(english.metadata.business, 'mihaidaniel');
    assert.equal(english.metadata.bonus, CONSULTANCY_BONUS_METADATA);
    assert.equal(english.metadata.customer_email, email);
  });

  it('caps start_path at 200 characters and ignores an external referer', () => {
    const long = buildCheckoutSessionCreateParams({
      type: 'course',
      baseUrl: BASE,
      lineItem: { quantity: 1, price: 'price_course' },
      startPath: `/${'a'.repeat(250)}?utm_source=x#section`,
      referer: 'https://evil.example/phish?x=1#y',
    });
    assert.equal(long.metadata.start_path, `/${'a'.repeat(199)}`);
    assert.equal(long.metadata.start_path?.length, 200);
    assert.equal(long.metadata.start_path?.includes('?'), false);
    assert.equal(long.metadata.start_path?.includes('#'), false);
    assert.equal(long.metadata.business, 'mihaidaniel');
    assert.equal('utm_term' in long.metadata, false);
    assert.equal(long.metadata.type, 'course');
    assert.equal('bonus' in long.metadata, false);

    const external = buildCheckoutSessionCreateParams({
      type: 'consultancy',
      baseUrl: BASE,
      lineItem,
      customerEmail: email,
      referer: 'https://evil.example/consultanta-crypto?utm_term=leak#top',
      attribution: { utm_term: '   ' },
    });
    assert.equal('start_path' in external.metadata, false);
    assert.equal('utm_term' in external.metadata, false);
    assert.equal(external.metadata.business, 'mihaidaniel');
    assert.equal(external.metadata.customer_email, email);
    assert.equal(external.metadata.bonus, CONSULTANCY_BONUS_METADATA);
    assert.equal(external.metadata.type, 'consultancy');
    assert.equal('utm_source' in external.metadata, false);
    assert.equal(external.success_url, `${BASE}/consultanta-crypto?success=true&type=consultancy&session_id={CHECKOUT_SESSION_ID}`);
    assert.equal(external.cancel_url, `${BASE}/consultanta-crypto?canceled=true`);
    assert.equal('consent_collection' in external, false);

    const fromReferer = buildCheckoutSessionCreateParams({
      type: 'course',
      baseUrl: BASE,
      lineItem: { quantity: 1, price: 'price_course' },
      referer: 'https://www.mihaidaniel.ro/en/consultanta-crypto?utm_source=x#oferta',
    });
    assert.equal(fromReferer.metadata.start_path, '/en/consultanta-crypto');

    const apex = buildCheckoutSessionCreateParams({
      type: 'course',
      baseUrl: BASE,
      lineItem: { quantity: 1, price: 'price_course' },
      referer: 'https://mihaidaniel.ro/curs?q=1',
    });
    assert.equal(apex.metadata.start_path, '/curs');

    const clientWins = buildCheckoutSessionCreateParams({
      type: 'course',
      baseUrl: BASE,
      lineItem: { quantity: 1, price: 'price_course' },
      startPath: '/consultanta-crypto?from=body#x',
      referer: 'https://www.mihaidaniel.ro/other?q=1',
    });
    assert.equal(clientWins.metadata.start_path, '/consultanta-crypto');

    const preview = buildCheckoutSessionCreateParams({
      type: 'course',
      baseUrl: BASE,
      lineItem: { quantity: 1, price: 'price_course' },
      requestHost: 'mihaidaniel-ro-git-feature.vercel.app',
      referer: 'https://mihaidaniel-ro-git-feature.vercel.app/consultanta-crypto?x=1#y',
    });
    assert.equal(preview.metadata.start_path, '/consultanta-crypto');

    const foreignHost = buildCheckoutSessionCreateParams({
      type: 'course',
      baseUrl: BASE,
      lineItem: { quantity: 1, price: 'price_course' },
      requestHost: 'www.mihaidaniel.ro',
      referer: 'https://other-project.vercel.app/consultanta-crypto',
    });
    assert.equal('start_path' in foreignHost.metadata, false);
  });
});

describe('checkout source: ref and landing_path', () => {
  it('stores ref and landing_path in metadata and ref in client_reference_id', () => {
    const params = buildCheckoutSessionCreateParams({
      type: 'consultancy',
      baseUrl: BASE,
      lineItem,
      customerEmail: email,
      startPath: '/consultanta-crypto',
      attribution: {
        utm_source: 'cto-test',
        utm_campaign: 'consultanta-1on1',
        utm_content: 'clip-1',
        ref: 'bio',
        landing_path: '/?utm_source=cto-test',
      },
    });
    assert.equal(params.metadata.utm_source, 'cto-test');
    assert.equal(params.metadata.utm_campaign, 'consultanta-1on1');
    assert.equal(params.metadata.utm_content, 'clip-1');
    assert.equal(params.metadata.ref, 'bio');
    assert.equal(params.metadata.landing_path, '/');
    assert.equal(params.metadata.customer_email, email);
    assert.equal(
      params.client_reference_id,
      'source:cto-test|campaign:consultanta-1on1|content:clip-1|ref:bio'
    );
    assert.equal('consent_collection' in params, false);
  });

  it('keeps landing_path when the visit has no campaign', () => {
    const params = buildCheckoutSessionCreateParams({
      type: 'consultancy',
      baseUrl: BASE,
      lineItem,
      customerEmail: email,
      attribution: { landing_path: '/consultanta-crypto' },
    });
    assert.equal(params.metadata.landing_path, '/consultanta-crypto');
    assert.equal(params.client_reference_id, undefined);
  });
});
