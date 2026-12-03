import { GAME_CATEGORIES, type GameCategory } from '@ayvago/shared';
import { sortTiles, type ListItem } from './list-view';

// The search page's state (slice 5.50): the query, a category chosen among the results and the
// order, all kept in the address (`?q=snake&cat=arcade&sort=new`) so results can be shared.
// Relevance (the search's own order) is the default and is left out of the address.

export const SEARCH_SORTS = ['relevance', 'popular', 'new', 'az'] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export type SearchState = { query: string; category: GameCategory | null; sort: SearchSort };

type Param = string | string[] | undefined | null;
const first = (value: Param) => (Array.isArray(value) ? value[0] : value) ?? '';

const isCategory = (value: string): value is GameCategory =>
  (GAME_CATEGORIES as readonly string[]).includes(value);

/** The state a request's search params ask for; unknown values fall back to the defaults. */
export function parseSearchParams(params: { q?: Param; cat?: Param; sort?: Param }): SearchState {
  const category = first(params.cat);
  const sort = first(params.sort);
  return {
    query: first(params.q).slice(0, 100),
    category: isCategory(category) ? category : null,
    sort: SEARCH_SORTS.find((option) => option === sort) ?? 'relevance',
  };
}

/**
 * The address search string for a state. An empty query, no category and relevance are left
 * out; other parameters stay as they were.
 */
export function searchQuery(search: string, state: SearchState): string {
  const params = new URLSearchParams(search);
  const query = state.query.trim();
  if (query) params.set('q', query);
  else params.delete('q');
  if (state.category && query) params.set('cat', state.category);
  else params.delete('cat');
  if (state.sort !== 'relevance' && query) params.set('sort', state.sort);
  else params.delete('sort');
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** What the filter and the orders read from a result. */
export type SearchItem = ListItem & { slug: string; categories: readonly GameCategory[] };

/** The categories of the results, in the catalog's order, with how many results each has. */
export function resultCategories(
  items: readonly SearchItem[],
): { category: GameCategory; count: number }[] {
  return GAME_CATEGORIES.map((category) => ({
    category,
    count: items.filter((item) => item.categories.includes(category)).length,
  })).filter(({ count }) => count > 0);
}

/** The filter only helps when a category would narrow the results (two or more categories). */
export function canFilterResults(items: readonly SearchItem[]): boolean {
  const groups = resultCategories(items);
  return groups.length > 1 && groups.some(({ count }) => count < items.length);
}

/** The chosen category while the results have it; otherwise none (all results). */
export function activeResultCategory(
  items: readonly SearchItem[],
  category: GameCategory | null,
): GameCategory | null {
  return category && items.some((item) => item.categories.includes(category)) ? category : null;
}

/**
 * The results to show. `items` come in relevance order and `popularity` lists slugs most popular
 * first; "new" and "az" are the list pages' orders. Ties keep the relevance order.
 */
export function viewResults<T extends SearchItem>(
  items: readonly T[],
  state: Pick<SearchState, 'category' | 'sort'>,
  popularity: readonly string[],
  locale: string,
): T[] {
  const category = activeResultCategory(items, state.category);
  const filtered = category ? items.filter((item) => item.categories.includes(category)) : items;
  if (state.sort === 'relevance') return [...filtered];
  if (state.sort === 'popular') {
    const rank = new Map(popularity.map((slug, index) => [slug, index]));
    const at = (item: T) => rank.get(item.slug) ?? Number.MAX_SAFE_INTEGER;
    return filtered
      .map((item, index) => ({ item, index }))
      .sort((a, b) => at(a.item) - at(b.item) || a.index - b.index)
      .map(({ item }) => item);
  }
  // The list pages' New and A–Z; "relevance" stands for their own (unchanged) order.
  return sortTiles(filtered, state.sort, ['popular', 'new', 'az'], locale);
}
