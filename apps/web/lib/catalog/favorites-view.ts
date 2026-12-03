import { GAME_CATEGORIES, type GameCategory } from '@ayvago/shared';

// Sort and category filter of the favorites page (slice 5.49), run in the browser over the
// player's favorites. The list itself only exists in this browser (and the account's copy of it),
// so everything here works on what the page already has: the favorites' order, their titles and
// categories, and the platform's play counts the server read with the rankings.

/** "Recently added" (the favorites' own order, newest first), A–Z, and most played. */
export const FAVORITE_SORTS = ['added', 'az', 'played'] as const;
export type FavoriteSort = (typeof FAVORITE_SORTS)[number];

export type FavoritesState = { sort: FavoriteSort; category: GameCategory | null };

/** What sorting and filtering read from a tile. */
export type FavoriteItem = {
  slug: string;
  title: string;
  categories: readonly GameCategory[];
};

/** Plays of all time per slug (rankings/catalog `playsTotal`); games without plays are left out. */
export type PlayCounts = Readonly<Record<string, number>>;

const plays = (counts: PlayCounts, slug: string) => {
  const value = counts[slug];
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
};

/**
 * The orders the page offers for these favorites. "Most played" only when the ranking job has
 * counted plays of at least one of them; otherwise it would just repeat "Recently added".
 */
export function favoriteSorts(items: readonly FavoriteItem[], counts: PlayCounts): FavoriteSort[] {
  return items.some((item) => plays(counts, item.slug) > 0) ? [...FAVORITE_SORTS] : ['added', 'az'];
}

/** The categories of the player's favorites (primary and others), in the catalog's order. */
export function favoriteCategories(
  items: readonly FavoriteItem[],
): { category: GameCategory; count: number }[] {
  return GAME_CATEGORIES.map((category) => ({
    category,
    count: items.filter((item) => item.categories.includes(category)).length,
  })).filter(({ count }) => count > 0);
}

/** The filter only helps when the favorites span at least two categories. */
export function canFilterCategories(items: readonly FavoriteItem[]): boolean {
  return favoriteCategories(items).length > 1;
}

const isCategory = (value: string | null): value is GameCategory =>
  (GAME_CATEGORIES as readonly string[]).includes(value ?? '');

/** The state the address asks for (`?sort=az&cat=puzzle`); unknown values fall back. */
export function parseFavoritesQuery(
  search: string,
  sorts: readonly FavoriteSort[],
): FavoritesState {
  const params = new URLSearchParams(search);
  const sort = sorts.find((option) => option === params.get('sort')) ?? 'added';
  const category = params.get('cat');
  return { sort, category: isCategory(category) ? category : null };
}

/**
 * The address search string for a state: "Recently added" and "All" are left out, so the plain
 * page keeps its plain URL. Other parameters stay as they were.
 */
export function favoritesQuery(search: string, state: FavoritesState): string {
  const params = new URLSearchParams(search);
  if (state.sort === 'added') params.delete('sort');
  else params.set('sort', state.sort);
  if (state.category) params.set('cat', state.category);
  else params.delete('cat');
  const query = params.toString();
  return query ? `?${query}` : '';
}

/**
 * The category actually applied: the chosen one while a favorite is still in it and the filter is
 * offered at all; otherwise "All" (the player removed the last game of that category, or the
 * address named a category the favorites do not have).
 */
export function activeCategory(
  items: readonly FavoriteItem[],
  category: GameCategory | null,
): GameCategory | null {
  if (!category || !canFilterCategories(items)) return null;
  return items.some((item) => item.categories.includes(category)) ? category : null;
}

/**
 * The favorites in the chosen order and category. "added" keeps the library's order (the latest
 * favorite first), "az" compares titles in the page's language, "played" puts the most played
 * first. Ties keep the library's order, so the result never shuffles between renders.
 */
export function viewFavorites<T extends FavoriteItem>(
  items: readonly T[],
  state: FavoritesState,
  counts: PlayCounts,
  locale: string,
): T[] {
  const category = activeCategory(items, state.category);
  const indexed = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !category || item.categories.includes(category));
  if (state.sort === 'az') {
    const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
    indexed.sort((a, b) => collator.compare(a.item.title, b.item.title) || a.index - b.index);
  } else if (state.sort === 'played') {
    indexed.sort(
      (a, b) => plays(counts, b.item.slug) - plays(counts, a.item.slug) || a.index - b.index,
    );
  }
  return indexed.map(({ item }) => item);
}
