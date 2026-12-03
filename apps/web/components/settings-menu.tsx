'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useAccount } from '@/lib/account/store';
import { ChevronRightIcon, GlobeIcon, PaletteIcon, SettingsIcon } from './icons';
import { LanguageLinks } from './language-controls';
import styles from './popover.module.css';
import { ThemeControls } from './theme-controls';

/**
 * The top bar's Settings popover (slice 5.56; it replaced the theme palette and the separate
 * language button): Appearance (theme and colour mode) and Language, then "All settings" on the
 * profile for players with a profile. The trigger shows the current language's code on wide
 * screens so the language stays easy to find.
 */
export function SettingsMenu() {
  const t = useTranslations('settings');
  const tt = useTranslations('theme');
  const locale = useLocale();
  const account = useAccount();
  return (
    <details className={styles.popover} data-popover data-settings-menu>
      <summary
        className={`${styles.trigger} ${styles.settingsTrigger}`}
        aria-label={t('triggerLabel')}
        title={t('triggerLabel')}
        data-testid="settings-trigger"
      >
        <SettingsIcon />
        <span className={styles.localeTag} aria-hidden="true">
          {locale.toUpperCase()}
        </span>
      </summary>
      <div className={`${styles.panel} ${styles.dropdown}`} data-testid="settings-panel">
        <p className={styles.panelTitle}>{t('title')}</p>
        <div role="group" className={styles.section} aria-labelledby="settings-appearance">
          <p id="settings-appearance" className={styles.sectionTitle}>
            <PaletteIcon size={16} />
            {tt('label')}
          </p>
          <ThemeControls name="ayvago-switcher" />
        </div>
        <div role="group" className={styles.section} aria-labelledby="settings-language">
          <p id="settings-language" className={styles.sectionTitle}>
            <GlobeIcon size={16} />
            {t('language')}
          </p>
          <LanguageLinks labelledBy="settings-language" />
        </div>
        {/* The profile's settings exist for any player with a profile, guests included. */}
        {account.status === 'signedIn' ? (
          <Link
            href="/profile#settings"
            className={styles.footerLink}
            data-testid="all-settings"
            onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}
          >
            {t('allSettings')}
            <ChevronRightIcon size={16} />
          </Link>
        ) : null}
      </div>
    </details>
  );
}
