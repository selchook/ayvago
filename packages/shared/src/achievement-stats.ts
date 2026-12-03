import { ACHIEVEMENT_IDS, isAchievementId, type AchievementId } from './achievements';
import { toMillis, type ProgressSummary } from './progress';

// Badge rarity (docs/adr/0030-badge-rarity-and-backfill.md). Once a day the
// computeAchievementStats function counts the holders of every achievement over the progress
// summaries and writes one public document, stats/achievements; the profile and the run rewards
// show each badge's share of players and its rarity tier from it.

/** The public document the daily job writes. */
export const ACHIEVEMENT_STATS_PATH = 'stats/achievements';

export const RARITY_TIERS = ['common', 'rare', 'epic', 'legendary'] as const;

export type RarityTier = (typeof RARITY_TIERS)[number];

/**
 * A badge is in the first tier whose limit its share of players is below; anything at or above
 * 25% is common. Shares are holders ÷ players with at least one run.
 */
export const RARITY_LIMITS: readonly { tier: Exclude<RarityTier, 'common'>; below: number }[] = [
  { tier: 'legendary', below: 0.02 },
  { tier: 'epic', below: 0.08 },
  { tier: 'rare', below: 0.25 },
];

/** The tier of a share of players (0 to 1). */
export function rarityTier(share: number): RarityTier {
  const value = Number.isFinite(share) ? Math.max(0, share) : 0;
  return RARITY_LIMITS.find((limit) => value < limit.below)?.tier ?? 'common';
}

export type AchievementStats = {
  /** Players with at least one accepted run. */
  players: number;
  /** Holders per achievement; every achievement known at the last run of the job. */
  counts: Partial<Record<AchievementId, number>>;
  updatedAt: number | null;
};

const count = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

/**
 * Counts the holders of every achievement. Only players with at least one run count, both as
 * players and as holders, so a share never passes 100%.
 */
export function countAchievementHolders(
  summaries: Iterable<Pick<ProgressSummary, 'runs' | 'achievements'>>,
): { players: number; counts: Record<AchievementId, number> } {
  const counts = Object.fromEntries(ACHIEVEMENT_IDS.map((id) => [id, 0])) as Record<
    AchievementId,
    number
  >;
  let players = 0;
  for (const summary of summaries) {
    if (summary.runs < 1) continue;
    players += 1;
    for (const id of Object.keys(summary.achievements)) {
      if (isAchievementId(id)) counts[id] += 1;
    }
  }
  return { players, counts };
}

/** Reads stats/achievements; null before the first run of the job or when it counted nobody. */
export function readAchievementStats(data: unknown): AchievementStats | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  const players = count(d.players);
  if (players === 0) return null;
  const counts: Partial<Record<AchievementId, number>> = {};
  if (d.counts && typeof d.counts === 'object' && !Array.isArray(d.counts)) {
    for (const [id, value] of Object.entries(d.counts)) {
      if (isAchievementId(id)) counts[id] = Math.min(count(value), players);
    }
  }
  return { players, counts, updatedAt: toMillis(d.updatedAt) };
}

/**
 * How a share is written: `none` when nobody holds the badge, `under` below 1%, otherwise a
 * whole percentage rounded down (1 to 100).
 */
export type RarityShare = { kind: 'none' } | { kind: 'under' } | { kind: 'percent'; value: number };

export type AchievementRarity = {
  holders: number;
  /** holders ÷ players, 0 to 1. */
  share: number;
  tier: RarityTier;
  display: RarityShare;
};

/** A badge's rarity, or null while the stats do not cover it (before the job's first run). */
export function achievementRarity(
  stats: AchievementStats | null,
  id: AchievementId,
): AchievementRarity | null {
  if (!stats || stats.players < 1) return null;
  const holders = stats.counts[id];
  if (holders === undefined) return null;
  const share = Math.min(holders / stats.players, 1);
  const display: RarityShare =
    holders === 0
      ? { kind: 'none' }
      : share < 0.01
        ? { kind: 'under' }
        : // Rounded down, so the number never crosses a tier limit: 1.6% reads 1%, a legendary.
          { kind: 'percent', value: Math.min(Math.floor(share * 100 + 1e-9), 100) };
  return { holders, share, tier: rarityTier(share), display };
}
