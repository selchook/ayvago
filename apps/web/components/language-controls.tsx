'use client';

import { LOCALE_NATIVE_NAMES, type Locale } from '@ayvago/shared';
import { useLocale } from 'next-intl';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { CheckIcon } from './icons';
import styles from './popover.module.css';

// Language pickers (slice 5.56) in the look of the theme controls' segmented row: each option
// is the language's native name with its code, the current one filled with a check. No flags: a
// flag names a country, not a language.

function OptionLabel({ locale }: { locale: Locale }) {
  return (
    <>
      <span className={styles.optionCheck} aria-hidden="true">
        <CheckIcon size={14} strokeWidth={3} />
      </span>
      <span className={styles.optionName}>{LOCALE_NATIVE_NAMES[locale]}</span>
      <span className={styles.optionCode} aria-hidden="true">
        {locale.toUpperCase()}
      </span>
    </>
  );
}

/**
 * The props of a real link to the current page in each language: crawlers find every language
 * version and a switch keeps the player on the page they are reading. `aria-current="true"`
 * marks the language the page is in (both links lead to the same page). Shared by the Settings
 * popover and the site footer (slice 5.57).
 */
export function useLanguageLinks() {
  const active = useLocale();
  const pathname = usePathname();
  return routing.locales.map((locale) => ({
    locale,
    name: LOCALE_NATIVE_NAMES[locale],
    props: {
      href: pathname,
      locale,
      hrefLang: locale,
      lang: locale,
      'aria-current': locale === active ? ('true' as const) : undefined,
    },
  }));
}

/** The top bar's Settings popover: the language links in the segmented look. */
export function LanguageLinks({ labelledBy }: { labelledBy: string }) {
  const links = useLanguageLinks();
  return (
    <ul className={styles.segmented} aria-labelledby={labelledBy} data-testid="language-links">
      {links.map(({ locale, props }) => (
        <li key={locale}>
          <Link {...props} className={styles.segment}>
            <OptionLabel locale={locale} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * The profile's Settings card: a radio group that replaces the page with its version in the
 * chosen language. The account copy is updated by the account menu once the page is in the new
 * language (`reconcilePreferences`).
 */
export function LanguageRadios({ legend }: { legend: string }) {
  const active = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  return (
    <fieldset className={`${styles.segmented} ${styles.segmentedFieldset}`}>
      <legend className="visually-hidden">{legend}</legend>
      {routing.locales.map((locale) => (
        <label key={locale} lang={locale} className={styles.segment}>
          <input
            type="radio"
            name="language"
            value={locale}
            checked={locale === active}
            onChange={() => router.replace(pathname, { locale })}
          />
          <OptionLabel locale={locale} />
        </label>
      ))}
    </fieldset>
  );
}
