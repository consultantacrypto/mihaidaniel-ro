import { EXTRA_SAME_AS, PERSONAL_CHANNELS } from '@/lib/public-channels';

export const SITE_URL = 'https://www.mihaidaniel.ro';

export const PERSON_ID = `${SITE_URL}/#person`;
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

export const CONTACT_EMAIL = 'contact@stirilecrypto.ro';

export const SAME_AS = [
  PERSONAL_CHANNELS.youtube,
  PERSONAL_CHANNELS.x,
  PERSONAL_CHANNELS.tiktok,
  PERSONAL_CHANNELS.linkedin,
  ...EXTRA_SAME_AS,
] as const;

export const AUDIENCE_STATS = {
  totalReach: 284248,
  youtube: 97300,
  tiktok: 117614,
  twitter: 55334,
  linkedin: 14000,
} as const;

export type SchemaLocale = 'ro' | 'en';

/** Mapează locale-ul aplicației la codul BCP-47 folosit în schemele JSON-LD. */
export function inLanguageFor(locale: SchemaLocale = 'ro'): 'ro-RO' | 'en-US' {
  return locale === 'en' ? 'en-US' : 'ro-RO';
}
