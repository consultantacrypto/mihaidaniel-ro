'use client';

import { Mail } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import ConsultancyCheckoutButton from '@/components/consultancy/ConsultancyCheckoutButton';

const BOOKING_EMAIL = 'contact@stirilecrypto.ro';
const BOOKING_SUBJECT = {
  ro: 'Rezervare consultație 1 la 1',
  en: 'Book a 1-on-1 consultation',
} as const;

export function consultancyBookingMailto(locale: 'ro' | 'en' = 'ro'): string {
  return `mailto:${BOOKING_EMAIL}?subject=${encodeURIComponent(BOOKING_SUBJECT[locale])}`;
}

type ConsultancyBookingActionsProps = {
  trackingLabel: string;
};

export default function ConsultancyBookingActions({
  trackingLabel,
}: ConsultancyBookingActionsProps) {
  const locale = useLocale() === 'en' ? 'en' : 'ro';
  const t = useTranslations('consultancyPage.hero');
  const tEmail = useTranslations('consultancyPage.emailCta');

  const tBonus = useTranslations('consultancyPage');

  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <ConsultancyCheckoutButton
        label={t('cta')}
        ariaLabel={t('ctaAria')}
        trackingLabel={trackingLabel}
      >
        <a
          href={consultancyBookingMailto(locale)}
          aria-label={tEmail('aria')}
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 px-6 py-4 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] hover:border-white/25 text-white font-semibold text-base leading-snug transition-colors"
        >
          <Mail size={18} className="shrink-0 text-yellow-300" aria-hidden />
          <span className="text-left">{tEmail('label')}</span>
        </a>
      </ConsultancyCheckoutButton>
      <p className="text-sm leading-relaxed text-gray-400">{tBonus('bonus')}</p>
    </div>
  );
}
