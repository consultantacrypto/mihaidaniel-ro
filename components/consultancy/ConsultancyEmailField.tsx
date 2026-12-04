'use client';

import { useTranslations } from 'next-intl';
import type { ConsultancyEmailIssue } from '@/lib/checkout-email';

type ConsultancyEmailFieldProps = {
  id: string;
  value: string;
  issue: ConsultancyEmailIssue | null;
  disabled?: boolean;
  onChange: (value: string) => void;
};

export default function ConsultancyEmailField({
  id,
  value,
  issue,
  disabled = false,
  onChange,
}: ConsultancyEmailFieldProps) {
  const t = useTranslations('common');
  const errorId = `${id}-error`;
  const invalid = issue !== null;

  return (
    <div className="w-full">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-300">
        {t('emailLabel')}
      </label>
      <input
        id={id}
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        disabled={disabled}
        value={value}
        placeholder={t('emailPlaceholder')}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={`w-full rounded-xl border bg-white/[0.04] px-4 py-3 text-base text-white outline-none placeholder:text-gray-500 focus:border-yellow-500/70 disabled:opacity-70 ${
          invalid ? 'border-red-400/80' : 'border-white/15'
        }`}
      />
      {issue ? (
        <p id={errorId} role="alert" aria-live="assertive" className="mt-1.5 text-sm text-red-300">
          {issue === 'empty' ? t('emailEmpty') : t('emailInvalid')}
        </p>
      ) : null}
    </div>
  );
}
