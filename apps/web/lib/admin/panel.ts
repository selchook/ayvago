import { normalizeSearch } from '@/lib/catalog/search';

// Pure helpers of the admin panel (slice 5.55): the tabs and their place in the address, the
// tab list's keyboard, the games filter and the App Check share. No React, no Firebase.

export const ADMIN_TABS = [
  'flags',
  'games',
  'report',
  'feedback',
  'players',
  'appCheck',
  'ads',
] as const;
export type AdminTab = (typeof ADMIN_TABS)[number];

export const DEFAULT_TAB: AdminTab = 'flags';

/** The tab named by `?tab=` in a query string; anything else is the default tab. */
export function parseTab(search: string): AdminTab {
  const value = new URLSearchParams(search).get('tab');
  return (ADMIN_TABS as readonly string[]).includes(value ?? '')
    ? (value as AdminTab)
    : DEFAULT_TAB;
}

/**
 * The query string with `tab` set (other parameters kept, the default tab left out), with its
 * leading "?" or empty.
 */
export function withTab(search: string, tab: AdminTab): string {
  const params = new URLSearchParams(search);
  if (tab === DEFAULT_TAB) params.delete('tab');
  else params.set('tab', tab);
  const next = params.toString();
  return next ? `?${next}` : '';
}

/**
 * Where a key press moves the focus in a horizontal tab list: the arrows step and wrap, Home and
 * End jump to the ends; null for any other key. Right-to-left lists swap the arrows.
 */
export function tabKeyTarget(
  index: number,
  key: string,
  count: number,
  rtl = false,
): number | null {
  if (count <= 0) return null;
  const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
  const back = rtl ? 'ArrowRight' : 'ArrowLeft';
  if (key === forward) return (index + 1) % count;
  if (key === back) return (index - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

/**
 * The rows whose texts contain every word of the query, accents, case and Turkish letters folded
 * (the search page's folding), in their given order. An empty query keeps every row.
 */
export function filterRows<T>(rows: readonly T[], query: string, texts: (row: T) => string[]): T[] {
  const words = normalizeSearch(query).split(' ').filter(Boolean);
  if (words.length === 0) return [...rows];
  return rows.filter((row) => {
    const haystack = normalizeSearch(texts(row).join(' '));
    return words.every((word) => haystack.includes(word));
  });
}

/**
 * The share of verified sessions enforcement waits for. Mirrors READY_SHARE in
 * firebase/functions/src/appcheck.ts (the function decides; the panel only draws the mark).
 */
export const APP_CHECK_READY_SHARE = 0.95;

/** The verified share of the last day's sessions, 0 without sessions. */
export function verifiedShare(verified: number, sessions: number): number {
  if (sessions <= 0) return 0;
  return Math.min(1, Math.max(0, verified / sessions));
}

/** Reasons finishSession records on a flag (firebase/functions/src/sessions.ts judgeRun). */
export const FLAG_REASONS = ['too-fast', 'max-score', 'duration-mismatch', 'outlier'] as const;
export type FlagReason = (typeof FLAG_REASONS)[number];

export const isFlagReason = (reason: string): reason is FlagReason =>
  (FLAG_REASONS as readonly string[]).includes(reason);

/** The flags left after a review: a ban removes every flag of the player, the others one. */
export function afterReview<F extends { sessionId: string; uid: string }>(
  flags: readonly F[],
  flag: F,
  action: 'approve' | 'reject' | 'ban',
): F[] {
  return flags.filter((f) =>
    action === 'ban' ? f.uid !== flag.uid : f.sessionId !== flag.sessionId,
  );
}
