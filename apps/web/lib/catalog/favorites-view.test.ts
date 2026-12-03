import type { GameCategory } from '@ayvago/shared';
import { describe, expect, it } from 'vitest';
import {
  activeCategory,
  canFilterCategories,
  favoriteCategories,
  favoriteSorts,
  favoritesQuery,
  parseFavoritesQuery,
  viewFavorites,
  type FavoriteItem,
} from './favorites-view';

// The favorites page's sort and category filter (slice 5.49).

const item = (slug: string, title: string, ...categories: GameCategory[]): FavoriteItem => ({
  slug,
  title,
  categories,
});

// The library's order: the latest favorite first.
const FAVORITES = [
  item('reversi', 'Reversi', 'strategy', 'puzzle'),
  item('block-drop', 'Block Drop', 'puzzle', 'retro'),
  item('okey', 'Okey', 'card', 'strategy'),
  item('asteroid-storm', 'Asteroid Storm', 'arcade'),
];
const slugs = (items: FavoriteItem[]) => items.map((entry) => entry.slug);

describe('favoriteSorts', () => {
  it('offers "Most played" only once plays are counted for a favorite', () => {
    expect(favoriteSorts(FAVORITES, {})).toEqual(['added', 'az']);
    expect(favoriteSorts(FAVORITES, { pinball: 40 })).toEqual(['added', 'az']);
    expect(favoriteSorts(FAVORITES, { okey: 0 })).toEqual(['added', 'az']);
    expect(favoriteSorts(FAVORITES, { okey: 12 })).toEqual(['added', 'az', 'played']);
  });
});

describe('favoriteCategories', () => {
  it("lists every category of the favorites once, in the catalog's order, with counts", () => {
    expect(favoriteCategories(FAVORITES)).toEqual([
      { category: 'arcade', count: 1 },
      { category: 'puzzle', count: 2 },
      { category: 'retro', count: 1 },
      { category: 'strategy', count: 2 },
      { category: 'card', count: 1 },
    ]);
  });

  it('offers the filter only for favorites in two categories or more', () => {
    expect(canFilterCategories(FAVORITES)).toBe(true);
    expect(canFilterCategories([item('a', 'A', 'puzzle'), item('b', 'B', 'puzzle')])).toBe(false);
    expect(canFilterCategories([])).toBe(false);
  });
});

describe('the address', () => {
  const sorts = ['added', 'az', 'played'] as const;

  it('reads the sort and category, falling back for unknown values', () => {
    expect(parseFavoritesQuery('', sorts)).toEqual({ sort: 'added', category: null });
    expect(parseFavoritesQuery('?sort=az&cat=puzzle', sorts)).toEqual({
      sort: 'az',
      category: 'puzzle',
    });
    expect(parseFavoritesQuery('?sort=popular&cat=chess', sorts)).toEqual({
      sort: 'added',
      category: null,
    });
    expect(parseFavoritesQuery('?sort=played', ['added', 'az'])).toEqual({
      sort: 'added',
      category: null,
    });
  });

  it('leaves the defaults out and keeps other parameters', () => {
    expect(favoritesQuery('', { sort: 'added', category: null })).toBe('');
    expect(favoritesQuery('?sort=az&cat=card', { sort: 'added', category: null })).toBe('');
    expect(favoritesQuery('?ref=menu', { sort: 'played', category: 'word' })).toBe(
      '?ref=menu&sort=played&cat=word',
    );
  });

  it('round-trips', () => {
    const state = { sort: 'az', category: 'strategy' } as const;
    expect(parseFavoritesQuery(favoritesQuery('', state), sorts)).toEqual(state);
  });
});

describe('activeCategory', () => {
  it('keeps a category while a favorite is in it', () => {
    expect(activeCategory(FAVORITES, 'card')).toBe('card');
  });

  it('falls back to all when no favorite is left in it or the filter is not offered', () => {
    expect(activeCategory(FAVORITES, 'word')).toBeNull();
    expect(activeCategory([item('a', 'A', 'puzzle')], 'puzzle')).toBeNull();
    expect(activeCategory(FAVORITES, null)).toBeNull();
  });
});

describe('viewFavorites', () => {
  it('keeps the library order for "Recently added"', () => {
    expect(slugs(viewFavorites(FAVORITES, { sort: 'added', category: null }, {}, 'en'))).toEqual([
      'reversi',
      'block-drop',
      'okey',
      'asteroid-storm',
    ]);
  });

  it('sorts titles in the page language', () => {
    expect(slugs(viewFavorites(FAVORITES, { sort: 'az', category: null }, {}, 'en'))).toEqual([
      'asteroid-storm',
      'block-drop',
      'okey',
      'reversi',
    ]);
    const turkish = [
      item('i', 'İstanbul', 'word'),
      item('c', 'Çarkıfelek', 'word'),
      item('d', 'Dama', 'word'),
    ];
    expect(slugs(viewFavorites(turkish, { sort: 'az', category: null }, {}, 'tr'))).toEqual([
      'c',
      'd',
      'i',
    ]);
  });

  it('puts the most played first and keeps the library order for ties and games without plays', () => {
    const plays = { okey: 900, 'block-drop': 120, 'asteroid-storm': 120 };
    expect(
      slugs(viewFavorites(FAVORITES, { sort: 'played', category: null }, plays, 'en')),
    ).toEqual(['okey', 'block-drop', 'asteroid-storm', 'reversi']);
  });

  it("filters by any of a game's categories, then sorts", () => {
    expect(slugs(viewFavorites(FAVORITES, { sort: 'az', category: 'strategy' }, {}, 'en'))).toEqual(
      ['okey', 'reversi'],
    );
    // A category no favorite has any more shows them all.
    expect(slugs(viewFavorites(FAVORITES, { sort: 'added', category: 'word' }, {}, 'en'))).toEqual(
      slugs(FAVORITES),
    );
  });
});
