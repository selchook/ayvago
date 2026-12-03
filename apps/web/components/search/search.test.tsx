import { GAME_CATEGORIES } from '@ayvago/shared';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import type { GroupNames, SearchSource } from '@/lib/catalog/search';
import type { SearchState } from '@/lib/catalog/search-view';
import type { CategoryCard } from '../catalog/category-cards';
import type { TileData, TileLabels } from '../catalog/game-tile';
import { SearchView } from './search-view';
import { TopSearch, type SearchEntry } from './top-search';

// The search page and the top bar's combobox (slice 5.50).

// next-intl's navigation needs the Next runtime; a plain link renders the same markup here.
vi.mock('@/i18n/navigation', () => ({
  Link: ({
    href,
    ...props
  }: { href: string | { pathname: string; query?: Record<string, string> } } & Record<
    string,
    unknown
  >) => (
    <a
      href={
        typeof href === 'string'
          ? href
          : `${href.pathname}${href.query ? `?${new URLSearchParams(href.query)}` : ''}`
      }
      {...props}
    />
  ),
  usePathname: () => '/',
  useRouter: () => ({ push: () => undefined }),
}));

function render(node: ReactNode, locale: 'en' | 'tr' = 'en') {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : tr} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

const NAMES: GroupNames = {
  ...Object.fromEntries(
    GAME_CATEGORIES.map((category) => [
      category,
      [...new Set([en.categories[category], tr.categories[category]])],
    ]),
  ),
  multiplayer: [en.nav.multiplayer, tr.nav.multiplayer],
};

type Game = { slug: string; titles: string[]; categories: TileData['categories'] };
const GAMES: Game[] = [
  { slug: 'pinball', titles: ['Pinball', 'Tilt'], categories: ['arcade', 'retro'] },
  { slug: 'retro-snake', titles: ['Retro Snake', 'Retro Yılan'], categories: ['arcade'] },
  { slug: 'word-snake', titles: ['Word Snake', 'Kelime Yılanı'], categories: ['word', 'puzzle'] },
  { slug: 'sudoku', titles: ['Sudoku'], categories: ['puzzle'] },
];

const TILES: TileData[] = GAMES.map(({ slug, titles, categories }) => ({
  slug,
  id: slug.replace(/-/g, ''),
  title: titles[0]!,
  category: categories[0]!,
  categories,
  categoryLabels: categories.map((category) => en.categories[category]),
  comingSoon: false,
  isNew: false,
  addedAt: '2026-10-01',
  multiplayer: false,
  cover: null,
  screenshot: null,
  card: null,
  card2x: null,
  landscape: true,
  likePercent: null,
  search: '',
}));
const SOURCES: SearchSource[] = GAMES.map(({ slug, titles, categories }) => ({
  slug,
  titles,
  tags: [],
  categories,
  multiplayer: false,
}));
const LABELS: TileLabels = {
  comingSoon: 'Soon',
  new: 'New',
  multiplayer: 'MP',
  likes: '{percent}%',
};
const CARDS: CategoryCard[] = [
  { category: 'arcade', name: 'Arcade', href: '/c/arcade', count: '2 games' },
  { category: 'puzzle', name: 'Puzzle', href: '/c/puzzle', count: '2 games' },
  { category: 'word', name: 'Word', href: '/c/word', count: '1 game' },
];

function view(initial: Partial<SearchState>, locale: 'en' | 'tr' = 'en') {
  return render(
    <SearchView
      initial={{ query: '', category: null, sort: 'relevance', ...initial }}
      tiles={TILES}
      sources={SOURCES}
      names={NAMES}
      labels={LABELS}
      categories={CARDS}
      after={<section data-testid="after">popular games</section>}
    />,
    locale,
  );
}

const gameLinks = (html: string) =>
  [...html.matchAll(/href="\/games\/([a-z-]+)"/g)].map((match) => match[1]);

describe('SearchView with results', () => {
  const html = view({ query: 'snake' });

  it('titles the hero with the query and counts the results', () => {
    expect(html).toContain('<h1');
    expect(html).toContain('Results for “snake”</h1>');
    expect(html).toContain('>2 games</p>');
  });

  it('keeps the query in a large search field with a clear button and a submit button', () => {
    expect(html).toMatch(/<form role="search"[^>]* action="\/en\/search"/);
    expect(html).toMatch(/<input type="search"[^>]* name="q" value="snake"/);
    expect(html).toContain('aria-label="Clear search"');
    expect(html).toMatch(/<button type="submit"[^>]*>Search<\/button>/);
    // A results page does not take the focus (a phone's keyboard would cover the results).
    expect(html).not.toContain('autofocus');
  });

  it('lists the matches best first', () => {
    expect(gameLinks(html)).toEqual(['retro-snake', 'word-snake']);
  });

  it('offers the four orders with the best match pressed', () => {
    expect(html).toMatch(/role="group" aria-labelledby="[^"]+"/);
    const pressed = [...html.matchAll(/aria-pressed="true"[^>]*>([^<]+)/g)].map((m) => m[1]);
    expect(pressed).toContain('Best match');
    for (const label of ['Best match', 'Popular', 'New', 'A–Z']) expect(html).toContain(label);
  });

  it('filters by the categories of the results, with their counts', () => {
    expect(html).toContain('Filter by category');
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*?All<span[^>]*>2<\/span>/);
    expect(html).toMatch(/Arcade<span[^>]*>1<\/span>/);
    expect(html).toMatch(/Puzzle<span[^>]*>1<\/span>/);
    expect(html).not.toMatch(/>Retro<span/);
  });

  it('shows no popular searches or empty state, and the popular games under a short list', () => {
    expect(html).not.toContain('Popular searches');
    expect(html).not.toContain('No games for');
    expect(html.indexOf('data-testid="after"')).toBeGreaterThan(html.lastIndexOf('/games/'));
  });
});

describe('SearchView state from the address', () => {
  it('applies a chosen category and order', () => {
    const html = view({ query: 'snake', category: 'puzzle', sort: 'az' });
    expect(gameLinks(html)).toEqual(['word-snake']);
    expect(html).toMatch(/aria-pressed="true"[^>]*>A–Z/);
    expect(html).toContain('1 game shown');
  });

  it('leaves the filter out when no category would narrow the results', () => {
    // One game in two categories: either one would show the same game.
    const html = view({ query: 'kelime' });
    expect(gameLinks(html)).toEqual(['word-snake']);
    expect(html).not.toContain('Filter by category');
    expect(html).not.toContain('role="group"');
  });

  it('shows the matching categories above the games', () => {
    const html = view({ query: 'puzzle' });
    expect(html).toContain('Matching categories');
    expect(html).toContain('href="/c/puzzle"');
    expect(html.indexOf('Matching categories')).toBeLessThan(html.indexOf('/games/'));
    expect(gameLinks(html)).toEqual(['word-snake', 'sudoku']);
  });

  it('matches the Turkish title on the English page and labels the page in Turkish', () => {
    expect(gameLinks(view({ query: 'yilan' }))).toEqual(['retro-snake', 'word-snake']);
    const html = view({ query: 'yılan' }, 'tr');
    expect(html).toContain('“yılan” için sonuçlar</h1>');
    expect(html).toContain('En uygun');
    expect(html).toContain('Kategoriye göre filtrele');
    expect(html).toContain('aria-label="Aramayı temizle"');
  });
});

describe('SearchView without results', () => {
  const html = view({ query: 'snkae' });

  it('shows the empty state with the query and spelling help', () => {
    expect(html).toContain('No games for “snkae”');
    expect(html).toContain('Check the spelling');
    expect(html).not.toContain('0 games');
    expect(html).toMatch(/<a href="\/search"[^>]*>Clear search<\/a>/);
  });

  it('suggests a spelling, the categories and the popular games', () => {
    expect(html).toMatch(/Did you mean <a href="\/search\?q=Snake">Snake<\/a>\?/);
    for (const card of CARDS) expect(html).toContain(`href="${card.href}"`);
    expect(html).toContain('data-testid="after"');
    expect(html).not.toContain('role="group"');
  });

  it('leaves the suggestion out when nothing is close', () => {
    expect(view({ query: 'zzqx' })).not.toContain('Did you mean');
  });
});

describe('SearchView with an empty query', () => {
  const html = view({});

  it('invites a search and takes the focus', () => {
    expect(html).toContain('Search games</h1>');
    expect(html).toContain('Find a game by its name');
    expect(html).toContain('autofocus');
    expect(html).not.toContain('aria-label="Clear search"');
  });

  it('offers popular searches, the popular games and every category', () => {
    expect(html).toContain('Popular searches');
    for (const term of en.search.popularTerms) {
      expect(html).toContain(`href="/search?q=${encodeURIComponent(term)}"`);
    }
    expect(html).toContain('data-testid="after"');
    expect(html).toContain('Browse by category');
    expect(gameLinks(html)).toEqual([]);
  });

  it('offers the Turkish popular searches on the Turkish page', () => {
    const turkish = view({}, 'tr');
    expect(turkish).toContain('Popüler aramalar');
    expect(turkish).toContain(`href="/search?q=${encodeURIComponent('yılan')}"`);
  });
});

describe('TopSearch', () => {
  const entries: SearchEntry[] = SOURCES.map((source) => ({ ...source, meta: 'Arcade' }));
  const html = render(<TopSearch games={entries} names={NAMES} />);

  it('is a combobox that controls a labelled listbox, closed at first', () => {
    expect(html).toMatch(/<form role="search"[^>]* action="\/en\/search"/);
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-autocomplete="list"');
    const controls = html.match(/aria-controls="([^"]+)"/)?.[1];
    expect(controls).toBeTruthy();
    expect(html).toContain(`id="${controls}" role="listbox" aria-label="Suggestions"`);
    expect(html).not.toContain('role="option"');
  });
});
