import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { markGoogleAnalyticsReady } from './analytics';
import { CheckoutEmailError } from './checkout-email';
import { startCheckout } from './checkout';
import { writeStoredConsent } from './consent';
import { installTestBrowser, type TestBrowser } from './test-dom';

describe('startCheckout', () => {
  let browser: TestBrowser;
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    browser.restore();
    globalThis.fetch = originalFetch;
  });

  it('does not call Stripe or begin_checkout when the consultancy email is invalid', async () => {
    browser = installTestBrowser();
    writeStoredConsent('granted', 1_779_000_000_000);
    markGoogleAnalyticsReady();
    let called = false;
    globalThis.fetch = (async () => {
      called = true;
      return new Response('{}', { status: 500 });
    }) as typeof fetch;

    await assert.rejects(
      () => startCheckout('consultancy', 'consultanta_page_stripe', { email: 'nope' }),
      (error: unknown) => error instanceof CheckoutEmailError
    );
    await assert.rejects(
      () => startCheckout('consultancy', 'consultanta_page_stripe', { email: '   ' }),
      (error: unknown) => error instanceof CheckoutEmailError
    );
    assert.equal(called, false);
    assert.equal(
      browser.calls.filter((call) => call[0] === 'event' && call[1] === 'begin_checkout').length,
      0
    );
  });

  it('sends begin_checkout once with EUR 200, then redirects', async () => {
    browser = installTestBrowser();
    writeStoredConsent('granted', 1_779_000_000_000);
    markGoogleAnalyticsReady();
    const bodies: string[] = [];
    globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
      bodies.push(String(init?.body ?? ''));
      return new Response(
        JSON.stringify({ url: 'https://checkout.stripe.com/c/pay/cs_test_abc' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    await startCheckout('consultancy', 'consultanta_page_stripe', {
      email: ' ana@example.com ',
    });

    const begins = browser.calls.filter(
      (call) => call[0] === 'event' && call[1] === 'begin_checkout'
    );
    assert.equal(begins.length, 1);
    const params = begins[0]?.[2] as {
      currency: string;
      value: number;
      items: Array<{ item_id: string; price: number; quantity: number }>;
    };
    assert.equal(params.currency, 'EUR');
    assert.equal(params.value, 200);
    assert.equal(params.items[0]?.item_id, 'consultancy');
    assert.equal(params.items[0]?.price, 200);
    assert.equal(params.items[0]?.quantity, 1);
    assert.equal(bodies.length, 1);
    assert.match(bodies[0], /"email":"ana@example.com"/);
    assert.equal(browser.location.href, 'https://checkout.stripe.com/c/pay/cs_test_abc');
    assert.equal(bodies[0].includes('recoveryConsent'), false);
  });

  it('sends recovery consent only when the box is checked', async () => {
    browser = installTestBrowser();
    const bodies: string[] = [];
    globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
      bodies.push(String(init?.body ?? ''));
      return new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/pay/cs_test_abc' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    await startCheckout('consultancy', 'consultanta_page_stripe', {
      email: 'ana@example.com',
      recoveryConsent: true,
    });
    assert.match(bodies[0] ?? '', /"recoveryConsent":true/);
    assert.equal(browser.location.href, 'https://checkout.stripe.com/c/pay/cs_test_abc');
  });

  it('turns a 400 email response into CheckoutEmailError', async () => {
    browser = installTestBrowser();
    writeStoredConsent('granted', 1_779_000_000_000);
    markGoogleAnalyticsReady();
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: 'Introdu un email valid.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(
      () => startCheckout('consultancy', 'consultanta_page_stripe', { email: 'ana@example.com' }),
      (error: unknown) => error instanceof CheckoutEmailError
    );
  });

  it('sends begin_checkout for the course with EUR 250', async () => {
    browser = installTestBrowser();
    writeStoredConsent('granted', 1_779_000_000_000);
    markGoogleAnalyticsReady();
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/pay/cs_test_course' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await startCheckout('course', 'home_stripe');

    const begins = browser.calls.filter(
      (call) => call[0] === 'event' && call[1] === 'begin_checkout'
    );
    assert.equal(begins.length, 1);
    const params = begins[0]?.[2] as {
      currency: string;
      value: number;
      transport_type?: string;
      items: Array<{ item_id: string; price: number; quantity: number }>;
    };
    assert.equal(params.currency, 'EUR');
    assert.equal(params.value, 250);
    assert.equal(params.transport_type, 'beacon');
    assert.equal(params.items[0]?.item_id, 'course');
    assert.equal(params.items[0]?.price, 250);
    assert.equal(
      browser.calls.filter((call) => call[0] === 'event' && call[1] === 'click_buy_course').length,
      1
    );
    assert.equal(browser.location.href, 'https://checkout.stripe.com/c/pay/cs_test_course');
  });

  it('does not send course begin_checkout without analytics consent', async () => {
    browser = installTestBrowser();
    writeStoredConsent('denied', 1_779_000_000_000);
    markGoogleAnalyticsReady();
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/pay/cs_test_course' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    const started = Date.now();
    await startCheckout('course', 'home_stripe');
    assert.ok(Date.now() - started < 1000, 'no GA wait without consent');
    assert.equal(
      browser.calls.filter((call) => call[0] === 'event' && call[1] === 'begin_checkout').length,
      0
    );
    assert.equal(browser.location.href, 'https://checkout.stripe.com/c/pay/cs_test_course');
  });

  it('delivers a queued consultancy begin_checkout before redirecting when GA4 loads late', async () => {
    browser = installTestBrowser();
    writeStoredConsent('granted', 1_779_000_000_000);
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/pay/cs_test_abc' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    const count = () =>
      browser.calls.filter((call) => call[0] === 'event' && call[1] === 'begin_checkout').length;
    const pending = startCheckout('consultancy', 'consultanta_page_stripe', {
      email: 'ana@example.com',
    });
    setTimeout(() => markGoogleAnalyticsReady(), 150);
    await pending;
    assert.equal(count(), 1);
    assert.equal(browser.location.href, 'https://checkout.stripe.com/c/pay/cs_test_abc');
  });
});
