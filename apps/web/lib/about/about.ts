import { CHARACTER_IDS, GAME_CATEGORIES, gameCategories, type GameCategory } from '@ayvago/shared';
import type { Locale } from '@ayvago/shared';
import { gameCardArt, type CatalogGame } from '../catalog';

// The About page's data (slice 5.58): everything comes from the catalog the build already has, so
// the page needs no network call for its numbers and never shows a number it cannot back up.

type AboutGame = Pick<
  CatalogGame,
  'slug' | 'status' | 'featured' | 'multiplayer' | 'tables' | 'addedAt' | 'cardUrl' | 'card2xUrl'
> & { manifest: Pick<CatalogGame['manifest'], 'category' | 'categories'> };

export type AboutStats = {
  /** Games players can play now. */
  games: number;
  /** Categories with at least one game (the same rule as the navigation). */
  categories: number;
  /** Live games for two or more players (rooms and tables). */
  together: number;
  /** Player characters to choose from. */
  characters: number;
};

export function aboutStats(games: readonly AboutGame[]): AboutStats {
  const live = games.filter((game) => game.status === 'live');
  return {
    games: live.length,
    categories: aboutCategories(games).length,
    together: live.filter((game) => game.multiplayer).length,
    characters: CHARACTER_IDS.length,
  };
}

/** Categories that have games, in the catalog's order; the navigation and home chips agree. */
export function aboutCategories(games: readonly AboutGame[]): GameCategory[] {
  return GAME_CATEGORIES.filter((category) =>
    games.some((game) => gameCategories(game.manifest).includes(category)),
  );
}

/**
 * The Turkish classics the About page names, one slot each; a slot lists the slugs that may hold
 * the game (the studio's Backgammon replaced the older Tavla entry).
 */
export const TURKISH_FAVOURITES: readonly (readonly string[])[] = [
  ['okey'],
  ['backgammon', 'tavla'],
  ['mangala'],
  ['turkish-draughts'],
];

/** The first live game of each slot; a slot with no live game is skipped. */
export function pickFavourites<T extends AboutGame>(
  games: readonly T[],
  slots: readonly (readonly string[])[] = TURKISH_FAVOURITES,
): T[] {
  const picks: T[] = [];
  for (const slot of slots) {
    const game = slot
      .map((slug) => games.find((candidate) => candidate.slug === slug))
      .find((candidate) => candidate?.status === 'live');
    if (game) picks.push(game);
  }
  return picks;
}

export type HeroArt = { slug: string; card: string; card2x: string | null };

/**
 * Card art for the hero collage: featured games first, then the newest, live and with card art
 * only, leaving out the games the page already shows (the favourites shelf).
 */
export function pickHeroArt(
  games: readonly AboutGame[],
  locale: Locale,
  { exclude = [], limit = 4 }: { exclude?: readonly string[]; limit?: number } = {},
): HeroArt[] {
  const candidates = games.filter(
    (game) => game.status === 'live' && game.cardUrl && !exclude.includes(game.slug),
  );
  const newest = [...candidates].sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  const ordered = [...candidates.filter((game) => game.featured), ...newest];
  const seen = new Set<string>();
  const art: HeroArt[] = [];
  for (const game of ordered) {
    if (art.length >= limit) break;
    if (seen.has(game.slug)) continue;
    seen.add(game.slug);
    const { card, card2x } = gameCardArt(game, locale);
    if (card) art.push({ slug: game.slug, card, card2x });
  }
  return art;
}
