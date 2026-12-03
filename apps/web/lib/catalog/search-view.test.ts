import type { GameCategory } from '@ayvago/shared';
import { describe, expect, it } from 'vitest';
import {
  activeResultCategory,
  canFilterResults,
  parseSearchParams,
  resultCategories,
  searchQuery,
  viewResults,
  type SearchItem,
  type SearchState,
} from './search-view';

const item = (
  slug: string,
  title: string,
  addedAt: string,
  categories: GameCategory[],
): SearchItem => ({ slug, title, addedAt, categories, multiplayer: false });

// In relevance order.
const RESULTS = [
  item('snake', 'Snake', '2026-01-10', ['arcade']),
  item('snake-pit', 'Snake Pit', '2026-03-01', ['arcade', 'puzzle']),
  item('ice-snake', 'İce Snake', '2026-02-01', ['puzzle']),
  item('caterpillar', 'Çaterpillar', '2026-03-01', ['casual']),
];
const POPULARITY = ['caterpillar', 'snake-pit', 'other', 'snake', 'ice-snake'];
const slugs = (items: SearchItem[]) => items.map((i) => i.slug);
const state = (patch: Partial<SearchState> = {}): SearchState => ({
  query: 'snake',
  category: null,
  sort: 'relevance',
  ...patch,
});

describe('parseSearchParams', () => {
  it('reads the query, a category and an order', () => {
    expect(parseSearchParams({ q: 'yılan', cat: 'puzzle', sort: 'new' })).toEqual({
      query: 'yılan',
      category: 'puzzle',
      sort: 'new',
    });
  });

  it('falls back for missing, repeated and unknown values', () => {
    expect(parseSearchParams({})).toEqual({ query: '', category: null, sort: 'relevance' });
    expect(parseSearchParams({ q: ['a', 'b'], cat: 'nope', sort: 'best' })).toEqual({
      query: 'a',
      category: null,
      sort: 'relevance',
    });
    expect(parseSearchParams({ q: 'x'.repeat(300) }).query).toHaveLength(100);
  });
});

describe('searchQuery', () => {
  it('leaves the defaults out of the address', () => {
    expect(searchQuery('', state())).toBe('?q=snake');
    expect(searchQuery('?q=old&sort=new', state({ query: '' }))).toBe('');
    expect(searchQuery('', state({ query: '  ', category: 'puzzle', sort: 'az' }))).toBe('');
  });

  it('writes a category and an order, keeping other parameters', () => {
    expect(searchQuery('?ref=home', state({ category: 'arcade', sort: 'new' }))).toBe(
      '?ref=home&q=snake&cat=arcade&sort=new',
    );
    expect(searchQuery('', state({ query: ' yılan ' }))).toBe('?q=y%C4%B1lan');
  });

  it('round-trips through parseSearchParams', () => {
    const original = state({ query: 'retro yılan', category: 'puzzle', sort: 'az' });
    const params = new URLSearchParams(searchQuery('', original));
    expect(
      parseSearchParams({
        q: params.get('q'),
        cat: params.get('cat'),
        sort: params.get('sort'),
      }),
    ).toEqual(original);
  });
});

describe('result categories', () => {
  it('counts the results per category in the catalog order', () => {
    expect(resultCategories(RESULTS)).toEqual([
      { category: 'arcade', count: 2 },
      { category: 'casual', count: 1 },
      { category: 'puzzle', count: 2 },
    ]);
  });

  it('offers the filter only when a category would narrow the results', () => {
    expect(canFilterResults(RESULTS)).toBe(true);
    expect(canFilterResults(RESULTS.slice(0, 1))).toBe(false);
    // Both are arcade games: "Arcade" would show the same two.
    expect(canFilterResults([RESULTS[0]!, item('pong', 'Pong', '2026-01-01', ['arcade'])])).toBe(
      false,
    );
    expect(canFilterResults([])).toBe(false);
  });

  it('keeps a chosen category only while the results have it', () => {
    expect(activeResultCategory(RESULTS, 'puzzle')).toBe('puzzle');
    expect(activeResultCategory(RESULTS, 'word')).toBeNull();
    expect(activeResultCategory(RESULTS, null)).toBeNull();
  });
});

describe('viewResults', () => {
  it('keeps the relevance order by default and filters by category', () => {
    expect(slugs(viewResults(RESULTS, state(), POPULARITY, 'en'))).toEqual(slugs(RESULTS));
    expect(slugs(viewResults(RESULTS, state({ category: 'puzzle' }), POPULARITY, 'en'))).toEqual([
      'snake-pit',
      'ice-snake',
    ]);
    // A category the results lack shows them all.
    expect(viewResults(RESULTS, state({ category: 'word' }), POPULARITY, 'en')).toHaveLength(4);
  });

  it('orders by popularity, newest and title', () => {
    expect(slugs(viewResults(RESULTS, state({ sort: 'popular' }), POPULARITY, 'en'))).toEqual([
      'caterpillar',
      'snake-pit',
      'snake',
      'ice-snake',
    ]);
    // Ties (the same day) keep the relevance order.
    expect(slugs(viewResults(RESULTS, state({ sort: 'new' }), POPULARITY, 'en'))).toEqual([
      'snake-pit',
      'caterpillar',
      'ice-snake',
      'snake',
    ]);
    expect(slugs(viewResults(RESULTS, state({ sort: 'az' }), POPULARITY, 'tr'))).toEqual([
      'caterpillar',
      'ice-snake',
      'snake',
      'snake-pit',
    ]);
  });

  it('puts games missing from the popularity list last', () => {
    expect(slugs(viewResults(RESULTS, state({ sort: 'popular' }), [], 'en'))).toEqual(
      slugs(RESULTS),
    );
  });
});
