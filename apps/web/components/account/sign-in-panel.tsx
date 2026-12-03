'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { SIGN_IN_OPTIONS, type SignInProvider } from '@/lib/account/store';
import { HeartIcon, HourglassIcon, SparkleIcon, TrophyIcon } from '../icons';
import { SignInButtons } from './sign-in-buttons';
import styles from './account.module.css';

// The sign-in panel of every entry point (slice 5.54): the top bar's account menu, the signed-out
// profile page and a guest's "save your progress" card share these parts, so signing in reads
// the same everywhere. With social providers signing in and signing up are one action.

/** What an account brings, as three lines with icon tiles. */
export function SignInBenefits({ compact = false }: { compact?: boolean }) {
  const t = useTranslations('account.panel');
  return (
    <ul
      className={styles.benefits}
      data-compact={compact || undefined}
      aria-label={t('benefitsLabel')}
    >
      <li>
        <span className={styles.benefitIcon} aria-hidden="true">
          <SparkleIcon size={compact ? 16 : 18} />
        </span>
        {t('benefitScores')}
      </li>
      <li>
        <span className={styles.benefitIcon} aria-hidden="true">
          <TrophyIcon size={compact ? 16 : 18} />
        </span>
        {t('benefitBoards')}
      </li>
      <li>
        <span className={styles.benefitIcon} aria-hidden="true">
          <HeartIcon size={compact ? 16 : 18} />
        </span>
        {t('benefitFavorites')}
      </li>
    </ul>
  );
}

/** "By continuing, you agree to the Terms of use and the Privacy policy." */
export function SignInLegal() {
  const t = useTranslations('account.panel');
  return (
    <p className={styles.legal}>
      {t.rich('legal', {
        terms: (chunks) => <Link href="/terms">{chunks}</Link>,
        privacy: (chunks) => <Link href="/privacy">{chunks}</Link>,
      })}
    </p>
  );
}

/** "Google or Facebook" ("Google veya Facebook"): the providers a player can choose. */
export function useProviderChoice() {
  const t = useTranslations('account');
  const locale = useLocale();
  return (providers: readonly SignInProvider[]) =>
    new Intl.ListFormat(locale, { type: 'disjunction' }).format(
      providers.map((provider) => t(`providers.${provider}`)),
    );
}

/**
 * Signing in, for a player who is not signed in: a title, "New here? Signing in creates your
 * account", what an account brings, the provider buttons and the terms line. `compact` is the
 * account menu's version; the profile page uses the full one with a real heading.
 */
export function SignInPanel({
  compact = false,
  benefits = true,
  headingId,
  headingLevel,
}: {
  compact?: boolean;
  /** False where the page shows the benefits itself (the signed-out profile, beside the panel). */
  benefits?: boolean;
  headingId?: string;
  /** 2 or 3 where the panel is a page section; the menu uses plain strong text. */
  headingLevel?: 2 | 3;
}) {
  const t = useTranslations('account.panel');
  const Heading = headingLevel ? (`h${headingLevel}` as const) : 'strong';
  return (
    <div
      className={styles.signInPanel}
      data-compact={compact || undefined}
      data-testid="sign-in-panel"
    >
      <div className={styles.panelHead}>
        <Heading id={headingId} className={styles.panelTitle}>
          {compact ? t('title') : t('pageTitle')}
        </Heading>
        <p className={styles.panelLead}>{t('newHere')}</p>
      </div>
      {benefits ? <SignInBenefits compact={compact} /> : null}
      <SignInButtons purpose="continue" />
      <SignInLegal />
    </div>
  );
}

/**
 * A guest's "save your progress" card: playing as a guest, what is at risk, the level and XP
 * that would be lost, and the provider buttons that link the guest to an account.
 */
export function GuestSavePanel({
  level,
  xp,
  compact = false,
  headingId,
  headingLevel,
}: {
  /** The guest's level and XP; left out while the profile loads. */
  level?: number;
  xp?: number;
  compact?: boolean;
  headingId?: string;
  headingLevel?: 2 | 3;
}) {
  const t = useTranslations('account');
  const locale = useLocale();
  const providerChoice = useProviderChoice();
  const Heading = headingLevel ? (`h${headingLevel}` as const) : 'strong';
  const hasStake = level !== undefined && xp !== undefined && xp > 0;
  return (
    <div className={styles.guestSave} data-compact={compact || undefined} data-testid="guest-save">
      <div className={styles.guestSaveInfo}>
        <div className={styles.guestSaveHead}>
          <span className={styles.guestSaveIcon} aria-hidden="true">
            <HourglassIcon size={compact ? 18 : 20} />
          </span>
          <div>
            <Heading id={headingId} className={styles.panelTitle}>
              {t('save.title')}
            </Heading>
            <p className={styles.panelLead}>{t('guest.risk')}</p>
          </div>
        </div>
        {hasStake ? (
          <p className={styles.stake} data-testid="guest-stake">
            {t('guest.atStake', {
              level,
              xp: new Intl.NumberFormat(locale).format(xp),
            })}
          </p>
        ) : null}
        {compact ? null : <SignInBenefits />}
      </div>
      <div className={styles.guestSaveAction}>
        <p className={styles.saveLead}>
          {t('save.lead', { providers: providerChoice(SIGN_IN_OPTIONS) })}
        </p>
        <SignInButtons purpose="save" />
        <SignInLegal />
      </div>
    </div>
  );
}
