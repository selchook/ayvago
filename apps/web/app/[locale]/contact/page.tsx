import type { Locale } from '@ayvago/shared';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ContactView } from '@/components/contact/contact-view';
import { PRIVACY_CONTACT } from '@/lib/ads/config';
import { localizedAlternates } from '@/lib/seo';

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'contact' });
  return {
    title: t('title'),
    description: t('description'),
    alternates: localizedAlternates(locale, '/contact'),
  };
}

/**
 * Contact (slice 3.5, polished in 5.60): the same address as the footer and the privacy page.
 * Email only: there is no contact form and no backend behind this page.
 */
export default async function ContactPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ContactView email={PRIVACY_CONTACT} />;
}
