'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { levelProgress, type Locale } from '@ayvago/shared';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { reconcilePreferences, signOut, useAccount, type AccountState } from '@/lib/account/store';
import {
  peekSignInAttempt,
  shouldWelcome,
  takeSignInAttempt,
  type AccountKind,
} from '@/lib/account/sign-in-ui';
import { CheckIcon, CloseIcon, UserIcon } from '../icons';
import popover from '../popover.module.css';
import { Avatar } from './avatar';
import { LevelChip, useLevelLabel } from './level-chip';
import { GuestSavePanel, SignInPanel } from './sign-in-panel';
import { useProvidersLabel } from './providers-label';
import styles from './account.module.css';

export function AccountMenu() {
  const t = useTranslations('account');
  const tp = useTranslations('progress');
  const levelLabel = useLevelLabel();
  const locale = useLocale() as Locale;
  const account = useAccount();
  const providersLabel = useProvidersLabel();
  const router = useRouter();
  const pathname = usePathname();

  // Lives in the top bar, so it runs on every page: applies or saves account preferences.
  const signedInUid = account.status === 'signedIn' ? account.uid : null;
  const profileLoaded = account.status === 'signedIn' && account.profile !== null;
  useEffect(() => {
    if (!signedInUid || !profileLoaded) return;
    reconcilePreferences(locale, (next) => router.replace(pathname, { locale: next }));
  }, [signedInUid, profileLoaded, locale, pathname, router]);

  const menuRef = useRef<HTMLDetailsElement>(null);
  const welcome = useWelcome(account);
  // A guest who saved their progress from this menu sees the welcome instead of the open menu;
  // focus goes back to the trigger so it is not lost inside the closed panel.
  useEffect(() => {
    const menu = menuRef.current;
    if (!welcome.shown || !menu?.open) return;
    const hadFocus = menu.contains(document.activeElement);
    menu.open = false;
    if (hadFocus) menu.querySelector('summary')?.focus();
  }, [welcome.shown]);

  if (account.status === 'disabled') return null;
  // Same footprint as the real trigger, so the top bar does not shift once auth has loaded.
  if (account.status === 'loading') {
    return <span className={`${popover.trigger} ${styles.placeholder}`} aria-hidden="true" />;
  }

  if (account.status === 'signedOut') {
    return (
      // Keyed by state so the menu closes when the player signs out.
      <details key="signedOut" className={popover.popover} data-popover>
        <summary className={popover.trigger} aria-label={t('menuLabel')}>
          <UserIcon />
          <span className={`${popover.triggerText} ${styles.wideOnly}`}>{t('signIn')}</span>
        </summary>
        <div className={`${popover.panel} ${styles.panel}`} data-account-panel="signedOut">
          <SignInPanel compact />
          <p className={`${popover.hint} ${styles.menuHint}`}>{t('guestHint')}</p>
        </div>
      </details>
    );
  }

  const name = account.profile?.username ?? null;
  const avatarId = account.profile?.avatarId ?? null;
  const xp = account.profile?.xp ?? 0;
  const progress = levelProgress(xp);
  return (
    <>
      {/* Keyed by state; a guest upgrade keeps it, and the welcome below then closes it. */}
      <details key="signedIn" ref={menuRef} className={popover.popover} data-popover>
        <summary
          className={`${popover.trigger} ${styles.levelTrigger}`}
          aria-label={account.profile ? `${t('menuLabel')}, ${levelLabel(xp)}` : t('menuLabel')}
          title={account.profile ? levelLabel(xp) : undefined}
          data-account={account.isGuest ? 'guest' : 'registered'}
        >
          <Avatar uid={account.uid} name={name} avatarId={avatarId} size={26} />
          <span className={`${popover.triggerText} ${styles.wideOnly} ${styles.name}`}>{name}</span>
          {account.profile ? (
            <span className={styles.triggerChip}>
              <LevelChip xp={xp} size={26} />
            </span>
          ) : null}
        </summary>
        <div
          className={`${popover.panel} ${styles.panel}`}
          data-account-panel={account.isGuest ? 'guest' : 'registered'}
        >
          <div className={styles.identity}>
            <Avatar uid={account.uid} name={name} avatarId={avatarId} size={44} />
            <div>
              <strong className={styles.title} data-testid="account-name">
                {name}
              </strong>
              {account.isGuest ? (
                <span className={styles.badge}>{t('guestBadge')}</span>
              ) : (
                <span className={styles.provider}>
                  {t('signedInWith', { providers: providersLabel(account.providers) })}
                </span>
              )}
            </div>
          </div>
          {account.profile ? (
            <div className={styles.level} data-testid="account-level">
              <LevelChip xp={xp} size={34} />
              <div>
                <strong>{tp('level', { level: progress.level })}</strong>
                <span className={styles.provider}>
                  {progress.needed
                    ? tp('toNext', {
                        xp: new Intl.NumberFormat(locale).format(progress.needed - progress.into),
                        next: progress.level + 1,
                      })
                    : tp('maxLevel')}
                </span>
              </div>
            </div>
          ) : null}
          {account.isGuest ? <GuestSavePanel compact /> : null}
          <Link
            href="/profile"
            className={styles.secondaryButton}
            onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}
          >
            {t('profileLink')}
          </Link>
          {account.isAdmin ? (
            <Link
              href="/admin"
              className={styles.secondaryButton}
              onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}
            >
              {t('adminLink')}
            </Link>
          ) : null}
          {account.isGuest ? null : (
            <button type="button" className={styles.secondaryButton} onClick={() => signOut()}>
              {t('signOut')}
            </button>
          )}
        </div>
      </details>
      {welcome.shown && !account.isGuest ? (
        <SignInWelcome name={name} onClose={welcome.close} />
      ) : null}
    </>
  );
}

function accountKind(account: AccountState): AccountKind | null {
  if (account.status === 'signedOut') return 'none';
  if (account.status === 'signedIn') return account.isGuest ? 'guest' : 'registered';
  return null;
}

/** How long the welcome stays on screen. */
const WELCOME_MS = 6000;

/**
 * Shows "Welcome, <name>!" once when the account becomes a registered one right after the player
 * pressed a sign-in button (`shouldWelcome`); never on a page load with an existing session.
 */
function useWelcome(account: AccountState) {
  const kind = accountKind(account);
  const previous = useRef<AccountKind | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (kind === null) return;
    const before = previous.current;
    previous.current = kind;
    if (before === kind) return;
    if (shouldWelcome(before, kind, peekSignInAttempt(), Date.now())) {
      takeSignInAttempt();
      setShown(true);
    }
  }, [kind]);

  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(false), WELCOME_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);

  return { shown, close: () => setShown(false) };
}

/** The welcome note under the top bar after a sign-in (slice 5.54). */
export function SignInWelcome({ name, onClose }: { name: string | null; onClose: () => void }) {
  const t = useTranslations('account.welcome');
  return (
    <div className={styles.welcomeToast} role="status" data-testid="sign-in-welcome">
      <span className={styles.welcomeIcon} aria-hidden="true">
        <CheckIcon size={18} />
      </span>
      <div className={styles.welcomeText}>
        <strong>{name ? t('named', { name }) : t('plain')}</strong>
        <span>{t('body')}</span>
      </div>
      <button
        type="button"
        className={styles.dismissButton}
        onClick={onClose}
        aria-label={t('close')}
        title={t('close')}
      >
        <CloseIcon size={16} />
      </button>
    </div>
  );
}
