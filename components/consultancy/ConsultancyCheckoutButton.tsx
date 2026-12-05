'use client';

import type { ReactNode } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import ConsultancyEmailField from '@/components/consultancy/ConsultancyEmailField';
import ConsultancyRecoveryConsent from '@/components/consultancy/ConsultancyRecoveryConsent';
import { useConsultancyCheckout } from '@/components/consultancy/useConsultancyCheckout';

type ConsultancyCheckoutButtonProps = {
  label: string;
  ariaLabel: string;
  trackingLabel?: string;
  className?: string;
  children?: ReactNode;
};

export default function ConsultancyCheckoutButton({
  label,
  ariaLabel,
  trackingLabel = 'consultanta_page_stripe',
  className = '',
  children,
}: ConsultancyCheckoutButtonProps) {
  const tCommon = useTranslations('common');
  const checkout = useConsultancyCheckout(trackingLabel);

  return (
    <form noValidate onSubmit={checkout.submit} className="flex w-full flex-col gap-3">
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
      <div className="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <button
          type="submit"
          disabled={checkout.isLoading}
          aria-label={ariaLabel}
          className={`inline-flex w-full sm:w-auto items-center justify-center gap-3 px-10 py-4 rounded-xl bg-yellow-500 hover:bg-yellow-400 disabled:opacity-70 disabled:cursor-not-allowed text-black font-bold text-lg transition-colors ${className}`}
        >
          {checkout.isLoading ? (
            <>
              <Loader2 size={20} className="animate-spin" />
              {tCommon('processing')}
            </>
          ) : (
            <>
              {label}
              <ArrowRight size={20} />
            </>
          )}
        </button>
        {children}
      </div>
    </form>
  );
}
