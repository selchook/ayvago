'use client';

import { Link } from '@/i18n/navigation';
import { useLanguageLinks } from '../language-controls';
import styles from './shell.module.css';

/**
 * The footer's "English · Türkçe": crawlable links to this page in each language, the current one
 * marked (slice 5.57). Client-side only because the links need the current path.
 */
export function FooterLanguages({ label }: { label: string }) {
  const links = useLanguageLinks();
  return (
    <ul className={styles.footerLanguages} aria-label={label} data-testid="footer-languages">
      {links.map(({ locale, name, props }) => (
        <li key={locale}>
          <Link {...props} className={styles.footerLanguage}>
            {name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
