/** Public profile and property URLs shown on the site and in structured data. */

export const PERSONAL_CHANNELS = {
  youtube: 'https://www.youtube.com/@DanielMihaiCrypto',
  tiktok: 'https://www.tiktok.com/@mihaidanielmarius',
  x: 'https://x.com/MIhaiDanielWeb3',
  linkedin: 'https://www.linkedin.com/in/mihaidanielmarius/',
} as const;

export const QUICKEXIT_CHANNELS = {
  site: 'https://www.quickexit.ro',
  youtube: 'https://www.youtube.com/@QuickExitRo',
  tiktok: 'https://www.tiktok.com/@quickexitro',
  x: 'https://x.com/QuickExitRo',
} as const;

export const QUICKEXIT_MEDIA_URL = 'https://quickexitmedia.com';
export const STIRI_AI_URL = 'https://www.stiriai.ro';

export const EXTRA_SAME_AS = [
  QUICKEXIT_CHANNELS.site,
  QUICKEXIT_CHANNELS.youtube,
  QUICKEXIT_CHANNELS.tiktok,
  QUICKEXIT_CHANNELS.x,
  QUICKEXIT_MEDIA_URL,
  STIRI_AI_URL,
] as const;
