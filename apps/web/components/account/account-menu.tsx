'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { levelProgress, type Locale } from '@ayvago/shared';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { reconcilePreferences, signOut, useAccount, type AccountState } from '@/lib/account/store';
import {
  peekSignInAttempt,
  shouldWelcome,
  takeSignInAttempt,
  type AccountKind,
} from '@/lib/account/sign-in-ui';
import { ShieldIcon } from '../admin/admin-icons';
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  ExitIcon,
  MedalIcon,
  SettingsIcon,
  UserIcon,
} from '../icons';
import popover from '../popover.module.css';
import { Avatar } from './avatar';
import { LevelChip, useLevelLabel } from './level-chip';
import { GuestSavePanel, SignInPanel } from './sign-in-panel';
import { useProvidersLabel } from './providers-label';
import styles from './account.module.css';

type SignedInAccountState = Extract<AccountState, { status: 'signedIn' }>;

/**
 * The top bar's account menu (slice 5.56 polish): signed out, a "Sign in" pill that opens the
 * sign-in panel; signed in, a pill with the avatar, the name (from 640 px), the level ring and a
 * chevron that opens `AccountPanel`.
 */
export function AccountMenu() {
  const t = useTranslations('account');
  const levelLabel = useLevelLabel();
  const locale = useLocale() as Locale;
  const account = useAccount();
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
  // The signed-out trigger, invisible: the top bar does not shift once auth has loaded.
  if (account.status === 'loading') {
    return (
      <span
        className={`${popover.trigger} ${styles.signInTrigger} ${styles.placeholder}`}
        aria-hidden="true"
        data-testid="account-placeholder"
      >
        <UserIcon />
        <span className={`${popover.triggerText} ${styles.wideOnly}`}>{t('signIn')}</span>
      </span>
    );
  }

  if (account.status === 'signedOut') {
    return (
      // Keyed by state so the menu closes when the player signs out.
      <details key="signedOut" className={popover.popover} data-popover>
        <summary
          className={`${popover.trigger} ${styles.signInTrigger}`}
          aria-label={t('menuLabel')}
        >
          <UserIcon />
          <span className={`${popover.triggerText} ${styles.wideOnly}`}>{t('signIn')}</span>
        </summary>
        <div
          className={`${popover.panel} ${popover.dropdown} ${styles.panel}`}
          data-account-panel="signedOut"
        >
          <SignInPanel compact />
          <p className={`${popover.hint} ${styles.menuHint}`}>{t('guestHint')}</p>
        </div>
      </details>
    );
  }

  const name = account.profile?.username ?? null;
  const xp = account.profile?.xp ?? 0;
  return (
    <>
      {/* Keyed by state; a guest upgrade keeps it, and the welcome below then closes it. */}
      <details key="signedIn" ref={menuRef} className={popover.popover} data-popover>
        <summary
          className={`${popover.trigger} ${styles.accountTrigger}`}
          aria-label={account.profile ? `${t('menuLabel')}, ${levelLabel(xp)}` : t('menuLabel')}
          title={account.profile ? levelLabel(xp) : undefined}
          data-account={account.isGuest ? 'guest' : 'registered'}
        >
          <span className={styles.triggerAvatar}>
            <Avatar
              uid={account.uid}
              name={name}
              avatarId={account.profile?.avatarId ?? null}
              size={30}
            />
          </span>
          <span className={`${popover.triggerText} ${styles.wideOnly} ${styles.name}`}>{name}</span>
          {account.profile ? (
            <span className={styles.triggerChip}>
              <LevelChip xp={xp} size={28} />
            </span>
          ) : null}
          <ChevronDownIcon size={16} className={styles.chevron} />
        </summary>
        <AccountPanel account={account} />
      </details>
      {welcome.shown && !account.isGuest ? (
        <SignInWelcome name={name} onClose={welcome.close} />
      ) : null}
    </>
  );
}

/** A click on one of the menu's links closes the menu (the page may not change: a #hash). */
function closeMenu(event: React.MouseEvent<HTMLElement>) {
  if ((event.target as Element).closest('a')) {
    event.currentTarget.closest('details')?.removeAttribute('open');
  }
}

/**
 * The open menu of a signed-in player (slice 5.56): a header card with the avatar, the name, Guest
 * or the sign-in method and the level with its progress bar; a guest's save card; then the menu
 * rows (Profile, Badges, Settings, Admin for admins) and, for an account, Sign out under a rule.
 */
export function AccountPanel({ account }: { account: SignedInAccountState }) {
  const t = useTranslations('account');
  const tm = useTranslations('account.menu');
  const tp = useTranslations('progress');
  const levelLabel = useLevelLabel();
  const locale = useLocale() as Locale;
  const providersLabel = useProvidersLabel();
  const name = account.profile?.username ?? null;
  const avatarId = account.profile?.avatarId ?? null;
  const xp = account.profile?.xp ?? 0;
  const progress = levelProgress(xp);
  const share = progress.needed ? progress.into / progress.needed : 1;
  const rows: { href: string; label: string; icon: ReactNode; id: string }[] = [
    { id: 'profile', href: '/profile', label: tm('profile'), icon: <UserIcon size={18} /> },
    { id: 'badges', href: '/profile#progress', label: tm('badges'), icon: <MedalIcon size={18} /> },
    {
      id: 'settings',
      href: '/profile#settings',
      label: tm('settings'),
      icon: <SettingsIcon size={18} />,
    },
    ...(account.isAdmin
      ? [{ id: 'admin', href: '/admin', label: tm('admin'), icon: <ShieldIcon size={18} /> }]
      : []),
  ];

  return (
    <div
      className={`${popover.panel} ${popover.dropdown} ${styles.panel}`}
      data-account-panel={account.isGuest ? 'guest' : 'registered'}
      onClick={closeMenu}
    >
      <div className={styles.headerCard}>
        <div className={styles.identity}>
          <Avatar uid={account.uid} name={name} avatarId={avatarId} size={48} />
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
            <div className={styles.levelLine}>
              <strong>{tp('level', { level: progress.level })}</strong>
              <span>
                {progress.needed
                  ? tp('toNext', {
                      xp: new Intl.NumberFormat(locale).format(progress.needed - progress.into),
                      next: progress.level + 1,
                    })
                  : tp('maxLevel')}
              </span>
            </div>
            <span
              className={styles.xpBar}
              role="progressbar"
              aria-label={levelLabel(xp)}
              aria-valuemin={0}
              aria-valuemax={progress.needed || 1}
              aria-valuenow={progress.needed ? progress.into : 1}
            >
              <span style={{ width: `${Math.round(share * 100)}%` }} />
            </span>
          </div>
        ) : null}
      </div>
      {account.isGuest ? <GuestSavePanel compact /> : null}
      <nav aria-label={tm('label')}>
        <ul className={styles.menuList}>
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={row.href} className={styles.menuRow} data-menu-row={row.id}>
                <span className={styles.rowIcon} aria-hidden="true">
                  {row.icon}
                </span>
                <span className={styles.rowLabel}>{row.label}</span>
                <ChevronRightIcon size={16} className={styles.rowChevron} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {account.isGuest ? null : (
        <button
          type="button"
          className={`${styles.menuRow} ${styles.signOutRow}`}
          data-menu-row="signOut"
          onClick={() => signOut()}
        >
          <span className={styles.rowIcon} aria-hidden="true">
            <ExitIcon size={18} />
          </span>
          <span className={styles.rowLabel}>{t('signOut')}</span>
        </button>
      )}
    </div>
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
