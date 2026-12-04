import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import {
  ClockIcon,
  CookieIcon,
  CopyrightIcon,
  DocumentIcon,
  JoystickIcon,
  MailIcon,
  MegaphoneIcon,
  ScaleIcon,
  SparkleIcon,
  StarIcon,
  TagIcon,
  TrophyIcon,
  UserIcon,
} from '@/components/icons';
import { Link } from '@/i18n/navigation';
import { CONTACT_ID, mailtoHref, TERMS_GLANCE, TERMS_SECTIONS } from '@/lib/legal/sections';
import { LegalActions, LegalPage, LegalSection, legalButton } from './legal-page';

const SECTION_ICONS: Record<(typeof TERMS_SECTIONS)[number]['id'], ReactNode> = {
  service: <JoystickIcon />,
  accounts: <UserIcon />,
  fairPlay: <TrophyIcon />,
  names: <TagIcon />,
  ads: <MegaphoneIcon />,
  rights: <CopyrightIcon />,
  liability: <ScaleIcon />,
  changes: <ClockIcon />,
};

const GLANCE_ICONS: Record<(typeof TERMS_GLANCE)[number]['key'], ReactNode> = {
  free: <SparkleIcon />,
  guest: <UserIcon />,
  fairPlay: <TrophyIcon />,
  names: <TagIcon />,
  ads: <MegaphoneIcon />,
  removeAds: <StarIcon />,
};

/**
 * Terms of use (slice 3.5; laid out in slice 5.61): a plain draft for the owner's legal review
 * (docs/setup/phase-3.md). The ad and purchase paragraphs describe what the ad manager does
 * (docs/adr/0023). The paragraphs render unchanged; the hero chip, the "At a glance" cards, the
 * table of contents and the buttons only frame them.
 */
export function TermsContent({ updated, contact }: { updated: Date; contact: string }) {
  const t = useTranslations('terms');
  const tl = useTranslations('legal');
  const format = useFormatter();
  const mailto = mailtoHref(contact);

  return (
    <LegalPage
      title={t('title')}
      intro={t('intro')}
      updated={t('updated', {
        date: format.dateTime(updated, { dateStyle: 'long', timeZone: 'UTC' }),
      })}
      icon={<DocumentIcon size={36} />}
      glanceTitle={tl('atAGlance')}
      glance={TERMS_GLANCE.map((card) => ({
        href: `#${card.target}`,
        title: t(`glance.${card.key}.title`),
        text: t(`glance.${card.key}.text`),
        icon: GLANCE_ICONS[card.key],
      }))}
      tocLabel={tl('onThisPage')}
      toc={[
        ...TERMS_SECTIONS.map((section) => ({ id: section.id, label: t(`${section.key}.title`) })),
        { id: CONTACT_ID, label: t('contact.title') },
      ]}
      backToTop={tl('backToTop')}
    >
      {TERMS_SECTIONS.map((section) => (
        <LegalSection
          key={section.id}
          id={section.id}
          title={t(`${section.key}.title`)}
          icon={SECTION_ICONS[section.id]}
        >
          {section.paragraphs.map((p) => (
            // Every id/paragraph pair above exists in the catalogs (the message test checks both).
            <p key={p}>{t(`${section.key}.${p}` as 'service.p1')}</p>
          ))}
          {section.id === 'ads' ? (
            <LegalActions>
              {/* The last paragraph points to the privacy page for ads, cookies and consent. */}
              <Link href="/privacy#ads" className={legalButton.secondary}>
                <CookieIcon size={18} aria-hidden="true" />
                {t('privacyAds')}
              </Link>
            </LegalActions>
          ) : null}
        </LegalSection>
      ))}
      <LegalSection id={CONTACT_ID} title={t('contact.title')} icon={<MailIcon />} tone="contact">
        <p>
          {t.rich('contact.p1', {
            email: contact.trim(),
            link: (chunks) => (mailto ? <a href={mailto}>{chunks}</a> : chunks),
          })}
        </p>
        <LegalActions>
          {mailto ? (
            <a href={mailto} className={legalButton.primary}>
              <MailIcon size={18} aria-hidden="true" />
              {t('contact.emailButton')}
            </a>
          ) : null}
          <Link href="/contact" className={legalButton.secondary}>
            {tl('contactPage')}
          </Link>
        </LegalActions>
      </LegalSection>
    </LegalPage>
  );
}
