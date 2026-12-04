'use client';

import { FormEvent, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { startCheckout } from '@/lib/checkout';
import { parseCustomerEmail } from '@/lib/checkout-email';

export function useConsultancyCheckout(trackingLabel: string) {
  const tCommon = useTranslations('common');
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const pending = useRef(false);

  const onEmailChange = (value: string) => {
    setEmail(value);
    if (invalid) setInvalid(false);
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (pending.current) return;
    const parsed = parseCustomerEmail(email);
    if (!parsed) {
      setInvalid(true);
      return;
    }
    pending.current = true;
    setInvalid(false);
    setIsLoading(true);
    try {
      await startCheckout('consultancy', trackingLabel, { email: parsed });
    } catch (error) {
      console.error('[consultancy-checkout]', error);
      alert(error instanceof Error ? error.message : tCommon('checkoutError'));
      pending.current = false;
      setIsLoading(false);
    }
  };

  return { email, invalid, isLoading, onEmailChange, submit };
}
