import { GAME_CATEGORIES, SUPPORTED_LOCALES, gameCategories, type Locale } from '@ayvago/shared';
import { getTranslations } from 'next-intl/server';
import { gameDescription, gameTitle, type CatalogGame } from './index';
import type { GroupNames, SearchSource } from './search';

// What the game search runs on (slice 5.50), prepared on the server from the catalog and the
// message catalogs; the browser folds and ranks it (`lib/catalog/search.ts`). No Firestore reads.

/**
 * One source per game: its titles (the page's language first), tags, categories and, where
 * `descriptions` is set (the search page), the description in the page's language. The top bar
 * leaves the descriptions out, as it is on every page.
 */
export function searchSources(
  games: readonly CatalogGame[],
  locale: Locale,
  { descriptions = false }: { descriptions?: boolean } = {},
): SearchSource[] {
  const others = SUPPORTED_LOCALES.filter((other) => other !== locale);
  return games.map((game) => {
    const titles = [
      ...new Set([gameTitle(game, locale), ...others.map((other) => gameTitle(game, other))]),
    ];
    return {
      slug: game.slug,
      titles,
      tags: game.manifest.tags,
      categories: gameCategories(game.manifest),
      multiplayer: game.multiplayer,
      ...(descriptions ? { description: gameDescription(game, locale) } : {}),
    };
  });
}

/** The names of every category and of multiplayer in every language ("Puzzle", "Bulmaca"). */
export async function searchGroupNames(): Promise<GroupNames> {
  const catalogs = await Promise.all(
    SUPPORTED_LOCALES.map(async (locale) => ({
      categories: await getTranslations({ locale, namespace: 'categories' }),
      nav: await getTranslations({ locale, namespace: 'nav' }),
    })),
  );
  const names: GroupNames = {};
  for (const category of GAME_CATEGORIES) {
    names[category] = [...new Set(catalogs.map(({ categories }) => categories(category)))];
  }
  names.multiplayer = [...new Set(catalogs.map(({ nav }) => nav('multiplayer')))];
  return names;
}
