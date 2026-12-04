import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import MoneyPageHero from '@/components/landing/MoneyPageHero';
import LeadMagnetForm from '@/components/LeadMagnetForm';
import ConsultancyPitch from '@/components/landing/ConsultancyPitch';
import JsonLd from '@/components/JsonLd';
import { buildBreadcrumbSchema } from '@/lib/seo/schemas/breadcrumb';
import { buildPageMetadata } from '@/lib/seo/metadata';
import { SITE_URL } from '@/lib/seo/constants';

const PATH = '/audit-portofoliu';

const COPY = {
  ro: {
    title: 'Audit Portofoliu Crypto — Ghid Gratuit + Consultanță | Mihai Daniel',
    description:
      'Descarcă gratuit ghidul de audit portofoliu crypto. Apoi rezervă o sesiune 1-la-1 pentru analiză aplicată pe pozițiile tale.',
    keywords: [
      'audit portofoliu crypto',
      'analiză portofoliu bitcoin',
      'consultanță crypto românia',
    ],
    breadcrumb: 'Audit Portofoliu',
    badge: 'Resursă gratuită',
    heroTitle: 'Audit Portofoliu Crypto',
    highlight: 'Framework aplicabil în 20 de minute',
    heroDescription:
      'Învață cum să evaluezi riscul, expunerea și calitatea activelor din portofoliu — înainte să pierzi capital pe o decizie emoțională.',
    guideTitle: 'Ghid gratuit: AI-ul tău de Trading',
    guideDescription:
      'Tutorial despre cum să folosești ChatGPT în investiții și trading — trimis instant pe email.',
    pitchTitle: 'Vrei o analiză aplicată pe portofoliul tău?',
    pitchDescription:
      'Rezervă o sesiune VIP 1-la-1 de 60 de minute. Parcurgem pozițiile tale reale, identificăm riscurile și iei decizii cu claritate.',
  },
  en: {
    title: 'Crypto Portfolio Audit — Free Guide + Consulting | Mihai Daniel',
    description:
      'Download the free crypto portfolio audit guide. Then book a 1-on-1 session for an analysis of your actual positions.',
    keywords: ['crypto portfolio audit', 'bitcoin portfolio analysis', 'crypto consulting'],
    breadcrumb: 'Portfolio Audit',
    badge: 'Free resource',
    heroTitle: 'Crypto Portfolio Audit',
    highlight: 'A framework you can apply in 20 minutes',
    heroDescription:
      'Learn how to assess the risk, exposure, and quality of the assets in your portfolio — before you lose capital on an emotional decision.',
    guideTitle: 'Free guide: Your trading AI',
    guideDescription:
      'A tutorial on using ChatGPT for investing and trading — sent to your email instantly.',
    pitchTitle: 'Want an analysis applied to your portfolio?',
    pitchDescription:
      'Book a 60-minute 1-on-1 VIP session. We go through your real positions, identify the risks, and you decide with clarity.',
  },
} as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isEn = locale === 'en';
  const copy = isEn ? COPY.en : COPY.ro;
  const path = isEn ? `/en${PATH}` : PATH;

  if (!isEn) {
    return buildPageMetadata({
      title: COPY.ro.title,
      description: COPY.ro.description,
      path: PATH,
      keywords: [...COPY.ro.keywords],
    });
  }

  return buildPageMetadata({
    title: copy.title,
    description: copy.description,
    path,
    locale: 'en_US',
    keywords: [...copy.keywords],
    alternates: {
      canonical: `${SITE_URL}${path}`,
      languages: {
        ro: `${SITE_URL}${PATH}`,
        en: `${SITE_URL}/en${PATH}`,
        'x-default': `${SITE_URL}${PATH}`,
      },
    },
  });
}

export default async function AuditPortofoliuPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isEn = locale === 'en';
  const copy = isEn ? COPY.en : COPY.ro;

  return (
    <main className="min-h-screen flex flex-col bg-[#020617] text-white font-sans selection:bg-blue-500/30">
      <JsonLd
        data={buildBreadcrumbSchema(
          [
            {
              name: copy.breadcrumb,
              path: isEn ? `/en${PATH}` : PATH,
            },
          ],
          isEn ? 'en' : 'ro'
        )}
      />
      <Navbar />

      <MoneyPageHero
        badge={copy.badge}
        title={copy.heroTitle}
        highlight={copy.highlight}
        description={copy.heroDescription}
        accent="blue"
      />

      <section className="pb-20">
        <div className="container mx-auto px-6 max-w-xl">
          <LeadMagnetForm title={copy.guideTitle} description={copy.guideDescription} />
        </div>
      </section>

      <ConsultancyPitch
        title={copy.pitchTitle}
        description={copy.pitchDescription}
        trackingLabel="audit-portofoliu_stripe"
        pageLinkTrackingLabel="audit-portofoliu_consultanta_page"
      />

      <Footer />
    </main>
  );
}
