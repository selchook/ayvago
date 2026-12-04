import { CHARACTER_IDS, GAME_CATEGORIES, type GameCategory } from '@ayvago/shared';
import { describe, expect, it } from 'vitest';
import { getAllGames, getGamesByCategory, getLiveGameCount, type CatalogGame } from '../catalog';
import { aboutCategories, aboutStats, pickFavourites, pickHeroArt } from './about';

// The About page's data (slice 5.58).

type Options = {
  status?: CatalogGame['status'];
  category?: GameCategory;
  categories?: GameCategory[];
  multiplayer?: boolean;
  featured?: boolean;
  addedAt?: string;
  card?: boolean;
};

function game(slug: string, options: Options = {}): CatalogGame {
  const card = options.card ?? true;
  return {
    slug,
    status: options.status ?? 'live',
    featured: options.featured ?? false,
    multiplayer: options.multiplayer ?? false,
    tables: false,
    addedAt: options.addedAt ?? '2026-10-01',
    cardUrl: card
      ? { en: `https://x.test/${slug}.webp`, tr: `https://x.test/${slug}-tr.webp` }
      : null,
    card2xUrl: card ? { en: `https://x.test/${slug}@2x.webp` } : null,
    manifest: {
      category: options.category ?? 'puzzle',
      ...(options.categories ? { categories: options.categories } : {}),
    },
  } as unknown as CatalogGame;
}

describe('aboutStats', () => {
  it('counts live games, categories with games, live multiplayer games and characters', () => {
    const games = [
      game('a', { category: 'arcade', multiplayer: true }),
      game('b', { category: 'puzzle', categories: ['puzzle', 'word'] }),
      game('c', { category: 'card', multiplayer: true, status: 'coming_soon' }),
    ];
    expect(aboutStats(games)).toEqual({
      games: 2,
      categories: 4,
      together: 1,
      characters: CHARACTER_IDS.length,
    });
  });

  it('agrees with the catalog the page renders', () => {
    const games = getAllGames();
    const stats = aboutStats(games);
    expect(stats.games).toBe(getLiveGameCount());
    expect(stats.categories).toBe(
      GAME_CATEGORIES.filter((category) => getGamesByCategory(category).length > 0).length,
    );
    expect(stats.together).toBe(games.filter((g) => g.status === 'live' && g.multiplayer).length);
    expect(stats.characters).toBe(5);
  });
});

describe('aboutCategories', () => {
  it('lists only the categories that have games, in the catalog order', () => {
    const games = [
      game('a', { category: 'word' }),
      game('b', { category: 'arcade', categories: ['arcade', 'retro'] }),
    ];
    expect(aboutCategories(games)).toEqual(['arcade', 'retro', 'word']);
    expect(aboutCategories([])).toEqual([]);
  });
});

describe('pickFavourites', () => {
  it('keeps the slot order and skips missing and coming-soon games', () => {
    const games = [
      game('mangala'),
      game('tavla', { status: 'coming_soon' }),
      game('okey'),
      game('sudoku'),
    ];
    expect(pickFavourites(games).map((g) => g.slug)).toEqual(['okey', 'mangala']);
  });

  it('falls back to the next slug of a slot', () => {
    const games = [game('tavla'), game('turkish-draughts')];
    expect(pickFavourites(games).map((g) => g.slug)).toEqual(['tavla', 'turkish-draughts']);
    const both = [game('backgammon'), game('tavla')];
    expect(pickFavourites(both).map((g) => g.slug)).toEqual(['backgammon']);
  });

  it('finds the classics in the real catalog without duplicates', () => {
    const slugs = pickFavourites(getAllGames()).map((g) => g.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(getAllGames().find((g) => g.slug === slug)?.status).toBe('live');
    }
  });
});

describe('pickHeroArt', () => {
  it('takes featured games first, then the newest, live and with card art only', () => {
    const games = [
      game('old', { addedAt: '2026-01-01' }),
      game('new', { addedAt: '2026-11-01' }),
      game('star', { featured: true, addedAt: '2026-02-01' }),
      game('soon', { status: 'coming_soon', featured: true }),
      game('bare', { card: false, featured: true }),
      game('okey', { featured: true }),
    ];
    const art = pickHeroArt(games, 'en', { exclude: ['okey'], limit: 3 });
    expect(art.map((a) => a.slug)).toEqual(['star', 'new', 'old']);
    expect(art[0]).toEqual({
      slug: 'star',
      card: 'https://x.test/star.webp',
      card2x: 'https://x.test/star@2x.webp',
    });
  });

  it('uses the card in the page language, with English as the fallback', () => {
    const [art] = pickHeroArt([game('a')], 'tr');
    expect(art?.card).toBe('https://x.test/a-tr.webp');
  });

  it('returns nothing without card art', () => {
    expect(pickHeroArt([game('a', { card: false })], 'en')).toEqual([]);
  });
});
