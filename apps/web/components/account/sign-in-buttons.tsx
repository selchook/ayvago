'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useReducer } from 'react';
import type { Locale } from '@ayvago/shared';
import {
  continueSignIn,
  SIGN_IN_OPTIONS,
  signInWith,
  type SignInProvider,
} from '@/lib/account/store';
import {
  IDLE,
  markSignInAttempt,
  signInUiReducer,
  type SignInAttempt,
  type SignInUiState,
} from '@/lib/account/sign-in-ui';
import { CloseIcon, FacebookLogo, GoogleLogo, InfoIcon, UserIcon } from '../icons';
import styles from './account.module.css';

const BUTTON_CLASS: Record<SignInProvider, string> = {
  google: styles.googleButton!,
  facebook: styles.facebookButton!,
};

const LOGO: Record<SignInProvider, () => React.ReactNode> = {
  google: () => <GoogleLogo size={20} />,
  facebook: () => <FacebookLogo size={20} />,
};

export type SignInPurpose = 'continue' | 'save';

/**
 * The sign-in buttons of every entry point (account menu, profile page): one per enabled
 * provider, the error of the last attempt with Retry, and the next step when the email already
 * belongs to an account of the other provider (docs/adr/0028-social-sign-in-providers.md).
 */
export function SignInButtons({ purpose }: { purpose: SignInPurpose }) {
  const locale = useLocale() as Locale;
  const [state, dispatch] = useReducer(signInUiReducer, IDLE);

  async function attempt(next: SignInAttempt) {
    markSignInAttempt();
    dispatch({ type: 'start', attempt: next });
    const result =
      next.step === 'signIn'
        ? await signInWith(next.provider, locale)
        : await continueSignIn(next.pending, locale);
    dispatch({ type: 'finish', attempt: next, result });
  }

  return (
    <SignInButtonsView
      providers={SIGN_IN_OPTIONS}
      purpose={purpose}
      state={state}
      onAttempt={attempt}
      onDismiss={() => dispatch({ type: 'dismiss' })}
      onCancelPending={() => dispatch({ type: 'cancelPending' })}
    />
  );
}

/**
 * The buttons for a given state (slice 5.54): full-width 48 px provider buttons in each brand's
 * colours; while one popup is open its button says "Opening Google…" with a spinner and the
 * others wait; a failure is an inline alert with Retry; the same-email case is a two-step card.
 */
export function SignInButtonsView({
  providers,
  purpose,
  state,
  onAttempt,
  onDismiss,
  onCancelPending,
}: {
  providers: readonly SignInProvider[];
  purpose: SignInPurpose;
  state: SignInUiState;
  onAttempt: (attempt: SignInAttempt) => void;
  onDismiss: () => void;
  onCancelPending: () => void;
}) {
  const t = useTranslations('account');
  const { busy, error, pending } = state;
  const providerName = (provider: SignInProvider) => t(`providers.${provider}`);

  // `short` replaces the label where the stack is narrow (a guest's menu on a small phone).
  const button = (
    provider: SignInProvider,
    label: string,
    attempt: SignInAttempt,
    short?: string,
  ) => {
    const opening = busy === provider;
    return (
      <button
        key={provider}
        type="button"
        className={`${styles.providerButton} ${BUTTON_CLASS[provider]}`}
        onClick={() => onAttempt(attempt)}
        disabled={busy !== null}
        aria-busy={opening || undefined}
        data-provider={provider}
      >
        <span className={styles.providerLogo}>{LOGO[provider]()}</span>
        {opening ? (
          <span className={styles.providerLabel}>
            {t('opening', { provider: providerName(provider) })}
          </span>
        ) : short ? (
          <>
            <span className={`${styles.providerLabel} ${styles.labelLong}`}>{label}</span>
            <span className={`${styles.providerLabel} ${styles.labelShort}`}>{short}</span>
          </>
        ) : (
          <span className={styles.providerLabel}>{label}</span>
        )}
        {opening ? <span className={styles.spinner} aria-hidden="true" /> : null}
      </button>
    );
  };

  const alert = error ? (
    <div className={styles.alert} role="alert" data-testid="sign-in-error">
      <span className={styles.alertIcon} aria-hidden="true">
        <InfoIcon size={18} />
      </span>
      <div className={styles.alertText}>
        <strong>{t('errorTitle')}</strong>
        <span>{t(`errors.${error.kind}`)}</span>
        {error.code ? (
          <span className={styles.errorCode}>{t('errors.code', { code: error.code })}</span>
        ) : null}
      </div>
      <div className={styles.alertActions}>
        {/* Another try cannot help while the method is switched off on this site. */}
        {error.kind !== 'notAvailable' ? (
          <button
            type="button"
            className={styles.retryButton}
            onClick={() => onAttempt(error.attempt)}
            disabled={busy !== null}
            data-retry
          >
            {t('retry')}
          </button>
        ) : null}
        <button
          type="button"
          className={styles.dismissButton}
          onClick={onDismiss}
          aria-label={t('dismiss')}
          title={t('dismiss')}
        >
          <CloseIcon size={16} />
        </button>
      </div>
    </div>
  ) : null;

  // Announces the open popup to screen readers; the button shows it too.
  const status = (
    <span className="visually-hidden" role="status">
      {busy ? t('opening', { provider: providerName(busy) }) : ''}
    </span>
  );

  if (pending) {
    return (
      <div className={styles.linkStep} data-testid="sign-in-existing-account">
        <div className={styles.linkHead}>
          <span className={styles.linkIcon} aria-hidden="true">
            <UserIcon size={18} />
          </span>
          <strong role="status">{t('existingAccount.title')}</strong>
        </div>
        <p className={styles.linkBody}>
          {t('existingAccount.body', { existing: providerName(pending.existing) })}
        </p>
        <ol className={styles.linkSteps}>
          <li>
            {button(
              pending.existing,
              t('continueWith', { provider: providerName(pending.existing) }),
              { step: 'continue', pending },
            )}
          </li>
          <li>
            <span>
              {t('existingAccount.then', {
                attempted: providerName(pending.attempted),
                existing: providerName(pending.existing),
              })}
            </span>
          </li>
        </ol>
        {alert}
        <button
          type="button"
          className={styles.linkButton}
          onClick={onCancelPending}
          disabled={busy !== null}
        >
          {t('existingAccount.cancel')}
        </button>
        {status}
      </div>
    );
  }

  return (
    <div className={styles.signInButtons} data-busy={busy ?? undefined}>
      {providers.map((provider) =>
        button(
          provider,
          t(purpose === 'save' ? 'saveWith' : 'continueWith', { provider: providerName(provider) }),
          { step: 'signIn', provider },
          purpose === 'save' ? t('saveWithShort', { provider: providerName(provider) }) : undefined,
        ),
      )}
      {alert}
      {status}
    </div>
  );
}
