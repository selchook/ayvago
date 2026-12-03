import type { BestEntry, RecentEntry } from '@ayvago/shared';

/** How many personal bests the profile shows before "Show all" (slice 5.45). */
export const BESTS_SHOWN = 6;

/**
 * The profile's personal bests (slice 5.45): one per catalog game the player holds a best in,
 * the most recently played first, then the rest by title. Bests of games that left the catalog
 * are left out, since there is no page to link to.
 */
export function profileBests<G extends { slug: string; title: string }>(
  best: Record<string, BestEntry>,
  games: readonly G[],
  recent: readonly RecentEntry[],
  locale: string,
): { game: G; score: number }[] {
  const bySlug = new Map(games.map((game) => [game.slug, game]));
  const playedAt = new Map(recent.map((entry) => [entry.slug, entry.playedAt]));
  return Object.entries(best)
    .flatMap(([slug, entry]) => {
      const game = bySlug.get(slug);
      return game ? [{ game, score: entry.score }] : [];
    })
    .sort((a, b) => {
      const byRecent = (playedAt.get(b.game.slug) ?? -1) - (playedAt.get(a.game.slug) ?? -1);
      return byRecent || a.game.title.localeCompare(b.game.title, locale);
    });
}
