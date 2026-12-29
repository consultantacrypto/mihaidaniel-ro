import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import Image from 'next/image';
import { Youtube, Twitter, TrendingUp, Users, Globe2, Linkedin, Video, Store, Globe, Newspaper } from 'lucide-react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import PartnershipInquiryForm from '@/components/partnerships/PartnershipInquiryForm';
import OwnedMediaSection from '@/components/partnerships/OwnedMediaSection';
import { AUDIENCE_STATS, SITE_URL } from '@/lib/seo/constants';
import {
  PERSONAL_CHANNELS,
  QUICKEXIT_CHANNELS,
  QUICKEXIT_MEDIA_URL,
  STIRI_AI_URL,
} from '@/lib/public-channels';
import { buildPageMetadata } from '@/lib/seo/metadata';
import { buildBreadcrumbSchema } from '@/lib/seo/schemas/breadcrumb';
import JsonLd from '@/components/JsonLd';

const PAGE_PATH = '/en/partnerships';
const PAGE_URL = `${SITE_URL}${PAGE_PATH}`;

const SPONSORS = ['Binance', 'Bybit', 'OKX'] as const;

const STATS = [
  { label: 'YouTube', value: '97.3K' },
  { label: 'TikTok', value: '117.6K' },
  { label: 'X (Twitter)', value: '55.3K' },
  { label: 'LinkedIn', value: '14K' },
  { label: 'Total reach', value: '280K+' },
] as const;

const CONVERSION_STATS = [
  { value: '1,391', label: 'New Users' },
  { value: '655', label: 'FTDs — First Time Deposits' },
  { value: '~47.1%', label: 'Conversion Rate' },
] as const;

export const metadata: Metadata = buildPageMetadata({
  title: 'Partnerships & Media Kit | Mihai Daniel',
  description:
    'Partner with Mihai Daniel — crypto KOL & educator. 280K+ audience. Past sponsorships: Binance, Bybit, OKX. Request media kit & campaign brief.',
  path: PAGE_PATH,
  locale: 'en_US',
  image: '/mihai-daniel-consultanta.jpg',
  alternates: {
    canonical: PAGE_URL,
    languages: {
      ro: `${SITE_URL}/`,
      en: PAGE_URL,
      'x-default': `${SITE_URL}/`,
    },
  },
});

export default async function PartnershipsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (locale !== 'en') {
    notFound();
  }

  setRequestLocale(locale);

  return (
    <main className="min-h-screen flex flex-col bg-[#020617] text-white font-sans selection:bg-purple-500/30">
      <JsonLd
        data={buildBreadcrumbSchema(
          [{ name: 'Partnerships', path: PAGE_PATH }],
          'en'
        )}
      />
      <Navbar />

      <section className="relative pt-28 pb-16 overflow-hidden border-b border-white/5">
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-purple-600/10 rounded-full blur-[120px] pointer-events-none" />
        <div className="container mx-auto px-6 relative z-10 max-w-5xl">
          <span className="inline-flex items-center px-4 py-1.5 rounded-full border border-purple-500/30 bg-purple-500/10 text-purple-300 text-xs font-bold uppercase tracking-widest mb-6">
            Media Kit · Partnerships
          </span>
          <h1 className="text-4xl md:text-6xl font-bold leading-tight mb-6">
            Mihai Daniel —{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-cyan-400">
              Crypto KOL & Educator
            </span>
          </h1>
          <p className="text-xl text-gray-300 max-w-3xl leading-relaxed border-l-4 border-purple-500/40 pl-6">
            Premium integrations for exchanges and Web3 brands targeting serious
            crypto investors in Romania and CEE — with measurable reach across
            YouTube, TikTok, and X.
          </p>
        </div>
      </section>

      <section className="py-12 border-b border-white/5 bg-[#050b1d]">
        <div className="container mx-auto px-6">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {STATS.map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-white/10 bg-[#0a0f1e] p-5 text-center"
              >
                <p className="text-2xl md:text-3xl font-black text-white mb-1">
                  {stat.value}
                </p>
                <p className="text-xs text-gray-400 uppercase tracking-wider">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <OwnedMediaSection />

      <section className="py-20">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-16 items-start">
            <div className="space-y-10">
              <div>
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                  <Users className="text-purple-400" size={24} />
                  Audience overview
                </h2>
                <ul className="space-y-3 text-gray-300 leading-relaxed">
                  <li>
                    <strong className="text-white">Core demo:</strong> 25–45,
                    male-skewed, Romania & EU crypto investors with active
                    portfolios.
                  </li>
                  <li>
                    <strong className="text-white">Intent:</strong> education,
                    portfolio strategy, exchange onboarding — not meme gambling.
                  </li>
                  <li>
                    <strong className="text-white">Formats:</strong> long-form
                    YouTube, short-form TikTok, X threads, live AMAs, dedicated
                    landing pages.
                  </li>
                  <li>
                    <strong className="text-white">Avg. engagement:</strong>{' '}
                    high comment quality on strategy and macro content (
                    {(Math.floor(AUDIENCE_STATS.totalReach / 10000) * 10000).toLocaleString('en-US')}+ total
                    reach).
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <TrendingUp className="text-green-400" size={22} />
                  Proven Conversion Power (Case Study)
                </h3>
                <div className="grid grid-cols-3 gap-3">
                  {CONVERSION_STATS.map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-xl border border-green-500/20 bg-green-500/10 p-4 text-center"
                    >
                      <p className="text-xl md:text-2xl font-black text-white mb-1">
                        {stat.value}
                      </p>
                      <p className="text-[10px] md:text-xs text-gray-400 uppercase tracking-wider leading-tight">
                        {stat.label}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-3">
                  *Organic conversion results achieved during bear market
                  conditions (Aug 2025 – Jun 2026), proving highly qualified
                  and action-driven audience intent.
                </p>
              </div>

              <div>
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                  <TrendingUp className="text-green-400" size={24} />
                  Past sponsorships
                </h2>
                <div className="flex flex-wrap gap-3">
                  {SPONSORS.map((brand) => (
                    <span
                      key={brand}
                      className="px-5 py-2.5 rounded-xl border border-yellow-500/30 bg-yellow-500/10 text-yellow-300 font-bold text-sm"
                    >
                      {brand}
                    </span>
                  ))}
                </div>
                <p className="text-sm text-gray-500 mt-4">
                  Exchange integrations, campaign launches, and educational
                  series — available on request in full media kit PDF.
                </p>
              </div>

              <div className="flex flex-wrap gap-4">
                <a
                  href={PERSONAL_CHANNELS.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 rounded-xl border border-white/10 hover:border-red-500/40 text-gray-400 hover:text-red-400 transition-colors"
                  aria-label="YouTube"
                >
                  <Youtube size={22} />
                </a>
                <a
                  href={PERSONAL_CHANNELS.x}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 rounded-xl border border-white/10 hover:border-blue-400/40 text-gray-400 hover:text-blue-300 transition-colors"
                  aria-label="X"
                >
                  <Twitter size={22} />
                </a>
                <a
                  href={PERSONAL_CHANNELS.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 rounded-xl border border-white/10 hover:border-blue-500/40 text-gray-400 hover:text-blue-400 transition-colors"
                  aria-label="LinkedIn"
                >
                  <Linkedin size={22} />
                </a>
                <a
                  href={SITE_URL}
                  className="p-3 rounded-xl border border-white/10 hover:border-purple-400/40 text-gray-400 hover:text-purple-300 transition-colors flex items-center gap-2 text-sm font-medium px-4"
                >
                  <Globe2 size={18} /> mihaidaniel.ro
                </a>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-3">
                  QuickExit
                </p>
                <div className="flex flex-wrap gap-4">
                  <a
                    href={QUICKEXIT_CHANNELS.site}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 rounded-xl border border-white/10 hover:border-emerald-400/40 text-gray-400 hover:text-emerald-300 transition-colors"
                    aria-label="QuickExit — website"
                  >
                    <Store size={22} />
                  </a>
                  <a
                    href={QUICKEXIT_CHANNELS.youtube}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 rounded-xl border border-white/10 hover:border-red-500/40 text-gray-400 hover:text-red-400 transition-colors"
                    aria-label="QuickExit on YouTube"
                  >
                    <Youtube size={22} />
                  </a>
                  <a
                    href={QUICKEXIT_CHANNELS.tiktok}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 rounded-xl border border-white/10 hover:border-pink-400/40 text-gray-400 hover:text-pink-300 transition-colors"
                    aria-label="QuickExit on TikTok"
                  >
                    <Video size={22} />
                  </a>
                  <a
                    href={QUICKEXIT_CHANNELS.x}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 rounded-xl border border-white/10 hover:border-blue-400/40 text-gray-400 hover:text-blue-300 transition-colors"
                    aria-label="QuickExit on X"
                  >
                    <Twitter size={22} />
                  </a>
                  <a
                    href={QUICKEXIT_MEDIA_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 rounded-xl border border-white/10 hover:border-cyan-400/40 text-gray-400 hover:text-cyan-300 transition-colors"
                    aria-label="QuickExit Media"
                  >
                    <Globe size={22} />
                  </a>
                  <a
                    href={STIRI_AI_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 rounded-xl border border-white/10 hover:border-violet-400/40 text-gray-400 hover:text-violet-300 transition-colors"
                    aria-label="Știri AI"
                  >
                    <Newspaper size={22} />
                  </a>
                </div>
              </div>

              <div className="relative aspect-video rounded-2xl overflow-hidden border border-white/10 hidden md:block">
                <Image
                  src="/mihai-daniel-consultanta.jpg"
                  alt="Mihai Daniel — Crypto KOL"
                  fill
                  loading="lazy"
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 480px"
                />
              </div>
            </div>

            <div>
              <h2 className="text-2xl font-bold mb-2">Agency inquiry</h2>
              <p className="text-gray-400 mb-6 text-sm">
                Share your brief — we respond within 2 business days.
              </p>
              <PartnershipInquiryForm />
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}


