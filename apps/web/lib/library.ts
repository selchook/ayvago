'use client';

import { useSyncExternalStore } from 'react';
import {
  EMPTY_LIBRARY,
  clampLibrary,
  isBetter,
  sanitizeLibrary,
  type LibraryState,
  type RecentEntry,
  type ScoreOrder,
} from '@ayvago/shared';

// The player's library in this browser (recently played, favorites, best scores). It is the
// instant cache the UI reads; when an account is signed in, lib/account/library-sync.ts mirrors
// it to Firestore (users/{uid}/library/state) and every change here is written back there.

const RECENT_KEY = 'ayvago:recent';
const FAVORITES_KEY = 'ayvago:favorites';
const BEST_KEY = 'ayvago:best';
// Before accounts, each best score had its own key (a bare number; every game then sorted desc).
const LEGACY_BEST_PREFIX = 'ayvago:best:';
const CHANGE_EVENT = 'ayvago:library-change';

/**
 * The fresh start of slice 5.13 (docs/adr/0017-server-best-and-fresh-start.md): a browser whose
 * stored epoch differs drops its best scores once (favorites and recently played stay), so bests
 * from before the progress reset never come back. Change it only for another reset.
 */
export const BEST_EPOCH = '2026-11-07';
const EPOCH_KEY = 'ayvago:best-epoch';

/** The parts of Storage the epoch check uses (a fake in tests). */
export type BestStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

/**
 * Clears the stored best scores when the browser's epoch is not `epoch`, then records it.
 * Returns true when it cleared them.
 */
export function resetBestsForEpoch(store: BestStore, epoch = BEST_EPOCH): boolean {
  if (store.getItem(EPOCH_KEY) === epoch) return false;
  for (let i = store.length - 1; i >= 0; i--) {
    const key = store.key(i);
    if (key?.startsWith(LEGACY_BEST_PREFIX)) store.removeItem(key);
  }
  store.setItem(BEST_KEY, '{}');
  store.setItem(EPOCH_KEY, epoch);
  return true;
}

export type { RecentEntry };

type Change = (state: LibraryState) => LibraryState;
type Writer = (state: LibraryState) => void;

let writer: Writer | null = null;
// Changes made while no account is attached, replayed onto the account's library when it loads.
let unsynced: Change[] = [];

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function migrateLegacyBest(store: Storage, best: LibraryState['best']) {
  let migrated = false;
  for (let i = store.length - 1; i >= 0; i--) {
    const key = store.key(i);
    if (!key?.startsWith(LEGACY_BEST_PREFIX)) continue;
    const score = Number(store.getItem(key));
    const slug = key.slice(LEGACY_BEST_PREFIX.length);
    if (Number.isFinite(score) && !best[slug]) best[slug] = { score, order: 'desc' };
    store.removeItem(key);
    migrated = true;
  }
  if (!migrated) return;
  try {
    store.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Best-effort; the scores stay in memory for this read.
  }
}

export function readLibrary(): LibraryState {
  const store = storage();
  if (!store) return EMPTY_LIBRARY;
  try {
    resetBestsForEpoch(store);
  } catch {
    // Storage refused the write; the old bests stay until it works again.
  }
  const parse = (key: string) => {
    try {
      return JSON.parse(store.getItem(key) ?? 'null');
    } catch {
      return null;
    }
  };
  const state = sanitizeLibrary({
    favorites: parse(FAVORITES_KEY),
    recent: parse(RECENT_KEY),
    best: parse(BEST_KEY),
  });
  migrateLegacyBest(store, state.best);
  return state;
}

function save(state: LibraryState) {
  const store = storage();
  try {
    store?.setItem(FAVORITES_KEY, JSON.stringify(state.favorites));
    store?.setItem(RECENT_KEY, JSON.stringify(state.recent));
    store?.setItem(BEST_KEY, JSON.stringify(state.best));
  } catch {
    // Storage can be unavailable (private mode, quota); the account copy still gets the change.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function apply(change: Change) {
  const next = clampLibrary(change(readLibrary()));
  save(next);
  if (writer) writer(next);
  else unsynced.push(change);
}

/** Replaces the browser copy (used by the account sync; does not write back). */
export function replaceLibrary(state: LibraryState) {
  save(clampLibrary(state));
}

/**
 * Connects the library to an account: `writer` receives the full state after every change.
 * Returns the changes made since the page loaded without an account, so the sync can replay
 * them onto the account's library.
 */
export function attachLibraryWriter(next: Writer | null): Change[] {
  writer = next;
  const pending = unsynced;
  unsynced = [];
  return pending;
}

export function recordPlay(slug: string): void {
  apply((state) => ({
    ...state,
    recent: [{ slug, playedAt: Date.now() }, ...state.recent.filter((e) => e.slug !== slug)],
  }));
}

export function toggleFavorite(slug: string): boolean {
  const isFavorite = readLibrary().favorites.includes(slug);
  apply((state) => ({
    ...state,
    favorites: isFavorite
      ? state.favorites.filter((s) => s !== slug)
      : [slug, ...state.favorites.filter((s) => s !== slug)],
  }));
  return !isFavorite;
}

/**
 * `slug` put back at `index` of the favorites (clamped to the list), or the list as it is when
 * it already holds the slug. The favorites page's "Undo" uses it, so a game returns to its place
 * in the "Recently added" order.
 */
export function insertFavorite(
  favorites: readonly string[],
  slug: string,
  index: number,
): string[] {
  if (favorites.includes(slug)) return [...favorites];
  const at = Math.min(Math.max(0, Math.trunc(index) || 0), favorites.length);
  return [...favorites.slice(0, at), slug, ...favorites.slice(at)];
}

/**
 * Takes a game off the favorites (slice 5.49). Returns where it was, for `restoreFavorite`, or -1
 * when it was not a favorite.
 */
export function removeFavorite(slug: string): number {
  const index = readLibrary().favorites.indexOf(slug);
  if (index < 0) return -1;
  apply((state) => ({ ...state, favorites: state.favorites.filter((s) => s !== slug) }));
  return index;
}

/** Undoes `removeFavorite`: the game goes back to the place it had. */
export function restoreFavorite(slug: string, index: number): void {
  apply((state) => ({ ...state, favorites: insertFavorite(state.favorites, slug, index) }));
}

// Stores the score if it beats the previous best (higher or lower is better per game).
export function recordBestScore(slug: string, score: number, order: ScoreOrder): boolean {
  const previous = readLibrary().best[slug];
  // A first run that scored nothing is not worth celebrating as a personal best.
  if (!previous && order === 'desc' && score <= 0) return false;
  if (!isBetter(score, previous, order)) return false;
  apply((state) =>
    isBetter(score, state.best[slug], order)
      ? { ...state, best: { ...state.best, [slug]: { score, order } } }
      : state,
  );
  return true;
}

let migrationChecked = false;

function subscribe(onChange: () => void): () => void {
  if (!migrationChecked) {
    migrationChecked = true;
    readLibrary();
  }
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

// Snapshots must be referentially stable, so hooks read the raw string and parse it in render.
function rawSnapshot(key: string): () => string {
  return () => {
    try {
      return window.localStorage.getItem(key) ?? '';
    } catch {
      return '';
    }
  };
}

function parse<T>(raw: string, fallback: T): T {
  try {
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const noSubscription = () => () => {};

/**
 * False on the server and while the page hydrates, true once the browser's library can be read.
 * The library hooks return empty lists until then, so a page tells "nothing saved" from "not read
 * yet" with it.
 */
export function useLibraryReady(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

export function useRecent(): RecentEntry[] {
  const raw = useSyncExternalStore(subscribe, rawSnapshot(RECENT_KEY), () => '');
  return parse<RecentEntry[]>(raw, []);
}

export function useFavorites(): string[] {
  const raw = useSyncExternalStore(subscribe, rawSnapshot(FAVORITES_KEY), () => '');
  return parse<string[]>(raw, []);
}

export function useBestScore(slug: string): number | null {
  const raw = useSyncExternalStore(subscribe, rawSnapshot(BEST_KEY), () => '');
  return parse<LibraryState['best']>(raw, {})[slug]?.score ?? null;
}

export function useBestScores(): LibraryState['best'] {
  const raw = useSyncExternalStore(subscribe, rawSnapshot(BEST_KEY), () => '');
  return parse<LibraryState['best']>(raw, {});
}
