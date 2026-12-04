import type { Locale } from '@ayvago/shared';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { TermsContent } from '@/components/legal/terms-content';
import { PRIVACY_CONTACT } from '@/lib/ads/config';
import { localizedAlternates } from '@/lib/seo';

type Props = { params: Promise<{ locale: Locale }> };

/** Bump when the text changes in substance. */
const UPDATED = new Date('2026-11-19T00:00:00Z');

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'terms' });
  return {
    title: t('title'),
    description: t('description'),
    alternates: localizedAlternates(locale, '/terms'),
  };
}

/**
 * Terms of use (slice 3.5): a plain draft for the owner's legal review (docs/setup/phase-3.md).
 * The ad and purchase paragraphs describe what the ad manager does (docs/adr/0023). Laid out as the
 * shared legal page (slice 5.61); the sections and anchors are in `lib/legal/sections.ts`.
 */
export default async function TermsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <TermsContent updated={UPDATED} contact={PRIVACY_CONTACT} />;
}
