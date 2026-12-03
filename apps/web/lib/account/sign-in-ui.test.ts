import { describe, expect, it } from 'vitest';
import {
  attemptProvider,
  IDLE,
  markSignInAttempt,
  peekSignInAttempt,
  shouldWelcome,
  signInUiReducer,
  takeSignInAttempt,
  WELCOME_WINDOW_MS,
  type SignInAttempt,
} from './sign-in-ui';
import type { PendingLink } from './store';

// The sign-in buttons' screen state and the welcome rule (slice 5.54).

const pending: PendingLink = { attempted: 'facebook', existing: 'google', credential: {} as never };
const google: SignInAttempt = { step: 'signIn', provider: 'google' };
const facebook: SignInAttempt = { step: 'signIn', provider: 'facebook' };
const second: SignInAttempt = { step: 'continue', pending };

describe('signInUiReducer', () => {
  it('marks the provider whose popup opens and clears an earlier error', () => {
    const failed = signInUiReducer(IDLE, {
      type: 'finish',
      attempt: google,
      result: { kind: 'popupBlocked', code: 'auth/popup-blocked' },
    });
    const next = signInUiReducer(failed, { type: 'start', attempt: facebook });
    expect(next).toEqual({ busy: 'facebook', error: null, pending: null });
  });

  it('opens the provider that has the email for the second step', () => {
    expect(attemptProvider(second)).toBe('google');
    expect(signInUiReducer({ ...IDLE, pending }, { type: 'start', attempt: second }).busy).toBe(
      'google',
    );
  });

  it('keeps a failure with the attempt, so Retry repeats it', () => {
    const busy = signInUiReducer(IDLE, { type: 'start', attempt: google });
    const next = signInUiReducer(busy, {
      type: 'finish',
      attempt: google,
      result: { kind: 'network', code: 'auth/network-request-failed' },
    });
    expect(next.busy).toBeNull();
    expect(next.error).toEqual({
      kind: 'network',
      code: 'auth/network-request-failed',
      attempt: google,
    });
  });

  it('moves to the same-email step when the email has another provider', () => {
    const next = signInUiReducer(
      { busy: 'facebook', error: null, pending: null },
      {
        type: 'finish',
        attempt: facebook,
        result: { kind: 'existingAccount', code: undefined, pending },
      },
    );
    expect(next).toEqual({ busy: null, error: null, pending });
  });

  it('keeps the same-email step when its second popup fails or is closed', () => {
    const busy = { busy: 'google' as const, error: null, pending };
    const failed = signInUiReducer(busy, {
      type: 'finish',
      attempt: second,
      result: { kind: 'popupBlocked', code: undefined },
    });
    expect(failed.pending).toBe(pending);
    expect(failed.error?.attempt).toBe(second);
    const closed = signInUiReducer(busy, { type: 'finish', attempt: second, result: null });
    expect(closed).toEqual({ busy: null, error: null, pending });
  });

  it('dismisses an error and cancels the same-email step', () => {
    const withError = signInUiReducer(
      { ...IDLE, pending },
      { type: 'finish', attempt: second, result: { kind: 'generic', code: undefined } },
    );
    expect(signInUiReducer(withError, { type: 'dismiss' })).toEqual({ ...IDLE, pending });
    expect(signInUiReducer(withError, { type: 'cancelPending' })).toEqual(IDLE);
  });
});

describe('shouldWelcome', () => {
  const now = 1_000_000;

  it('greets a signed-out player or a guest who just became registered', () => {
    expect(shouldWelcome('none', 'registered', now - 5000, now)).toBe(true);
    expect(shouldWelcome('guest', 'registered', now - 5000, now)).toBe(true);
  });

  it('never greets without a recent press on a sign-in button', () => {
    expect(shouldWelcome('guest', 'registered', null, now)).toBe(false);
    expect(shouldWelcome('guest', 'registered', now - WELCOME_WINDOW_MS - 1, now)).toBe(false);
  });

  it('never greets a page load, a sign out or a new guest', () => {
    expect(shouldWelcome(null, 'registered', now, now)).toBe(false);
    expect(shouldWelcome('registered', 'none', now, now)).toBe(false);
    expect(shouldWelcome('none', 'guest', now, now)).toBe(false);
    expect(shouldWelcome('registered', 'registered', now, now)).toBe(false);
  });
});

describe('sign-in attempts', () => {
  it('remembers the last press until it is taken once', () => {
    markSignInAttempt(42);
    expect(peekSignInAttempt()).toBe(42);
    expect(takeSignInAttempt()).toBe(42);
    expect(takeSignInAttempt()).toBeNull();
  });
});
