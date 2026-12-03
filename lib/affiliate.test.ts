import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  AFFILIATE_DESTINATIONS,
  AFFILIATE_REDIRECT_HEADERS,
  bucharestDayList,
  bucharestStamp,
  buildOutboundUrl,
  clicksToCsv,
  dailyClicksToCsv,
  destinationFor,
  hashToRecord,
  isAffiliateRedirectPath,
  partnerTotals,
  performAffiliateRedirect,
  presentedStatsSecrets,
  resolveAffiliateQuery,
  rowsFromHashes,
  statsAccess,
  usesExactOutbound,
  type AffiliateClick,
} from './affiliate';
import { clickCommands } from './affiliate-store';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const NOW = new Date('2026-01-15T12:00:00.000Z');

const TANGEM_PROMO = 'https://tangem.com/invite/DanielMihai&promocode=BF2026';
const TANGEM_BASE = 'https://tangem.com/invite/DanielMihai';

describe('affiliate destinations', () => {
  it('maps only the confirmed partner URLs', () => {
    assert.deepEqual(Object.keys(AFFILIATE_DESTINATIONS).sort(), ['bybit', 'okx', 'redotpay', 'tangem']);
    assert.equal(AFFILIATE_DESTINATIONS.bybit, 'https://partner.bybit.eu/eusot138528');
    assert.equal(AFFILIATE_DESTINATIONS.okx, 'https://my.okx.com/join/77249876');
    assert.equal(AFFILIATE_DESTINATIONS.redotpay, 'https://url.hk/i/en/kqz74');
    assert.equal(AFFILIATE_DESTINATIONS.tangem, TANGEM_BASE);
  });

  it('keeps the Tangem promo URL through 2026-11-30T23:59:59Z and switches at midnight', () => {
    assert.equal(destinationFor('tangem', new Date('2026-11-27T10:00:00.000Z')), TANGEM_PROMO);
    assert.equal(destinationFor('tangem', new Date('2026-11-30T23:59:59.000Z')), TANGEM_PROMO);
    assert.equal(destinationFor('tangem', new Date('2026-11-30T23:59:59.999Z')), TANGEM_PROMO);
    assert.equal(destinationFor('tangem', new Date('2026-12-01T00:00:00.000Z')), TANGEM_BASE);
    assert.equal(destinationFor('bybit', new Date('2026-12-01T00:00:00.000Z')), AFFILIATE_DESTINATIONS.bybit);
  });
});

describe('resolveAffiliateQuery', () => {
  it('fills the three defaults when the link is bare', () => {
    assert.deepEqual(resolveAffiliateQuery(new URLSearchParams()).utm, {
      utm_source: 'mihaidaniel',
      utm_medium: 'referral',
      utm_campaign: 'affiliate',
    });
  });

  it('keeps inbound UTMs and defaults only the missing ones', () => {
    const query = resolveAffiliateQuery(
      new URLSearchParams('utm_source=yt&utm_content=bio&ref=abc&sid=9&utm_term=card'),
    );
    assert.equal(query.utm.utm_source, 'yt');
    assert.equal(query.utm.utm_medium, 'referral');
    assert.equal(query.utm.utm_campaign, 'affiliate');
    assert.equal(query.utm.utm_content, 'bio');
    assert.equal(query.utm.utm_term, 'card');
    assert.equal(query.ref, 'abc');
    assert.equal(query.sid, '9');
  });

  it('accepts s=x, s=yt, and s=tt as utm_source', () => {
    for (const source of ['x', 'yt', 'tt']) {
      const query = resolveAffiliateQuery(new URLSearchParams(`s=${source}`));
      assert.equal(query.utm.utm_source, source);
      assert.equal(query.utm.utm_medium, 'referral');
      assert.equal(query.utm.utm_campaign, 'affiliate');
      assert.equal(query.utm.s, undefined);
    }
  });

  it('lets utm_source win over s, in either order', () => {
    for (const raw of ['utm_source=email&s=x', 's=x&utm_source=email']) {
      const query = resolveAffiliateQuery(new URLSearchParams(raw));
      assert.equal(query.utm.utm_source, 'email');
    }
  });

  it('ignores an empty or invalid s and keeps the default source', () => {
    for (const raw of ['', '   ', '\n\t', '\u0000\u007F']) {
      const query = resolveAffiliateQuery(new URLSearchParams([['s', raw]]));
      assert.equal(query.utm.utm_source, 'mihaidaniel');
      assert.equal(query.utm.utm_medium, 'referral');
      assert.equal(query.utm.utm_campaign, 'affiliate');
    }
  });

  it('sanitizes s with the same trim, control-strip, and length cap as utm_source', () => {
    const dirty = `  yt\u0000${'a'.repeat(200)}`;
    const fromShort = resolveAffiliateQuery(new URLSearchParams([['s', dirty]])).utm.utm_source;
    const fromUtm = resolveAffiliateQuery(new URLSearchParams([['utm_source', dirty]])).utm.utm_source;
    assert.equal(fromShort, fromUtm);
    assert.equal(fromShort, `yt${'a'.repeat(118)}`);
  });

  it('uses s when utm_source is present but empty', () => {
    const query = resolveAffiliateQuery(new URLSearchParams([['utm_source', ' \u0000 '], ['s', 'tt']]));
    assert.equal(query.utm.utm_source, 'tt');
  });
});

describe('usesExactOutbound', () => {
  it('keeps a promo path with & and no ?, and appends UTMs otherwise', () => {
    assert.equal(usesExactOutbound(TANGEM_PROMO), true);
    assert.equal(usesExactOutbound(TANGEM_BASE), false);
    assert.equal(usesExactOutbound('https://example.com/path?utm_source=qe'), false);
    assert.equal(usesExactOutbound('https://example.com/path?a=1&b=2'), false);
  });
});

describe('buildOutboundUrl', () => {
  it('appends UTMs without replacing a partner parameter', () => {
    const outbound = buildOutboundUrl('https://wap.redotpay.com/en/invite/?referralId=kqz74', {
      utm_source: 'mihaidaniel',
      utm_medium: 'referral',
      utm_campaign: 'affiliate',
    });
    const url = new URL(outbound);
    assert.equal(url.searchParams.get('referralId'), 'kqz74');
    assert.equal(url.searchParams.get('utm_source'), 'mihaidaniel');
    assert.equal(url.searchParams.get('ref'), null);
  });

  it('does not overwrite a utm the destination already set', () => {
    const outbound = buildOutboundUrl('https://example.com/a?utm_source=keep', {
      utm_source: 'mihaidaniel',
      utm_medium: 'referral',
      utm_campaign: 'affiliate',
    });
    const url = new URL(outbound);
    assert.equal(url.searchParams.get('utm_source'), 'keep');
    assert.equal(url.searchParams.get('utm_medium'), 'referral');
  });
});

describe('performAffiliateRedirect', () => {
  it('redirects bare partner slugs with default UTMs', async () => {
    const expected = {
      bybit: 'https://partner.bybit.eu/eusot138528?utm_source=mihaidaniel&utm_medium=referral&utm_campaign=affiliate',
      okx: 'https://my.okx.com/join/77249876?utm_source=mihaidaniel&utm_medium=referral&utm_campaign=affiliate',
      redotpay: 'https://url.hk/i/en/kqz74?utm_source=mihaidaniel&utm_medium=referral&utm_campaign=affiliate',
    } as const;

    for (const slug of Object.keys(expected) as Array<keyof typeof expected>) {
      const recorded: string[] = [];
      const outcome = await performAffiliateRedirect({
        slug: slug.toUpperCase(),
        searchParams: new URLSearchParams(),
        referrer: 'https://www.youtube.com/watch?v=abc',
        userAgent: 'Mozilla/5.0',
        now: NOW,
        newId: () => 'click1',
        record: async (click) => {
          recorded.push(click.slug);
          assert.equal(click.destination, AFFILIATE_DESTINATIONS[slug]);
          assert.equal(click.day, '2026-01-15');
          assert.equal(click.ts, '2026-01-15T14:00:00.000+02:00');
          assert.equal(click.outbound, expected[slug]);
        },
      });
      assert.equal(outcome.status, 302);
      if (outcome.status === 302) assert.equal(outcome.location, expected[slug]);
      assert.deepEqual(recorded, [slug]);
    }
  });

  it('records s as the source counter and forwards it only as utm_source', async () => {
    let recorded: AffiliateClick | undefined;
    const outcome = await performAffiliateRedirect({
      slug: 'bybit',
      searchParams: new URLSearchParams('s=x&utm_content=bio&ref=abc'),
      referrer: null,
      userAgent: null,
      now: NOW,
      newId: () => 'click-s',
      record: async (click) => {
        recorded = click;
      },
    });
    assert.ok(recorded);
    assert.equal(recorded.utm.utm_source, 'x');
    const sourceCounter = clickCommands(recorded).find(
      (command) => command[0] === 'HINCRBY' && command[2]?.startsWith('s|'),
    );
    assert.equal(sourceCounter?.[2], 's|bybit|x');
    assert.equal(outcome.status, 302);
    if (outcome.status === 302) {
      const url = new URL(outcome.location);
      assert.equal(url.searchParams.get('utm_source'), 'x');
      assert.equal(url.searchParams.get('utm_medium'), 'referral');
      assert.equal(url.searchParams.get('utm_campaign'), 'affiliate');
      assert.equal(url.searchParams.get('utm_content'), 'bio');
      assert.equal(url.searchParams.get('s'), null);
      assert.equal(url.searchParams.get('ref'), null);
    }
  });

  it('preserves inbound UTMs, logs ref and sid, and does not put them on the partner URL', async () => {
    let ref: string | undefined;
    const outcome = await performAffiliateRedirect({
      slug: 'redotpay',
      searchParams: new URLSearchParams('utm_source=tt&utm_content=bio&ref=abc&sid=9'),
      referrer: null,
      userAgent: 'x'.repeat(400),
      now: NOW,
      newId: () => 'click2',
      record: async (click) => {
        ref = click.ref;
        assert.equal(click.sid, '9');
        assert.equal(click.utm.utm_source, 'tt');
        assert.equal(click.userAgent.length, 300);
      },
    });
    assert.equal(ref, 'abc');
    assert.equal(outcome.status, 302);
    if (outcome.status === 302) {
      const url = new URL(outcome.location);
      assert.equal(`${url.origin}${url.pathname}`, 'https://url.hk/i/en/kqz74');
      assert.equal(url.searchParams.get('utm_source'), 'tt');
      assert.equal(url.searchParams.get('utm_medium'), 'referral');
      assert.equal(url.searchParams.get('utm_content'), 'bio');
      assert.equal(url.searchParams.get('ref'), null);
      assert.equal(url.searchParams.get('sid'), null);
    }
  });

  it('returns 404 for an unknown slug and does not log', async () => {
    let called = false;
    const outcome = await performAffiliateRedirect({
      slug: 'https://evil.example',
      searchParams: new URLSearchParams('url=https://evil.example'),
      referrer: null,
      userAgent: null,
      record: async () => {
        called = true;
      },
    });
    assert.equal(outcome.status, 404);
    assert.equal(called, false);
  });

  it('still redirects when the store throws', async () => {
    const outcome = await performAffiliateRedirect({
      slug: 'okx',
      searchParams: new URLSearchParams(),
      referrer: null,
      userAgent: null,
      now: NOW,
      record: async () => {
        throw new Error('down');
      },
    });
    assert.equal(outcome.status, 302);
    if (outcome.status === 302) {
      assert.equal(new URL(outcome.location).pathname, '/join/77249876');
    }
  });

  it('sends the exact Tangem promo URL before the cutoff and appends explicit UTMs after it', async () => {
    const after =
      'https://tangem.com/invite/DanielMihai?utm_source=qe&utm_medium=social&utm_campaign=bf';
    const cases = [
      ['2026-11-27T10:35:00.000Z', TANGEM_PROMO, TANGEM_PROMO],
      ['2026-11-30T23:59:58.000Z', TANGEM_PROMO, TANGEM_PROMO],
      ['2026-11-30T23:59:59.000Z', TANGEM_PROMO, TANGEM_PROMO],
      ['2026-11-30T23:59:59.999Z', TANGEM_PROMO, TANGEM_PROMO],
      ['2026-12-01T00:00:00.000Z', TANGEM_BASE, after],
      ['2026-12-01T00:00:01.000Z', TANGEM_BASE, after],
    ] as const;

    for (const [iso, destination, location] of cases) {
      let recorded: AffiliateClick | undefined;
      const outcome = await performAffiliateRedirect({
        slug: 'Tangem',
        searchParams: new URLSearchParams('utm_source=qe&utm_medium=social&utm_campaign=bf&ref=abc'),
        referrer: null,
        userAgent: null,
        now: new Date(iso),
        newId: () => 'tangem-clock',
        record: async (click) => {
          recorded = click;
        },
      });
      assert.equal(outcome.status, 302, iso);
      if (outcome.status !== 302) continue;
      assert.equal(outcome.location, location, iso);
      if (destination === TANGEM_PROMO) {
        assert.equal(outcome.location.includes('utm_'), false, iso);
        assert.equal(outcome.location.includes('?'), false, iso);
        assert.equal(outcome.location.includes('%'), false, iso);
      }
      assert.ok(recorded, iso);
      assert.equal(recorded.destination, destination, iso);
      assert.equal(recorded.outbound, location, iso);
      assert.equal(recorded.utm.utm_source, 'qe', iso);
      assert.equal(recorded.ref, 'abc', iso);
    }
  });

  it('records ?s= on Tangem and appends utm_source only after the cutoff', async () => {
    const before = '2026-11-30T23:59:59.000Z';
    const after = '2026-12-01T00:00:00.000Z';

    for (const source of ['qe', 'sc', 'x', 'yt']) {
      for (const iso of [before, after]) {
        const promo = iso === before;
        const location = promo
          ? TANGEM_PROMO
          : `https://tangem.com/invite/DanielMihai?utm_source=${source}&utm_medium=referral&utm_campaign=affiliate&utm_content=bio`;
        let recorded: AffiliateClick | undefined;
        const outcome = await performAffiliateRedirect({
          slug: 'tangem',
          searchParams: new URLSearchParams(`s=${source}&utm_content=bio`),
          referrer: null,
          userAgent: null,
          now: new Date(iso),
          newId: () => `tangem-${source}`,
          record: async (click) => {
            recorded = click;
          },
        });
        assert.equal(outcome.status, 302, `${iso} ${source}`);
        if (outcome.status !== 302) continue;
        assert.equal(outcome.location, location, `${iso} ${source}`);
        if (promo) {
          assert.equal(outcome.location.includes('utm_'), false, source);
          assert.equal(outcome.location.includes('?'), false, source);
          assert.equal(outcome.location.includes('%'), false, source);
          assert.equal(outcome.location.includes(source), false, source);
        }
        assert.ok(recorded, source);
        assert.equal(recorded.utm.utm_source, source);
        assert.equal(recorded.utm.utm_medium, 'referral');
        assert.equal(recorded.utm.utm_campaign, 'affiliate');
        assert.equal(recorded.utm.utm_content, 'bio');
        assert.equal(recorded.destination, promo ? TANGEM_PROMO : TANGEM_BASE);
        assert.equal(recorded.outbound, location);
        const sourceCounter = clickCommands(recorded).find(
          (command) => command[0] === 'HINCRBY' && command[2]?.startsWith('s|'),
        );
        assert.equal(sourceCounter?.[2], `s|tangem|${source}`);
      }
    }
  });

  it('records ?utm_source=x on Tangem and lets utm_source win over s', async () => {
    const after =
      'https://tangem.com/invite/DanielMihai?utm_source=x&utm_medium=referral&utm_campaign=affiliate';
    const cases = [
      ['utm_source=x', 'x', TANGEM_PROMO, '2026-11-30T23:59:59.000Z'],
      ['s=qe&utm_source=x', 'x', TANGEM_PROMO, '2026-11-30T23:59:59.000Z'],
      ['utm_source=x&s=sc', 'x', TANGEM_PROMO, '2026-11-30T23:59:59.000Z'],
      ['utm_source=x', 'x', after, '2026-12-01T00:00:00.000Z'],
      ['s=qe&utm_source=x', 'x', after, '2026-12-01T00:00:00.000Z'],
      ['utm_source=x&s=sc', 'x', after, '2026-12-01T00:00:00.000Z'],
    ] as const;

    for (const [search, source, location, iso] of cases) {
      let recorded: AffiliateClick | undefined;
      const outcome = await performAffiliateRedirect({
        slug: 'tangem',
        searchParams: new URLSearchParams(search),
        referrer: null,
        userAgent: null,
        now: new Date(iso),
        newId: () => 'tangem-utm-x',
        record: async (click) => {
          recorded = click;
        },
      });
      assert.equal(outcome.status, 302, search);
      if (outcome.status !== 302) continue;
      assert.equal(outcome.location, location, `${iso} ${search}`);
      if (location === TANGEM_PROMO) {
        assert.equal(outcome.location.includes('utm_'), false, search);
        assert.equal(outcome.location.includes('?'), false, search);
        assert.equal(outcome.location.includes('%'), false, search);
      }
      assert.ok(recorded, search);
      assert.equal(recorded.utm.utm_source, source, search);
      assert.equal(recorded.destination, location === TANGEM_PROMO ? TANGEM_PROMO : TANGEM_BASE, search);
      assert.equal(recorded.outbound, location, search);
      const sourceCounter = clickCommands(recorded).find(
        (command) => command[0] === 'HINCRBY' && command[2]?.startsWith('s|'),
      );
      assert.equal(sourceCounter?.[2], `s|tangem|${source}`, search);
    }
  });

  it('still appends UTMs for the other slugs after the Tangem cutoff', async () => {
    const outcome = await performAffiliateRedirect({
      slug: 'bybit',
      searchParams: new URLSearchParams('s=qe'),
      referrer: null,
      userAgent: null,
      now: new Date('2026-12-01T00:00:00.000Z'),
      record: async () => {},
    });
    assert.equal(outcome.status, 302);
    if (outcome.status === 302) {
      assert.equal(
        outcome.location,
        'https://partner.bybit.eu/eusot138528?utm_source=qe&utm_medium=referral&utm_campaign=affiliate',
      );
    }
  });

  it('does not log a prefetch', async () => {
    let called = false;
    const outcome = await performAffiliateRedirect({
      slug: 'bybit',
      searchParams: new URLSearchParams(),
      referrer: null,
      userAgent: null,
      prefetch: true,
      record: async () => {
        called = true;
      },
    });
    assert.equal(outcome.status, 302);
    assert.equal(called, false);
  });
});

describe('bucharest time', () => {
  it('uses the winter and summer offsets', () => {
    assert.deepEqual(bucharestStamp(new Date('2026-01-15T12:00:00.000Z')), {
      day: '2026-01-15',
      iso: '2026-01-15T14:00:00.000+02:00',
    });
    assert.deepEqual(bucharestStamp(new Date('2026-07-15T12:00:00.000Z')), {
      day: '2026-07-15',
      iso: '2026-07-15T15:00:00.000+03:00',
    });
    assert.equal(bucharestStamp(new Date('2026-01-15T22:30:00.000Z')).day, '2026-01-16');
  });

  it('walks calendar days without skipping the DST boundary', () => {
    assert.deepEqual(bucharestDayList('2026-03-01', 3), ['2026-03-01', '2026-02-28', '2026-02-27']);
    assert.deepEqual(bucharestDayList('2026-03-30', 3), ['2026-03-30', '2026-03-29', '2026-03-28']);
  });
});

describe('stats shaping', () => {
  it('reads daily source counts and keeps a pipe inside the source', () => {
    const rows = rowsFromHashes([
      {
        date: '2026-10-31',
        hash: hashToRecord(['s|bybit|yt', '2', 's|redotpay|bio|pin', '4', 't|okx', '9', 's|okx|x', '1']),
      },
    ]);
    assert.deepEqual(rows, [
      { date: '2026-10-31', slug: 'bybit', utm_source: 'yt', clicks: 2 },
      { date: '2026-10-31', slug: 'okx', utm_source: 'x', clicks: 1 },
      { date: '2026-10-31', slug: 'redotpay', utm_source: 'bio|pin', clicks: 4 },
    ]);
    assert.deepEqual(
      partnerTotals(rows, ['bybit', 'okx', 'redotpay']).map((partner) => [partner.slug, partner.clicks]),
      [
        ['bybit', 2],
        ['okx', 1],
        ['redotpay', 4],
      ],
    );
    assert.match(dailyClicksToCsv(rows), /^date,slug,utm_source,clicks\n/);
    assert.match(clicksToCsv([]), /^ts,day,slug,/);
  });

  it('accepts the stats key from the header, bearer token, or query', () => {
    const headers = { get: (name: string) => (name === 'x-aff-stats-key' ? 'secret-key' : null) };
    assert.equal(statsAccess('secret-key', presentedStatsSecrets(headers, 'https://mihaidaniel.ro/api/r/stats')), 'ok');
    assert.equal(statsAccess(undefined, ['secret-key']), 'missing');
    assert.equal(statsAccess('secret-key', ['nope']), 'rejected');
    assert.deepEqual(
      presentedStatsSecrets(
        { get: (name: string) => (name === 'authorization' ? 'Bearer night-key' : null) },
        'https://mihaidaniel.ro/api/r/stats?key=query-key',
      ),
      ['night-key', 'query-key'],
    );
  });
});

describe('redirect caching', () => {
  it('opts the short-link route out of caches that could outlive the Tangem cutoff', () => {
    assert.equal(AFFILIATE_REDIRECT_HEADERS['Cache-Control'], 'private, no-store, max-age=0, must-revalidate');
    assert.equal(AFFILIATE_REDIRECT_HEADERS['CDN-Cache-Control'], 'no-store');
    assert.equal(AFFILIATE_REDIRECT_HEADERS['Vercel-CDN-Cache-Control'], 'no-store');
    assert.equal(AFFILIATE_REDIRECT_HEADERS['Cache-Control'].includes('s-maxage'), false);
    const route = readFileSync(join(root, 'app/r/[slug]/route.ts'), 'utf8');
    assert.match(route, /export const dynamic = 'force-dynamic'/);
    assert.match(route, /export const revalidate = 0/);
    assert.match(route, /AFFILIATE_REDIRECT_HEADERS/);
    assert.match(route, /headers\.set\('Location', outcome\.location\)/);
    assert.doesNotMatch(route, /s-maxage/);
  });
});

describe('locale bypass', () => {
  it('only skips internationalization for the short-link path', () => {
    assert.equal(isAffiliateRedirectPath('/r/redotpay'), true);
    assert.equal(isAffiliateRedirectPath('/r'), true);
    assert.equal(isAffiliateRedirectPath('/refund'), false);
    assert.equal(isAffiliateRedirectPath('/en/r/bybit'), false);
    const middleware = readFileSync(join(root, 'middleware.ts'), 'utf8');
    assert.match(middleware, /isAffiliateRedirectPath/);
  });
});
