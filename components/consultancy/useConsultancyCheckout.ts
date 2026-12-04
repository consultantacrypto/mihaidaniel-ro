'use client';

import { FormEvent, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { startCheckout } from '@/lib/checkout';
import {
  CheckoutEmailError,
  consultancyEmailIssue,
  parseCustomerEmail,
  type ConsultancyEmailIssue,
} from '@/lib/checkout-email';

export function useConsultancyCheckout(trackingLabel: string) {
  const tCommon = useTranslations('common');
  const locale = useLocale() === 'en' ? 'en' : 'ro';
  const [email, setEmail] = useState('');
  const [issue, setIssue] = useState<ConsultancyEmailIssue | null>(null);
  const [recoveryConsent, setRecoveryConsent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const pending = useRef(false);

  const onEmailChange = (value: string) => {
    setEmail(value);
    if (issue) setIssue(null);
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (pending.current) return;
    const nextIssue = consultancyEmailIssue(email);
    if (nextIssue) {
      setIssue(nextIssue);
      return;
    }
    const parsed = parseCustomerEmail(email);
    if (!parsed) {
      setIssue('invalid');
      return;
    }
    pending.current = true;
    setIssue(null);
    setIsLoading(true);
    try {
      await startCheckout('consultancy', trackingLabel, {
        email: parsed,
        locale,
        recoveryConsent,
      });
    } catch (error) {
      pending.current = false;
      setIsLoading(false);
      if (error instanceof CheckoutEmailError) {
        setIssue('invalid');
        return;
      }
      console.error('[consultancy-checkout]', error);
      alert(error instanceof Error ? error.message : tCommon('checkoutError'));
    }
  };

  return {
    email,
    issue,
    isLoading,
    onEmailChange,
    submit,
    recoveryConsent,
    onRecoveryConsentChange: setRecoveryConsent,
  };
}
