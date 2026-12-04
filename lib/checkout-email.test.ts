import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { consultancyEmailIssue } from './checkout-email';

type CommonCopy = {
  common: {
    emailEmpty: string;
    emailInvalid: string;
  };
};

function readMessages(locale: 'ro' | 'en'): CommonCopy {
  const file = new URL(`../messages/${locale}.json`, import.meta.url);
  return JSON.parse(readFileSync(file, 'utf8')) as CommonCopy;
}

describe('consultancy email messages', () => {
  it('uses the empty and invalid copy from the locale files', () => {
    const ro = readMessages('ro');
    const en = readMessages('en');

    assert.equal(ro.common.emailEmpty, 'Scrie adresa ta de email ca să continui la plată.');
    assert.equal(ro.common.emailInvalid, 'Adresa de email nu pare corectă.');
    assert.equal(en.common.emailEmpty, 'Enter your email address to continue to payment.');
    assert.equal(en.common.emailInvalid, "That email address doesn't look right.");
  });

  it('picks the empty message for a blank field and the invalid message otherwise', () => {
    const ro = readMessages('ro');
    const en = readMessages('en');

    assert.equal(consultancyEmailIssue(''), 'empty');
    assert.equal(consultancyEmailIssue('   '), 'empty');
    assert.equal(consultancyEmailIssue('nu-e-email'), 'invalid');
    assert.equal(consultancyEmailIssue('ana@example.com'), null);

    const roMessage = (value: string) => {
      const issue = consultancyEmailIssue(value);
      if (issue === 'empty') return ro.common.emailEmpty;
      if (issue === 'invalid') return ro.common.emailInvalid;
      return null;
    };
    const enMessage = (value: string) => {
      const issue = consultancyEmailIssue(value);
      if (issue === 'empty') return en.common.emailEmpty;
      if (issue === 'invalid') return en.common.emailInvalid;
      return null;
    };

    assert.equal(roMessage(''), 'Scrie adresa ta de email ca să continui la plată.');
    assert.equal(roMessage('lipsa-arond'), 'Adresa de email nu pare corectă.');
    assert.equal(enMessage(''), 'Enter your email address to continue to payment.');
    assert.equal(enMessage('lipsa-arond'), "That email address doesn't look right.");
    assert.equal(roMessage('ana@example.com'), null);
  });
});
