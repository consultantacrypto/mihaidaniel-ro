'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

type ConsultancyRecoveryConsentProps = {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

export default function ConsultancyRecoveryConsent({
  id,
  checked,
  disabled = false,
  onChange,
}: ConsultancyRecoveryConsentProps) {
  const t = useTranslations('common');

  return (
    <div className="flex items-start gap-2.5">
      <input
        id={id}
        name="recovery_consent"
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-4 w-4 shrink-0 accent-yellow-500"
      />
      <p className="text-left text-sm leading-relaxed text-gray-300">
        <label htmlFor={id} className="cursor-pointer">
          {t('recoveryConsent')}
        </label>{' '}
        <Link
          href="/confidentialitate"
          className="whitespace-nowrap text-blue-300 underline underline-offset-2 hover:text-white"
        >
          {t('recoveryPrivacy')}
        </Link>
      </p>
    </div>
  );
}
