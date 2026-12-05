import { ALL_TIME_PERIOD, type ModeBoard } from '@ayvago/shared';
import type { BoardResult } from './session';

// The player's best score on the server (docs/adr/0017-server-best-and-fresh-start.md), pure
// helpers; the Firestore reads are in server-best.ts. The all-time leaderboard entry,
// leaderboards/{gameId}/boards/all/entries/{uid}, holds it: written only by finishSession and the
// admin review, moved with a guest merge and removed with the account, so it is the one value
// every device agrees on. The browser library (lib/library.ts) is only the fallback for when the
// server cannot answer.

/** Longest wait for the server best before GHA_START goes out without it. */
export const START_BEST_TIMEOUT_MS = 1500;

/** The best score in an all-time entry document, or null when there is no usable one. */
export function entryScore(data: unknown): number | null {
  if (typeof data !== 'object' || data === null) return null;
  const { score, periodKey } = data as { score?: unknown; periodKey?: unknown };
  if (periodKey !== undefined && periodKey !== ALL_TIME_PERIOD) return null;
  return typeof score === 'number' && Number.isFinite(score) ? score : null;
}

/** Resolves to the promise's value, or undefined when it fails or takes longer than `ms`. */
export function within<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(undefined), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(undefined);
      },
    );
  });
}

export type StartBestSources<T = number | null> = {
  enabled(): boolean;
  /** The signed-in uid once the auth state is known; null when nobody is signed in. */
  uid(): Promise<string | null>;
  /** The player's stored best, null when they have none (or, for mode boards, every board's). */
  read(uid: string): Promise<T>;
};

/**
 * The `best` for GHA_START (protocol 2.4):
 * - a number: the player's best on the server, as stored (lowest for lower-is-better games);
 * - null: nobody is signed in yet (a new guest is being made) or the player has no score;
 * - undefined: Firebase is off, or the read failed or took longer than `timeoutMs`, so the game
 *   keeps its own value.
 */
export function bestForStart<T = number | null>(
  sources: StartBestSources<T>,
  timeoutMs = START_BEST_TIMEOUT_MS,
): Promise<T | null | undefined> {
  if (!sources.enabled()) return Promise.resolve(undefined);
  const lookup = (async () => {
    const uid = await sources.uid();
    return uid ? sources.read(uid) : null;
  })();
  return within(lookup, timeoutMs);
}

/** GHA_START's `best` and, for a game with mode boards (protocol 2.9), `bests`. */
export type StartBests = { best: number | null | undefined; bests?: Record<string, number | null> };

/**
 * Builds StartBests from the bests read for every board in the game's order (`boards`; one value
 * for a game without boards): unknown stays unknown, nobody signed in is null on every board.
 */
export function startBestsOf(
  values: readonly (number | null)[] | null | undefined,
  boards: readonly Pick<ModeBoard, 'id'>[] | undefined,
): StartBests {
  if (values === undefined) return { best: undefined };
  const best = values === null ? null : (values[0] ?? null);
  if (!boards || boards.length < 2) return { best };
  return {
    best,
    bests: Object.fromEntries(
      boards.map((board, i) => [board.id, values === null ? null : (values[i] ?? null)]),
    ),
  };
}

/**
 * Whether a recorded run beat the player's earlier best on the all-time board. A first score is
 * not a personal best. Servers before slice 5.13 do not send `previous`; for them a previous
 * rank is set exactly when an earlier best was beaten.
 */
export function isPersonalBest(board: BoardResult): boolean {
  if (!board.improved) return false;
  if (board.previous !== undefined) return board.previous !== null;
  return board.previousRank !== null;
}
