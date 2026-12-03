import type { BoardRow } from '@ayvago/shared';

// The "your standing" card under a board (slice 5.40): the player's rank, best score and how far
// the next rank up is. Pure, so the panel and the tests share it.

export type PlayerStanding = {
  rank: number;
  score: number;
  continued: boolean;
  /** Players above with the same score (reached earlier, so they rank higher). */
  tiedAbove: number;
};

/**
 * The player's standing on a board. Their row in the board's cached top list is exact and live,
 * so it wins; otherwise the counted standing (an entry read and two count queries) is used.
 * `undefined` while the count is still loading, `null` when the player has no score there.
 */
export function resolveStanding(
  top: readonly BoardRow[],
  uid: string,
  counted: PlayerStanding | null | undefined,
): PlayerStanding | null | undefined {
  const index = top.findIndex((row) => row.uid === uid);
  if (index === -1) return counted;
  const row = top[index]!;
  const tiedAbove = top.slice(0, index).filter((other) => other.score === row.score).length;
  return { rank: index + 1, score: row.score, continued: row.continued, tiedAbove };
}

export type NextRank =
  /** The player holds first place. */
  | { kind: 'first' }
  /** `gap` more (less, for a lower-is-better game) beats the player now at `rank`. */
  | { kind: 'gap'; rank: number; gap: number }
  /** The player above is beyond the cached top list: ask for the nearest better score. */
  | { kind: 'unknown'; rank: number };

/**
 * How far the next rank up is. The player at `rank − 1` comes from the top list when it reaches
 * that far; a tie above means the same score (reached earlier); otherwise `scoreAbove`, the
 * nearest better score in the period (one small query), when known.
 *
 * Scores are whole numbers (points, or milliseconds for times), and a tie ranks the earlier score
 * higher, so passing a player takes their score plus one: the gap is `|above − score| + 1`.
 */
export function nextRank(
  top: readonly BoardRow[],
  standing: Pick<PlayerStanding, 'rank' | 'score' | 'tiedAbove'>,
  order: 'asc' | 'desc',
  scoreAbove: number | null = null,
): NextRank {
  const { rank, score, tiedAbove } = standing;
  if (rank <= 1) return { kind: 'first' };
  const target = rank - 1;
  const above = top[target - 1]?.score ?? (tiedAbove > 0 ? score : scoreAbove);
  if (above === null) return { kind: 'unknown', rank: target };
  const behind = order === 'desc' ? above - score : score - above;
  // A stale top list could put a worse score above; the next rank is then one step away.
  return { kind: 'gap', rank: target, gap: Math.max(0, behind) + 1 };
}
