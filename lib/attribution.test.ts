import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { writeStoredConsent } from './consent';
import { installTestBrowser, type TestBrowser } from './test-dom';
import {
  ATTRIBUTION_COOKIE,
  CHECKOUT_UTM_SESSION_KEY,
  attributionFromCookieHeader,
  captureAttributionFromLocation,
  hasAttribution,
  parseAttributionValue,
  persistAttribution,
  readStoredAttribution,
  resolveRequestAttribution,
  sanitizeAttribution,
  syncAttributionWithConsent,
  toClientReferenceId,
  CHECKOUT_LANDING_SESSION_KEY,
} from './attribution';

describe('sanitizeAttribution', () => {
  it('keeps the UTM fields, including utm_term, plus ref, and drops anything else', () => {
    const attr = sanitizeAttribution({
      utm_source: 'x',
      utm_medium: 'bio',
      utm_campaign: 'consult',
      utm_content: 'pin-v1',
      utm_term: 'wallet',
      ref: 'nope',
      other: 'drop',
    });
    assert.deepEqual(attr, {
      utm_source: 'x',
      utm_medium: 'bio',
      utm_campaign: 'consult',
      utm_content: 'pin-v1',
      utm_term: 'wallet',
      ref: 'nope',
    });
  });

  it('strips control characters and caps length', () => {
    const attr = sanitizeAttribution({
      utm_source: ' x\n ',
      utm_campaign: 'a'.repeat(200),
    });
    assert.equal(attr.utm_source, 'x');
    assert.equal(attr.utm_campaign?.length, 120);
  });
});

describe('parseAttributionValue', () => {
  it('reads a query string, including a leading question mark', () => {
    const attr = parseAttributionValue(
      '?utm_source=x&utm_medium=post&utm_campaign=consult_taxe&utm_content=20261019'
    );
    assert.equal(attr.utm_source, 'x');
    assert.equal(attr.utm_medium, 'post');
    assert.equal(attr.utm_content, '20261019');
  });
});

describe('attribution cookies', () => {
  it('reads the first-party cookie and ignores unrelated cookies', () => {
    const header = `NEXT_LOCALE=en; ${ATTRIBUTION_COOKIE}=${encodeURIComponent('utm_source=x&utm_medium=bio')}`;
    const attr = attributionFromCookieHeader(header);
    assert.equal(attr.utm_source, 'x');
    assert.equal(attr.utm_medium, 'bio');
  });

  it('prefers the request body and falls back to the cookie', () => {
    const fromBody = resolveRequestAttribution(
      { utm_source: 'stirilecrypto' },
      `${ATTRIBUTION_COOKIE}=${encodeURIComponent('utm_source=x')}`
    );
    assert.equal(fromBody.utm_source, 'stirilecrypto');

    const fromCookie = resolveRequestAttribution(
      {},
      `${ATTRIBUTION_COOKIE}=${encodeURIComponent('utm_source=x&utm_medium=bio')}`
    );
    assert.equal(fromCookie.utm_medium, 'bio');
    assert.equal(hasAttribution(resolveRequestAttribution(null, '')), false);
  });
});

describe('campaign cookie consent', () => {
  let browser: TestBrowser;

  afterEach(() => {
    browser.restore();
  });

  it('keeps the campaign in memory and does not write a cookie before Accept', () => {
    browser = installTestBrowser();
    browser.location.search = '?utm_source=x&utm_medium=bio';
    const attr = captureAttributionFromLocation();
    assert.equal(attr.utm_source, 'x');
    assert.equal(browser.cookies.has(ATTRIBUTION_COOKIE), false);
    assert.equal(browser.storage.has('md_utm'), false);

    browser.location.search = '';
    assert.equal(readStoredAttribution().utm_medium, 'bio');
    assert.equal(browser.cookies.has(ATTRIBUTION_COOKIE), false);
  });

  it('writes the campaign cookie only after Accept and deletes it on Refuz', () => {
    browser = installTestBrowser();
    persistAttribution({ utm_source: 'x', utm_medium: 'bio' });
    assert.equal(browser.cookies.has(ATTRIBUTION_COOKIE), false);

    writeStoredConsent('granted', 1_779_000_000_000);
    syncAttributionWithConsent();
    assert.match(browser.cookies.get(ATTRIBUTION_COOKIE) ?? '', /utm_source/);
    assert.match(browser.storage.get('md_utm') ?? '', /utm_medium/);

    writeStoredConsent('denied', 1_779_000_000_001);
    syncAttributionWithConsent();
    assert.equal(browser.cookies.has(ATTRIBUTION_COOKIE), false);
    assert.equal(browser.storage.has('md_utm'), false);
    assert.equal(readStoredAttribution().utm_source, 'x');
  });

  it('keeps utm_source, utm_medium and utm_campaign in sessionStorage across navigation', () => {
    browser = installTestBrowser();
    browser.location.search =
      '?utm_source=x&utm_medium=cpc&utm_campaign=consult&utm_content=pin';
    captureAttributionFromLocation();
    assert.match(browser.session.get(CHECKOUT_UTM_SESSION_KEY) ?? '', /utm_source=x/);
    assert.equal(browser.cookies.has(ATTRIBUTION_COOKIE), false);
    assert.equal(browser.storage.has('md_utm'), false);

    delete window.__mdAttribution;
    browser.location.search = '';
    const kept = captureAttributionFromLocation();
    assert.equal(kept.utm_source, 'x');
    assert.equal(kept.utm_medium, 'cpc');
    assert.equal(kept.utm_campaign, 'consult');
    assert.equal(browser.cookies.has(ATTRIBUTION_COOKIE), false);
  });
});

describe('toClientReferenceId', () => {
  it('builds a compact id and stays within 200 characters', () => {
    const id = toClientReferenceId({
      utm_source: 'x',
      utm_medium: 'pinned',
      utm_campaign: 'consult',
      utm_content: 'pin-v1',
    });
    assert.equal(id, 'source:x|medium:pinned|campaign:consult|content:pin-v1');
    assert.ok(id && id.length <= 200);

    const longId = toClientReferenceId({
      utm_source: 'x',
      utm_content: 'c'.repeat(120),
    });
    assert.ok(longId && longId.length <= 200);
  });
});

describe('first touch, ref and landing path', () => {
  let browser: TestBrowser;
  afterEach(() => {
    browser.restore();
  });

  it('keeps the first campaign when a later URL carries other UTMs', () => {
    browser = installTestBrowser();
    browser.location.pathname = '/';
    browser.location.search =
      '?utm_source=youtube&utm_medium=video&utm_campaign=consultanta-1on1&utm_content=clip-a';
    captureAttributionFromLocation();
    delete window.__mdAttribution;
    browser.location.pathname = '/consultanta-crypto';
    browser.location.search = '?utm_source=facebook&utm_campaign=alt';
    const kept = captureAttributionFromLocation();
    assert.equal(kept.utm_source, 'youtube');
    assert.equal(kept.utm_campaign, 'consultanta-1on1');
    assert.equal(kept.utm_content, 'clip-a');
    assert.equal(kept.landing_path, '/');
  });

  it('captures ref and the landing path, and keeps them across navigation', () => {
    browser = installTestBrowser();
    browser.location.pathname = '/consultanta-crypto';
    browser.location.search = '?ref=bio-tiktok';
    const first = captureAttributionFromLocation();
    assert.equal(first.ref, 'bio-tiktok');
    delete window.__mdAttribution;
    browser.location.search = '';
    browser.location.pathname = '/en/consultanta-crypto';
    const kept = captureAttributionFromLocation();
    assert.equal(kept.ref, 'bio-tiktok');
    assert.equal(kept.landing_path, '/consultanta-crypto');
    assert.equal(browser.session.get(CHECKOUT_LANDING_SESSION_KEY), '/consultanta-crypto');
    assert.equal(browser.cookies.has(ATTRIBUTION_COOKIE), false);
  });

  it('records the landing path even without any campaign', () => {
    browser = installTestBrowser();
    browser.location.pathname = '/consultanta-crypto';
    browser.location.search = '';
    const attr = captureAttributionFromLocation();
    assert.equal(attr.landing_path, '/consultanta-crypto');
    assert.equal(hasAttribution(attr), false);
  });

  it('adds ref to the compact client_reference_id', () => {
    assert.equal(
      toClientReferenceId({ utm_source: 'youtube', ref: 'bio' }),
      'source:youtube|ref:bio'
    );
    assert.equal(toClientReferenceId({ ref: 'bio' }), 'ref:bio');
  });
});
