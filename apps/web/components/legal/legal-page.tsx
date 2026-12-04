import type { ReactNode } from 'react';
import { ArrowUpIcon, ChevronDownIcon, ChevronRightIcon } from '@/components/icons';
import { LegalToc, type TocItem } from './legal-toc';
import styles from './legal-page.module.css';

// The legal pages' shared layout (slice 5.61): Privacy and Terms of use. Hook-free, so the server
// pages render it and the tests render it to static markup; only the desktop table of contents'
// highlight (`LegalToc`) and the privacy page's `AdChoice` run in the browser.

export type GlanceCard = { href: string; title: string; text: string; icon: ReactNode };

/** The page: hero, "At a glance", then the table of contents beside the sections. */
export function LegalPage({
  title,
  intro,
  updated,
  icon,
  glanceTitle,
  glance,
  tocLabel,
  toc,
  backToTop,
  children,
}: {
  title: string;
  intro: string;
  /** "Last updated: November 20, 2026", shown as a chip. */
  updated: string;
  icon: ReactNode;
  glanceTitle: string;
  glance: readonly GlanceCard[];
  tocLabel: string;
  toc: readonly TocItem[];
  backToTop: string;
  children: ReactNode;
}) {
  return (
    <article className={styles.page}>
      <header className={styles.hero}>
        <span className={styles.heroIcon} aria-hidden="true">
          {icon}
        </span>
        <div className={styles.heroHead}>
          <h1 className={styles.heroTitle}>{title}</h1>
          <p className={styles.updated}>{updated}</p>
        </div>
        <p className={styles.heroIntro}>{intro}</p>
      </header>

      <section className={styles.glance} aria-labelledby="glance-heading">
        <h2 id="glance-heading" className={styles.glanceTitle}>
          {glanceTitle}
        </h2>
        <ul className={styles.glanceGrid}>
          {glance.map((card) => (
            <li key={`${card.href}-${card.title}`}>
              <a className={styles.glanceCard} href={card.href}>
                <span className={styles.glanceIcon} aria-hidden="true">
                  {card.icon}
                </span>
                <span className={styles.glanceBody}>
                  <span className={styles.glanceName}>{card.title}</span>
                  <span className={styles.glanceText}>{card.text}</span>
                </span>
                <ChevronRightIcon className={styles.glanceArrow} size={18} />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <div className={styles.layout}>
        <aside className={styles.aside}>
          <LegalToc items={toc} label={tocLabel} />
        </aside>
        <div className={styles.body}>
          <details className={styles.tocDetails}>
            <summary className={styles.tocSummary}>
              <span>{tocLabel}</span>
              <ChevronDownIcon className={styles.tocChevron} size={18} />
            </summary>
            <nav aria-label={tocLabel}>
              <ol className={styles.tocList}>
                {toc.map((item) => (
                  <li key={item.id}>
                    <a className={styles.tocLink} href={`#${item.id}`}>
                      {item.label}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </details>
          {children}
          <p className={styles.backToTop}>
            <a href="#top" className={styles.backLink}>
              <ArrowUpIcon size={16} />
              {backToTop}
            </a>
          </p>
        </div>
      </div>
    </article>
  );
}

/** One section of legal text as a card: an icon tile beside its heading, then the paragraphs. */
export function LegalSection({
  id,
  title,
  icon,
  children,
  tone,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  children: ReactNode;
  /** `contact` gives the closing contact section its accent card. */
  tone?: 'contact';
}) {
  return (
    <section id={id} className={styles.section} data-tone={tone} aria-labelledby={`${id}-heading`}>
      <div className={styles.sectionHead}>
        <span className={styles.sectionIcon} aria-hidden="true">
          {icon}
        </span>
        <h2 id={`${id}-heading`} className={styles.sectionTitle}>
          {title}
        </h2>
      </div>
      <div className={styles.prose}>{children}</div>
    </section>
  );
}

/** A row of buttons under a section's text. */
export function LegalActions({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}

/** A settings card inside a section (the privacy page's ad choice). */
export function LegalSettings({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.settings}>
      <span className={styles.settingsIcon} aria-hidden="true">
        {icon}
      </span>
      <div className={styles.settingsBody}>{children}</div>
    </div>
  );
}

/** Class names for buttons and links the pages build themselves (`Link` or `<a>`). */
export const legalButton = {
  primary: `${styles.button} ${styles.primary}`,
  secondary: styles.button,
};
