import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  GA_CLIENT_ID_METADATA_KEY,
  GA_CONSENT_METADATA_KEY,
  assignGaCheckoutMetadata,
  buildGaPurchase,
  fallbackClientId,
  gaCheckoutStamp,
  gaClientIdFromCookieHeader,
  sendGaPurchaseFromWebhook,
} from './ga4-mp';
import { buildCheckoutSessionCreateParams } from './checkout-session';

const paidCourse = {
  id: 'cs_test_course123',
  payment_status: 'paid',
  amount_total: 25000,
  currency: 'eur',
  metadata: { type: 'course', ga_consent: 'granted', ga_client_id: '111.222' },
  customer_details: { email: 'ana@example.com' },
};

describe('GA client id and consent stamp', () => {
  it('reads the client id from the _ga cookie', () => {
    assert.equal(
      gaClientIdFromCookieHeader('md_consent=1.granted.1779000000000; _ga=GA1.1.111.222'),
      '111.222'
    );
    assert.equal(gaClientIdFromCookieHeader('_ga=GA1.2.333.444; other=1'), '333.444');
    assert.equal(gaClientIdFromCookieHeader('_ga=broken'), undefined);
    assert.equal(gaClientIdFromCookieHeader(null), undefined);
  });

  it('keeps the client id only when analytics was granted', () => {
    const cookie = '_ga=GA1.1.111.222';
    assert.deepEqual(gaCheckoutStamp('granted', cookie), { consent: 'granted', clientId: '111.222' });
    assert.deepEqual(gaCheckoutStamp('granted', ''), { consent: 'granted' });
    assert.deepEqual(gaCheckoutStamp('denied', cookie), { consent: 'denied' });
    assert.deepEqual(gaCheckoutStamp(null, cookie), { consent: null });
  });

  it('stamps metadata without touching UTM or type', () => {
    const params = buildCheckoutSessionCreateParams({
      type: 'course',
      baseUrl: 'https://www.mihaidaniel.ro',
      lineItem: { quantity: 1, price: 'price_course' },
      attribution: { utm_source: 'youtube', utm_medium: 'desc', ref: 'bio' },
      gaStamp: { consent: 'granted', clientId: '111.222' },
    });
    assert.equal(params.metadata.type, 'course');
    assert.equal(params.metadata.utm_source, 'youtube');
    assert.equal(params.metadata.utm_medium, 'desc');
    assert.equal(params.metadata.ref, 'bio');
    assert.equal(params.metadata[GA_CONSENT_METADATA_KEY], 'granted');
    assert.equal(params.metadata[GA_CLIENT_ID_METADATA_KEY], '111.222');
    assert.equal(params.client_reference_id !== undefined, true);
    assert.equal('consent_collection' in params, false);
  });

  it('adds nothing when there is no stored choice', () => {
    const metadata: Record<string, string> = { type: 'course' };
    assignGaCheckoutMetadata(metadata, { consent: null });
    assignGaCheckoutMetadata(metadata, undefined);
    assert.deepEqual(metadata, { type: 'course' });
    assignGaCheckoutMetadata(metadata, { consent: 'denied', clientId: '111.222' });
    assert.deepEqual(metadata, { type: 'course', ga_consent: 'denied' });
  });
});

describe('buildGaPurchase', () => {
  it('does nothing without GA4_API_SECRET', () => {
    assert.deepEqual(buildGaPurchase(paidCourse, undefined), { send: false, reason: 'no_secret' });
    assert.deepEqual(buildGaPurchase(paidCourse, '   '), { send: false, reason: 'no_secret' });
  });

  it('builds a course purchase with transaction_id = session id', () => {
    const decision = buildGaPurchase(paidCourse, 'secret');
    assert.equal(decision.send, true);
    if (!decision.send) return;
    assert.equal(decision.body.client_id, '111.222');
    const params = decision.body.events[0]?.params;
    assert.equal(decision.body.events[0]?.name, 'purchase');
    assert.equal(params?.transaction_id, 'cs_test_course123');
    assert.equal(params?.value, 250);
    assert.equal(params?.currency, 'EUR');
    assert.equal(params?.items[0]?.item_id, 'course');
  });

  it('uses a stable fallback client id when _ga was missing', () => {
    const decision = buildGaPurchase(
      { ...paidCourse, metadata: { type: 'course', ga_consent: 'granted' } },
      'secret'
    );
    assert.equal(decision.send, true);
    if (!decision.send) return;
    assert.equal(decision.body.client_id, fallbackClientId('cs_test_course123'));
    assert.match(decision.body.client_id, /^\d+\.\d+$/);
  });

  it('does not send without analytics consent, or when unpaid', () => {
    assert.deepEqual(
      buildGaPurchase({ ...paidCourse, metadata: { type: 'course', ga_consent: 'denied' } }, 'secret'),
      { send: false, reason: 'no_consent' }
    );
    assert.deepEqual(
      buildGaPurchase({ ...paidCourse, metadata: { type: 'course' } }, 'secret'),
      { send: false, reason: 'no_consent' }
    );
    assert.deepEqual(
      buildGaPurchase({ ...paidCourse, payment_status: 'unpaid' }, 'secret'),
      { send: false, reason: 'not_paid' }
    );
    assert.deepEqual(
      buildGaPurchase({ ...paidCourse, metadata: { type: 'other', ga_consent: 'granted' } }, 'secret'),
      { send: false, reason: 'not_paid' }
    );
  });
});

describe('sendGaPurchaseFromWebhook', () => {
  it('posts once to the Measurement Protocol endpoint', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    const fetchImpl = (async (url: unknown, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return new Response(null, { status: 204 });
    }) as typeof fetch;
    const result = await sendGaPurchaseFromWebhook(paidCourse, {
      apiSecret: 'test-secret',
      fetchImpl,
      log: () => {},
    });
    assert.equal(result, 'sent');
    assert.equal(calls.length, 1);
    assert.match(calls[0]!.url, /^https:\/\/www\.google-analytics\.com\/mp\/collect\?measurement_id=G-ZYYJ251HYH&api_secret=test-secret$/);
  });

  it('never calls GA4 without the secret and never throws on network errors', async () => {
    let called = 0;
    const fetchImpl = (async () => {
      called += 1;
      throw new Error('network');
    }) as typeof fetch;
    assert.equal(
      await sendGaPurchaseFromWebhook(paidCourse, { apiSecret: undefined, fetchImpl, log: () => {} }),
      'skipped'
    );
    assert.equal(called, 0);
    assert.equal(
      await sendGaPurchaseFromWebhook(paidCourse, { apiSecret: 'x', fetchImpl, log: () => {} }),
      'failed'
    );
    assert.equal(called, 1);
  });
});
