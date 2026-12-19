import { MetadataRoute } from 'next';

const BASE = 'https://www.mihaidaniel.ro';

/** Paths that must stay closed to every crawler, including named AI bots. */
const DISALLOWED_PATHS = ['/api/', '/private/', '/r/'];

const ALLOWED_AI_BOTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'Google-Extended',
  'ClaudeBot',
  'anthropic-ai',
  'PerplexityBot',
  'GPTBot',
] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      ...ALLOWED_AI_BOTS.map((userAgent) => ({
        userAgent,
        allow: '/',
        disallow: DISALLOWED_PATHS,
      })),
      { userAgent: 'CCBot', disallow: '/' },
      {
        userAgent: '*',
        allow: '/',
        disallow: DISALLOWED_PATHS,
      },
    ],
    sitemap: `${BASE}/sitemap.xml`,
    host: BASE,
  };
}
