import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { ListHero } from '@/components/catalog/list-hero';
import {
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  DownloadIcon,
  GlobeIcon,
  InfoIcon,
  LightbulbIcon,
  SettingsIcon,
  UserIcon,
} from '@/components/icons';
import { Link } from '@/i18n/navigation';
import {
  CONTACT_TOPICS,
  type ContactTopic,
  mailtoHref,
  SELF_SERVICE,
  type SelfServiceId,
  TOPICS_WITH_BODY,
} from '@/lib/contact/mailto';
import {
  BriefcaseIcon,
  BugIcon,
  ChatIcon,
  CookieIcon,
  MailIcon,
  SendIcon,
  ShieldIcon,
} from './contact-icons';
import styles from './contact.module.css';
import { CopyAddress } from './copy-address';

const TOPIC_ICONS: Record<ContactTopic, ReactNode> = {
  bug: <BugIcon size={24} />,
  idea: <LightbulbIcon size={24} />,
  account: <UserIcon size={24} />,
  privacy: <ShieldIcon size={24} />,
  business: <BriefcaseIcon size={24} />,
};

const SELF_ICONS: Record<SelfServiceId, ReactNode> = {
  data: <DownloadIcon size={22} />,
  ads: <CookieIcon size={22} />,
  settings: <SettingsIcon size={22} />,
  about: <InfoIcon size={22} />,
};

const TIPS = ['game', 'device', 'browser', 'what', 'screenshot'] as const;

const ADDRESS_ID = 'contact-address';

/** The address with a line-break opportunity after the "@", so a narrow phone never splits a word. */
function BreakableAddress({ email }: { email: string }) {
  const at = email.indexOf('@');
  if (at < 0) return email;
  return (
    <>
      {email.slice(0, at + 1)}
      <wbr />
      {email.slice(at + 1)}
    </>
  );
}

/**
 * The contact page (slice 3.5, polished in 5.60): the list pages' hero with the email card, one
 * card per topic whose link opens the mail app with a subject (and, for bugs, a short template),
 * tips for a bug report, and what players can do without writing. Server-rendered; only "Copy
 * address" runs in the browser. `email` is always `PRIVACY_CONTACT`, passed in by the page.
 */
export function ContactView({ email }: { email: string }) {
  const t = useTranslations('contact');
  return (
    <div className={styles.page}>
      <ListHero title={t('title')} icon={<ChatIcon size={38} />} intro={t('intro')}>
        <section className={styles.emailCard} aria-labelledby="contact-email-label">
          <span className={styles.emailIcon} aria-hidden="true">
            <MailIcon size={26} />
          </span>
          <div className={styles.emailText}>
            <h2 id="contact-email-label" className={styles.emailLabel}>
              {t('email.label')}
            </h2>
            <a id={ADDRESS_ID} className={styles.address} href={mailtoHref(email)}>
              <BreakableAddress email={email} />
            </a>
          </div>
          <CopyAddress address={email} targetId={ADDRESS_ID} />
        </section>
        <ul className={styles.chips}>
          <li className={styles.chip}>
            <ClockIcon size={16} />
            {t('email.reply')}
          </li>
          <li className={styles.chip}>
            <GlobeIcon size={16} />
            {t('email.languages')}
          </li>
        </ul>
      </ListHero>

      <section className={styles.section} aria-labelledby="contact-topics">
        <header className={styles.sectionHead}>
          <h2 id="contact-topics" className={styles.sectionTitle}>
            {t('topics.title')}
          </h2>
          <p className={styles.sectionIntro}>{t('topics.intro')}</p>
        </header>
        <ul className={styles.topics}>
          {CONTACT_TOPICS.map((topic) => {
            const titleId = `contact-topic-${topic}`;
            const href = mailtoHref(email, {
              subject: t(`topics.${topic}.subject`),
              body: TOPICS_WITH_BODY.includes(topic) ? t(`topics.bug.body`) : undefined,
            });
            return (
              <li key={topic} className={styles.topic} data-topic={topic}>
                <span className={styles.topicIcon} aria-hidden="true">
                  {TOPIC_ICONS[topic]}
                </span>
                <h3 id={titleId} className={styles.topicTitle}>
                  {t(`topics.${topic}.title`)}
                </h3>
                <p className={styles.topicText}>{t(`topics.${topic}.text`)}</p>
                <a
                  className={styles.topicAction}
                  href={href}
                  aria-describedby={titleId}
                  data-contact-topic={topic}
                >
                  <SendIcon size={18} />
                  {t('topics.action')}
                </a>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="contact-tips">
        <div className={styles.tips}>
          <header className={styles.sectionHead}>
            <h2 id="contact-tips" className={styles.sectionTitle}>
              {t('tips.title')}
            </h2>
            <p className={styles.sectionIntro}>{t('tips.intro')}</p>
          </header>
          <ul className={styles.checklist}>
            {TIPS.map((tip) => (
              <li key={tip}>
                <span className={styles.check} aria-hidden="true">
                  <CheckIcon size={16} />
                </span>
                {t(`tips.${tip}`)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="contact-self">
        <header className={styles.sectionHead}>
          <h2 id="contact-self" className={styles.sectionTitle}>
            {t('self.title')}
          </h2>
          <p className={styles.sectionIntro}>{t('self.intro')}</p>
        </header>
        <ul className={styles.selfList}>
          {SELF_SERVICE.map((item) => (
            <li key={item.id}>
              <Link
                className={styles.self}
                href={'anchor' in item ? `${item.path}#${item.anchor}` : item.path}
                data-contact-self={item.id}
              >
                <span className={styles.selfIcon} aria-hidden="true">
                  {SELF_ICONS[item.id]}
                </span>
                <span className={styles.selfText}>
                  <span className={styles.selfTitle}>{t(`self.${item.id}.title`)}</span>
                  <span className={styles.selfLine}>{t(`self.${item.id}.text`)}</span>
                </span>
                <span className={styles.selfArrow} aria-hidden="true">
                  <ChevronRightIcon />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
