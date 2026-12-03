import { describe, expect, it } from 'vitest';
import {
  canFilterMultiplayer,
  filterTiles,
  listQuery,
  parseListQuery,
  parseSort,
  sortTiles,
  viewTiles,
  type ListItem,
  type ListSort,
} from './list-view';

// Sort and filter of the list pages (slice 5.47).

type Tile = ListItem & { slug: string };

const tile = (slug: string, title: string, addedAt: string, multiplayer = false): Tile => ({
  slug,
  title,
  addedAt,
  multiplayer,
});

// The server order of a category page: best rated first.
const TILES: Tile[] = [
  tile('reversi', 'Reversi', '2026-10-27', true),
  tile('sudoku', 'Sudoku', '2026-11-02'),
  tile('block-drop', 'Block Drop', '2026-10-20'),
  tile('merge-2048', 'Merge 2048', '2026-11-02'),
  tile('mangala', 'Mangala', '2026-10-30', true),
];

const CATEGORY: ListSort[] = ['popular', 'new', 'az'];
const NEW_PAGE: ListSort[] = ['new', 'az'];
const slugs = (tiles: Tile[]) => tiles.map((t) => t.slug);

describe('parseSort', () => {
  it('accepts the sorts the page offers and falls back to its first', () => {
    expect(parseSort('new', CATEGORY)).toBe('new');
    expect(parseSort('az', CATEGORY)).toBe('az');
    expect(parseSort(null, CATEGORY)).toBe('popular');
    expect(parseSort('', CATEGORY)).toBe('popular');
    expect(parseSort('rating', CATEGORY)).toBe('popular');
    // "popular" is not an order of the New page.
    expect(parseSort('popular', NEW_PAGE)).toBe('new');
    expect(parseSort(undefined, [])).toBe('popular');
  });
});

describe('parseListQuery', () => {
  it('reads the sort and the multiplayer filter from the address', () => {
    expect(parseListQuery('?sort=az&mp=1', CATEGORY, true)).toEqual({
      sort: 'az',
      multiplayerOnly: true,
    });
    expect(parseListQuery('', CATEGORY, true)).toEqual({ sort: 'popular', multiplayerOnly: false });
    expect(parseListQuery('?mp=yes', CATEGORY, true).multiplayerOnly).toBe(false);
  });

  it('ignores the filter where the page does not offer it', () => {
    expect(parseListQuery('?mp=1', CATEGORY, false).multiplayerOnly).toBe(false);
  });
});

describe('listQuery', () => {
  it('leaves the default out, so the plain page keeps its plain URL', () => {
    expect(listQuery('', { sort: 'popular', multiplayerOnly: false }, CATEGORY)).toBe('');
    expect(listQuery('?sort=az&mp=1', { sort: 'popular', multiplayerOnly: false }, CATEGORY)).toBe(
      '',
    );
    expect(listQuery('', { sort: 'new', multiplayerOnly: false }, NEW_PAGE)).toBe('');
  });

  it('writes the other sorts and the filter', () => {
    expect(listQuery('', { sort: 'new', multiplayerOnly: false }, CATEGORY)).toBe('?sort=new');
    expect(listQuery('', { sort: 'az', multiplayerOnly: true }, CATEGORY)).toBe('?sort=az&mp=1');
    expect(listQuery('', { sort: 'az', multiplayerOnly: false }, NEW_PAGE)).toBe('?sort=az');
  });

  it('keeps other parameters', () => {
    expect(listQuery('?utm_source=x', { sort: 'new', multiplayerOnly: false }, CATEGORY)).toBe(
      '?utm_source=x&sort=new',
    );
  });

  it('round-trips through parseListQuery', () => {
    for (const sort of CATEGORY) {
      for (const multiplayerOnly of [false, true]) {
        const query = listQuery('', { sort, multiplayerOnly }, CATEGORY);
        expect(parseListQuery(query, CATEGORY, true)).toEqual({ sort, multiplayerOnly });
      }
    }
  });
});

describe('sortTiles', () => {
  it("keeps the page's own order for its first sort (the server HTML)", () => {
    const sorted = sortTiles(TILES, 'popular', CATEGORY, 'en');
    expect(sorted).toEqual(TILES);
    expect(sorted).not.toBe(TILES);
  });

  it('puts the latest games first, ties in server order', () => {
    expect(slugs(sortTiles(TILES, 'new', CATEGORY, 'en'))).toEqual([
      'sudoku',
      'merge-2048',
      'mangala',
      'reversi',
      'block-drop',
    ]);
  });

  it('orders titles A–Z in the page language', () => {
    expect(slugs(sortTiles(TILES, 'az', CATEGORY, 'en'))).toEqual([
      'block-drop',
      'mangala',
      'merge-2048',
      'reversi',
      'sudoku',
    ]);
    // Turkish letters sort in Turkish: Ç after C, Ş after S, İ after I (ı) and before J.
    const turkish = [
      tile('a', 'Şans', '2026-01-01'),
      tile('b', 'Sudoku', '2026-01-01'),
      tile('c', 'Çarkıfelek', '2026-01-01'),
      tile('d', 'Cep', '2026-01-01'),
      tile('e', 'İstif', '2026-01-01'),
      tile('f', 'Işık', '2026-01-01'),
      tile('g', 'Jöle', '2026-01-01'),
    ];
    expect(sortTiles(turkish, 'az', CATEGORY, 'tr').map((t) => t.title)).toEqual([
      'Cep',
      'Çarkıfelek',
      'Işık',
      'İstif',
      'Jöle',
      'Sudoku',
      'Şans',
    ]);
  });

  it('orders numbers by value and keeps the server order on equal titles', () => {
    const tiles = [
      tile('x', 'Level 10', '2026-01-01'),
      tile('y', 'Level 9', '2026-01-01'),
      tile('z1', 'Twin', '2026-01-01'),
      tile('z2', 'twin', '2026-01-01'),
    ];
    expect(slugs(sortTiles(tiles, 'az', CATEGORY, 'en'))).toEqual(['y', 'x', 'z1', 'z2']);
  });

  it('does not change its input', () => {
    const copy = [...TILES];
    sortTiles(TILES, 'az', CATEGORY, 'en');
    expect(TILES).toEqual(copy);
  });
});

describe('filterTiles and canFilterMultiplayer', () => {
  it('keeps only multiplayer games when asked', () => {
    expect(slugs(filterTiles(TILES, true))).toEqual(['reversi', 'mangala']);
    expect(filterTiles(TILES, false)).toEqual(TILES);
  });

  it('offers the filter only for a list with both kinds of games', () => {
    expect(canFilterMultiplayer(TILES)).toBe(true);
    expect(canFilterMultiplayer(TILES.filter((t) => t.multiplayer))).toBe(false);
    expect(canFilterMultiplayer(TILES.filter((t) => !t.multiplayer))).toBe(false);
    expect(canFilterMultiplayer([])).toBe(false);
  });
});

describe('viewTiles', () => {
  it('sorts, then filters', () => {
    expect(slugs(viewTiles(TILES, { sort: 'az', multiplayerOnly: true }, CATEGORY, 'en'))).toEqual([
      'mangala',
      'reversi',
    ]);
    expect(
      slugs(viewTiles(TILES, { sort: 'popular', multiplayerOnly: true }, CATEGORY, 'en')),
    ).toEqual(['reversi', 'mangala']);
  });
});
