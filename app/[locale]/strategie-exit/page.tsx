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

const PATH = '/strategie-exit';

const COPY = {
  ro: {
    title: 'Strategie Exit Bitcoin — Ghid Gratuit + Plan Personalizat | Mihai Daniel',
    description:
      'Descarcă ghidul gratuit de strategie exit bitcoin. Apoi rezervă consultanță 1-la-1 pentru un plan aplicat pe portofoliul tău.',
    keywords: [
      'strategie exit bitcoin',
      'când să vinzi bitcoin',
      'plan exit crypto',
      'take profit bitcoin',
    ],
    breadcrumb: 'Strategie Exit Bitcoin',
    badge: 'Strategie exit',
    heroTitle: 'Strategie Exit Bitcoin',
    highlight: 'Vinde inteligent, nu din panică',
    heroDescription:
      'Majoritatea investitorilor pierd profitul la vârf sau la fund. Învață un framework de exit înainte să ai nevoie de el — când piața se mișcă rapid.',
    guideTitle: 'Ghid gratuit: AI-ul tău de Trading',
    guideDescription:
      'Tutorial despre cum să folosești ChatGPT în investiții și trading — trimis instant pe email.',
    pitchTitle: 'Vrei un plan de exit personalizat?',
    pitchDescription:
      'În sesiunea VIP stabilim nivelurile tale de take-profit, scenariile de bear market și regulile clare — ca să nu mai vinzi din emoție.',
  },
  en: {
    title: 'Bitcoin Exit Strategy — Free Guide + Personal Plan | Mihai Daniel',
    description:
      'Download the free Bitcoin exit-strategy guide. Then book 1-on-1 consulting for a plan applied to your portfolio.',
    keywords: [
      'bitcoin exit strategy',
      'when to sell bitcoin',
      'crypto exit plan',
      'bitcoin take profit',
    ],
    breadcrumb: 'Bitcoin Exit Strategy',
    badge: 'Exit strategy',
    heroTitle: 'Bitcoin Exit Strategy',
    highlight: 'Sell with a plan, not in a panic',
    heroDescription:
      'Most investors give back their profit at the top or the bottom. Learn an exit framework before you need it — when the market moves fast.',
    guideTitle: 'Free guide: Your trading AI',
    guideDescription:
      'A tutorial on using ChatGPT for investing and trading — sent to your email instantly.',
    pitchTitle: 'Want a personal exit plan?',
    pitchDescription:
      'In the VIP session we set your take-profit levels, bear-market scenarios, and clear rules — so you stop selling on emotion.',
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

export default async function StrategieExitPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isEn = locale === 'en';
  const copy = isEn ? COPY.en : COPY.ro;

  return (
    <main className="min-h-screen flex flex-col bg-[#020617] text-white font-sans selection:bg-green-500/30">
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
        accent="green"
      />

      <section className="pb-20">
        <div className="container mx-auto px-6 max-w-xl">
          <LeadMagnetForm title={copy.guideTitle} description={copy.guideDescription} />
        </div>
      </section>

      <ConsultancyPitch
        title={copy.pitchTitle}
        description={copy.pitchDescription}
        trackingLabel="strategie-exit_stripe"
        pageLinkTrackingLabel="strategie-exit_consultanta_page"
      />

      <Footer />
    </main>
  );
}
