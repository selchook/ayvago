// The sign-in buttons' screen state (slice 5.54): which provider is opening, the error of the
// last attempt with what Retry repeats, and the same-email step. Pure, so the components stay
// thin and the transitions are unit-tested. The sign-in itself stays in `store.ts`.
import type { PendingLink, SignInError, SignInProvider } from './store';

type SignInFailureError = Exclude<SignInError, { kind: 'existingAccount' }>;

/** What a sign-in button started: a plain sign-in, or the second step of the same-email case. */
export type SignInAttempt =
  { step: 'signIn'; provider: SignInProvider } | { step: 'continue'; pending: PendingLink };

export type SignInUiState = {
  /** The provider whose popup is open; every button is disabled meanwhile. */
  busy: SignInProvider | null;
  /** The last attempt's failure and the attempt itself, so Retry can repeat it. */
  error: (SignInFailureError & { attempt: SignInAttempt }) | null;
  /** Kept until the player cancels it or it succeeds, so a failed second step can be retried. */
  pending: PendingLink | null;
};

export const IDLE: SignInUiState = { busy: null, error: null, pending: null };

export type SignInUiAction =
  | { type: 'start'; attempt: SignInAttempt }
  | { type: 'finish'; attempt: SignInAttempt; result: SignInError | null }
  | { type: 'dismiss' }
  | { type: 'cancelPending' };

/** The provider whose popup an attempt opens. */
export function attemptProvider(attempt: SignInAttempt): SignInProvider {
  return attempt.step === 'signIn' ? attempt.provider : attempt.pending.existing;
}

export function signInUiReducer(state: SignInUiState, action: SignInUiAction): SignInUiState {
  switch (action.type) {
    case 'start':
      return { ...state, busy: attemptProvider(action.attempt), error: null };
    case 'finish': {
      const { result, attempt } = action;
      if (result?.kind === 'existingAccount')
        return { busy: null, error: null, pending: result.pending };
      if (result) return { ...state, busy: null, error: { ...result, attempt } };
      // Signed in, or the player closed the popup: back to the buttons. A finished second step
      // leaves the same-email card; a closed one keeps it so the player can try again.
      return { busy: null, error: null, pending: state.pending };
    }
    case 'dismiss':
      return { ...state, error: null };
    case 'cancelPending':
      return { ...state, error: null, pending: null };
  }
}

// ---------- "Welcome, <name>!" after a sign-in ----------

/** The account states the welcome cares about. */
export type AccountKind = 'none' | 'guest' | 'registered';

/** A sign-in button press counts for this long: the auth state may change after the popup. */
export const WELCOME_WINDOW_MS = 2 * 60 * 1000;

/**
 * True when the account just became a registered one (from signed out or a guest) shortly after
 * the player pressed a sign-in button on this page. A page load with an existing session, a sign
 * out or a closed popup never greets.
 */
export function shouldWelcome(
  previous: AccountKind | null,
  next: AccountKind,
  attemptAt: number | null,
  now: number,
): boolean {
  if (attemptAt === null || now - attemptAt > WELCOME_WINDOW_MS) return false;
  return next === 'registered' && (previous === 'none' || previous === 'guest');
}

// When the player last pressed a sign-in button on this page (ms), for `shouldWelcome`.
let lastAttemptAt: number | null = null;

export function markSignInAttempt(now = Date.now()): void {
  lastAttemptAt = now;
}

/** The last sign-in press, cleared so one sign-in greets once. */
export function takeSignInAttempt(): number | null {
  const at = lastAttemptAt;
  lastAttemptAt = null;
  return at;
}

export function peekSignInAttempt(): number | null {
  return lastAttemptAt;
}
