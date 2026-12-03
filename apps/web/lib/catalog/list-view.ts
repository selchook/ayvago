// Sort and filter of the list pages (category, new; slice 5.47), run in the browser over the
// tiles the server already rendered. The first sort a page offers is its own server order, so the
// HTML search engines read never changes; the others reorder the same tiles.

export const LIST_SORTS = ['popular', 'new', 'az'] as const;
export type ListSort = (typeof LIST_SORTS)[number];

/** What sorting and filtering read from a tile. */
export type ListItem = { title: string; addedAt: string; multiplayer: boolean };

export type ListState = { sort: ListSort; multiplayerOnly: boolean };

/** A sort the page offers, or the page's default (its first option) for anything else. */
export function parseSort(
  value: string | null | undefined,
  options: readonly ListSort[],
): ListSort {
  const fallback = options[0] ?? 'popular';
  return options.find((option) => option === value) ?? fallback;
}

/** The state a page's address asks for (`?sort=new&mp=1`); unknown values fall back. */
export function parseListQuery(
  search: string,
  options: readonly ListSort[],
  filterable: boolean,
): ListState {
  const params = new URLSearchParams(search);
  return {
    sort: parseSort(params.get('sort'), options),
    multiplayerOnly: filterable && params.get('mp') === '1',
  };
}

/**
 * The address search string for a state: the default sort and an off filter are left out, so the
 * plain page keeps its plain URL. Other parameters stay as they were.
 */
export function listQuery(search: string, state: ListState, options: readonly ListSort[]): string {
  const params = new URLSearchParams(search);
  if (state.sort === (options[0] ?? 'popular')) params.delete('sort');
  else params.set('sort', state.sort);
  if (state.multiplayerOnly) params.set('mp', '1');
  else params.delete('mp');
  const query = params.toString();
  return query ? `?${query}` : '';
}

/**
 * Tiles in the chosen order. The page's default sort keeps the server order as it is; "new" puts
 * the latest `addedAt` first and "az" compares titles in the page's language. Ties keep the
 * server order, so the result never shuffles between renders.
 */
export function sortTiles<T extends ListItem>(
  tiles: readonly T[],
  sort: ListSort,
  options: readonly ListSort[],
  locale: string,
): T[] {
  if (sort === (options[0] ?? 'popular')) return [...tiles];
  const indexed = tiles.map((tile, index) => ({ tile, index }));
  if (sort === 'new') {
    indexed.sort((a, b) => b.tile.addedAt.localeCompare(a.tile.addedAt) || a.index - b.index);
  } else if (sort === 'az') {
    const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
    indexed.sort((a, b) => collator.compare(a.tile.title, b.tile.title) || a.index - b.index);
  }
  return indexed.map(({ tile }) => tile);
}

export function filterTiles<T extends ListItem>(
  tiles: readonly T[],
  multiplayerOnly: boolean,
): T[] {
  return multiplayerOnly ? tiles.filter((tile) => tile.multiplayer) : [...tiles];
}

/** The "Multiplayer only" filter only makes sense when the list has both kinds of games. */
export function canFilterMultiplayer(tiles: readonly ListItem[]): boolean {
  return tiles.some((tile) => tile.multiplayer) && tiles.some((tile) => !tile.multiplayer);
}

/** The tiles in the chosen order and filter. */
export function viewTiles<T extends ListItem>(
  tiles: readonly T[],
  state: ListState,
  options: readonly ListSort[],
  locale: string,
): T[] {
  return filterTiles(sortTiles(tiles, state.sort, options, locale), state.multiplayerOnly);
}
