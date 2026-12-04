'use client';

import { useLocale } from 'next-intl';

type StirileCryptoAffiliationProps = {
  className?: string;
};

export default function StirileCryptoAffiliation({
  className,
}: StirileCryptoAffiliationProps) {
  const isEn = useLocale() === 'en';

  return (
    <p className={className}>
      <a
        href="https://www.stirilecrypto.ro/autori/daniel-mihai"
        className="text-blue-400 underline underline-offset-2 hover:text-blue-300"
      >
        {isEn ? 'Editor at Știrile Crypto' : 'Redactor la Știrile Crypto'}
      </a>{' '}
      {isEn
        ? '(stirilecrypto.ro) — crypto news in Romanian. The consulting on this site is separate from the publication.'
        : '(stirilecrypto.ro) — știri crypto în română. Consultanța de pe acest site este separată de publicație.'}
    </p>
  );
}
