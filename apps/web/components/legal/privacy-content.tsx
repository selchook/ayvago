import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import {
  CookieIcon,
  DatabaseIcon,
  DownloadIcon,
  LockIcon,
  MailIcon,
  MegaphoneIcon,
  ScaleIcon,
  SettingsIcon,
  ShieldIcon,
  TrashIcon,
  UserIcon,
} from '@/components/icons';
import { Link } from '@/i18n/navigation';
import { CONTACT_ID, mailtoHref, PRIVACY_GLANCE, PRIVACY_SECTIONS } from '@/lib/legal/sections';
import { AdChoice } from './ad-choice';
import { LegalActions, LegalPage, LegalSection, LegalSettings, legalButton } from './legal-page';

const SECTION_ICONS: Record<(typeof PRIVACY_SECTIONS)[number]['id'], ReactNode> = {
  data: <DatabaseIcon />,
  'delete-data': <TrashIcon />,
  storage: <CookieIcon />,
  ads: <MegaphoneIcon />,
  rights: <ScaleIcon />,
};

const GLANCE_ICONS: Record<(typeof PRIVACY_GLANCE)[number]['key'], ReactNode> = {
  store: <DatabaseIcon />,
  guest: <UserIcon />,
  sandbox: <LockIcon />,
  delete: <DownloadIcon />,
  ads: <CookieIcon />,
  rights: <ScaleIcon />,
};

/**
 * Privacy and cookies (Phase 3, slice 3.1; laid out in slice 5.61): what the platform stores, the
 * storage it uses, how ads and consent work, and the reader's rights: the GDPR on the English
 * page, KVKK on the Turkish one. The paragraphs are the legal text and render unchanged; the hero
 * chip, the "At a glance" cards, the table of contents and the buttons only frame them.
 */
export function PrivacyContent({ updated, contact }: { updated: Date; contact: string }) {
  const t = useTranslations('privacy');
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
      icon={<ShieldIcon size={36} />}
      glanceTitle={tl('atAGlance')}
      glance={PRIVACY_GLANCE.map((card) => ({
        href: `#${card.target}`,
        title: t(`glance.${card.key}.title`),
        text: t(`glance.${card.key}.text`),
        icon: GLANCE_ICONS[card.key],
      }))}
      tocLabel={tl('onThisPage')}
      toc={[
        ...PRIVACY_SECTIONS.map((section) => ({
          id: section.id,
          label: t(`${section.key}.title`),
        })),
        { id: CONTACT_ID, label: t('contact.title') },
      ]}
      backToTop={tl('backToTop')}
    >
      {PRIVACY_SECTIONS.map((section) => (
        <LegalSection
          key={section.id}
          id={section.id}
          title={t(`${section.key}.title`)}
          icon={SECTION_ICONS[section.id]}
        >
          {section.paragraphs.map((p) => (
            // Every key/paragraph pair above exists in the catalogs (the message test checks both).
            <p key={p}>{t(`${section.key}.${p}` as 'data.p1')}</p>
          ))}
          {section.id === 'delete-data' ? (
            <LegalActions>
              {/* The text says it is done on the Profile page, under "Your data" (#data there). */}
              <Link href="/profile#data" className={legalButton.primary}>
                <UserIcon size={18} aria-hidden="true" />
                {t('openProfile')}
              </Link>
            </LegalActions>
          ) : null}
          {section.id === 'ads' ? (
            <LegalSettings icon={<SettingsIcon />}>
              <AdChoice />
            </LegalSettings>
          ) : null}
        </LegalSection>
      ))}
      <LegalSection id={CONTACT_ID} title={t('contact.title')} icon={<MailIcon />} tone="contact">
        <p>
          {mailto ? (
            t.rich('contact.withEmail', {
              email: contact.trim(),
              link: (chunks) => <a href={mailto}>{chunks}</a>,
            })
          ) : (
            <Link href="/profile">{t('contact.withoutEmail')}</Link>
          )}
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
