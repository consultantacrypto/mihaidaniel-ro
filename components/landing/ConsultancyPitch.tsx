'use client';

import { Link } from '@/i18n/navigation';
import { ArrowRight, Crown, Loader2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import ConsultancyEmailField from '@/components/consultancy/ConsultancyEmailField';
import ConsultancyRecoveryConsent from '@/components/consultancy/ConsultancyRecoveryConsent';
import { useConsultancyCheckout } from '@/components/consultancy/useConsultancyCheckout';
import { trackBuyConsultancy } from '@/lib/analytics';

type ConsultancyPitchProps = {
  title?: string;
  description?: string;
  showPageLink?: boolean;
  /** GA4 event_label for Stripe CTA (e.g. audit-portofoliu_stripe) */
  trackingLabel?: string;
  /** GA4 event_label for link to /consultanta-crypto */
  pageLinkTrackingLabel?: string;
};

export default function ConsultancyPitch({
  title = 'Vrei o analiză aplicată pe portofoliul tău?',
  description =
    'Rezervă o sesiune VIP 1-la-1 de 60 de minute. Audităm pozițiile, stabilim strategia de exit și iei decizii cu claritate — nu cu emoție.',
  showPageLink = true,
  trackingLabel = 'money_page_stripe',
  pageLinkTrackingLabel = 'money_page_consultanta',
}: ConsultancyPitchProps) {
  const tCommon = useTranslations('common');
  const isEn = useLocale() === 'en';
  const checkout = useConsultancyCheckout(trackingLabel);

  return (
    <section className="py-20 border-t border-white/5">
      <div className="container mx-auto px-6">
        <div className="max-w-4xl mx-auto rounded-3xl border border-yellow-500/30 bg-gradient-to-br from-[#1a1500]/80 to-[#0a0f1e] p-10 md:p-14 text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-yellow-500/5 pointer-events-none" />
          <div className="relative z-10">
            <Crown className="w-10 h-10 text-yellow-500 mx-auto mb-4" />
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
              {title}
            </h2>
            <p className="text-gray-300 text-lg mb-8 max-w-2xl mx-auto leading-relaxed">
              {description}
            </p>
            <form noValidate onSubmit={checkout.submit} className="mx-auto mb-0 flex w-full max-w-md flex-col gap-4">
              <ConsultancyEmailField
                id={`consultancy-email-${trackingLabel}`}
                value={checkout.email}
                issue={checkout.issue}
                disabled={checkout.isLoading}
                onChange={checkout.onEmailChange}
              />
              <ConsultancyRecoveryConsent
                id={`recovery-consent-${trackingLabel}`}
                checked={checkout.recoveryConsent}
                disabled={checkout.isLoading}
                onChange={checkout.onRecoveryConsentChange}
              />
              <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <button
                type="submit"
                disabled={checkout.isLoading}
                className="inline-flex items-center justify-center gap-2 px-10 py-4 bg-gradient-to-r from-yellow-600 to-yellow-500 hover:from-yellow-500 hover:to-yellow-400 disabled:opacity-70 text-black font-black text-lg rounded-xl transition-all"
              >
                {checkout.isLoading ? (
                  <>
                    <Loader2 size={20} className="animate-spin" />
                    {tCommon('processing')}
                  </>
                ) : (
                  <>
                    {isEn ? 'Book the session — €200' : 'Rezervă sesiunea — 200 €'}
                    <ArrowRight size={20} />
                  </>
                )}
              </button>
              {showPageLink && (
                <Link
                  href="/consultanta-crypto"
                  onClick={() => trackBuyConsultancy(pageLinkTrackingLabel)}
                  className="text-yellow-400 hover:text-yellow-300 font-semibold text-sm underline-offset-4 hover:underline"
                >
                  {isEn ? 'See full details' : 'Vezi detalii complete'}
                </Link>
              )}
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
