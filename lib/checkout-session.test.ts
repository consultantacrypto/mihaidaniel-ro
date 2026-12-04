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
    assert.deepEqual(params.metadata, { type: 'course' });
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
});
