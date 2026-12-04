import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildPageMetadata } from './seo/metadata';
import { SITE_URL } from './seo/constants';

const AUDIT_TITLE = 'Audit Portofoliu Crypto — Ghid Gratuit + Consultanță | Mihai Daniel';

describe('buildPageMetadata document title', () => {
  it('keeps a title that already has the site suffix absolute, so the layout template does not add it again', () => {
    const metadata = buildPageMetadata({
      title: AUDIT_TITLE,
      description: 'Descriere neschimbată',
      path: '/audit-portofoliu',
    });

    assert.deepEqual(metadata.title, { absolute: AUDIT_TITLE });
    assert.equal(metadata.description, 'Descriere neschimbată');
    assert.equal(metadata.openGraph?.title, AUDIT_TITLE);
    assert.equal(metadata.twitter?.title, AUDIT_TITLE);
    assert.deepEqual(metadata.alternates, {
      canonical: `${SITE_URL}/audit-portofoliu`,
    });
  });

  it('leaves titles without that suffix for the layout template', () => {
    const plain = buildPageMetadata({
      title: 'Curs de trading crypto',
      description: 'Descriere',
      path: '/curs',
    });
    assert.equal(plain.title, 'Curs de trading crypto');

    const leadingBrand = buildPageMetadata({
      title: 'Mihai Daniel | Consultanță Crypto & Mentorat',
      description: 'Descriere',
      path: '/',
    });
    assert.equal(leadingBrand.title, 'Mihai Daniel | Consultanță Crypto & Mentorat');

    const emDash = buildPageMetadata({
      title: 'Academia Crypto | Dicționar Investiții — Mihai Daniel',
      description: 'Descriere',
      path: '/academie',
    });
    assert.equal(emDash.title, 'Academia Crypto | Dicționar Investiții — Mihai Daniel');
  });
});
