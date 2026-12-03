import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import { CategoryCards } from './category-cards';
import { CategoryChips } from './category-chips';
import { EmptyState } from './empty-state';
import type { TileData, TileLabels } from './game-tile';
import { ListBrowser } from './list-browser';
import { ListHero } from './list-hero';

// The list pages' hero, switcher, sort and filter, "More categories" and empty state (slice 5.47).

// next-intl's navigation needs the Next runtime; a plain link renders the same markup here.
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: { href: string } & Record<string, unknown>) => (
    <a href={href} {...props} />
  ),
}));

function render(node: ReactNode, locale: 'en' | 'tr' = 'en') {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : tr} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

const LONG_INTRO = en.categoryIntro.puzzle;

const tile = (slug: string, title: string, addedAt: string, multiplayer = false): TileData => ({
  slug,
  id: slug.replace(/-/g, ''),
  title,
  category: 'puzzle',
  categories: ['puzzle'],
  categoryLabels: ['Puzzle'],
  comingSoon: false,
  isNew: false,
  addedAt,
  multiplayer,
  cover: null,
  screenshot: null,
  card: null,
  card2x: null,
  landscape: true,
  likePercent: null,
  search: title.toLowerCase(),
});

const TILES = [
  tile('sudoku', 'Sudoku', '2026-10-20'),
  tile('reversi', 'Reversi', '2026-11-01', true),
  tile('block-drop', 'Block Drop', '2026-10-25'),
  tile('mangala', 'Mangala', '2026-10-30', true),
];
const LABELS: TileLabels = {
  comingSoon: 'Soon',
  new: 'New',
  multiplayer: 'MP',
  likes: '{percent}%',
};

const titles = (html: string) =>
  [...html.matchAll(/<a href="\/games\/([^"]+)"/g)].map((match) => match[1]);

describe('ListHero', () => {
  it('renders the icon tile, the h1 with the count chip and the whole intro', () => {
    const html = render(
      <ListHero
        title="Puzzle"
        icon={<svg data-icon="" />}
        count="38 games"
        intro={LONG_INTRO}
        readMore="Read more"
        readLess="Show less"
      />,
    );
    expect(html).toMatch(/^<header class="[^"]*hero/);
    expect(html).toMatch(/<span class="[^"]*heroIcon[^"]*" aria-hidden="true"><svg data-icon=""/);
    expect(html).toMatch(/<h1 class="[^"]*">Puzzle<\/h1><p class="[^"]*count[^"]*">38 games<\/p>/);
    // The whole text is in the HTML for search engines; CSS clamps it on screen.
    expect(html).toContain(LONG_INTRO.replace(/'/g, '&#x27;'));
    const id = html.match(/<p id="([^"]+)" class="[^"]*introText/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`aria-expanded="false" aria-controls="${id}"`);
    expect(html).toContain('<span>Read more</span>');
  });

  it('shows a short intro whole, without a toggle', () => {
    const html = render(
      <ListHero title="New games" icon={null} count="110 games" intro={en.list.newIntro} />,
    );
    expect(html).toContain(en.list.newIntro);
    expect(html).toContain('data-open=""');
    expect(html).not.toContain('<button');
  });

  it('leaves the count and the intro out when not given', () => {
    const html = render(<ListHero title="Favorites" icon={null} />);
    expect(html).toContain('>Favorites</h1>');
    expect(html).not.toMatch(/count|introText/);
  });
});

describe('CategoryChips as the switcher', () => {
  const categories = [
    { category: 'arcade' as const, name: 'Arcade', href: '/c/arcade' },
    { category: 'puzzle' as const, name: 'Puzzle', href: '/c/puzzle' },
  ];

  it('marks only the current category', () => {
    const html = render(
      <CategoryChips
        label="Categories"
        categories={categories}
        multiplayer={{ href: '/multiplayer', name: 'Multiplayer' }}
        current="puzzle"
      />,
    );
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/<a href="\/c\/puzzle" class="[^"]*" aria-current="page">/);
  });

  it('marks multiplayer on its own page', () => {
    const html = render(
      <CategoryChips
        label="Categories"
        categories={categories}
        multiplayer={{ href: '/multiplayer', name: 'Multiplayer' }}
        current="multiplayer"
      />,
    );
    expect(html).toMatch(/<a href="\/multiplayer" class="[^"]*" aria-current="page">/);
    expect(html.match(/aria-current/g)).toHaveLength(1);
  });

  it('marks nothing without a current page (the home page)', () => {
    const html = render(<CategoryChips label="Categories" categories={categories} />);
    expect(html).not.toContain('aria-current');
  });
});

describe('ListBrowser', () => {
  it('renders the server order with a labelled sort group and the default pressed', () => {
    const html = render(
      <ListBrowser tiles={TILES} labels={LABELS} sorts={['popular', 'new', 'az']} />,
    );
    expect(titles(html)).toEqual(['sudoku', 'reversi', 'block-drop', 'mangala']);
    const labelId = html.match(
      /<span id="([^"]+)" class="[^"]*toolbarLabel[^"]*">Sort<\/span>/,
    )?.[1];
    expect(labelId).toBeTruthy();
    expect(html).toContain(`role="group" aria-labelledby="${labelId}"`);
    const buttons = [...html.matchAll(/aria-pressed="(true|false)">([^<]+)<\/button>/g)];
    expect(buttons.map((m) => [m[2], m[1]])).toEqual([
      ['Popular', 'true'],
      ['New', 'false'],
      ['A–Z', 'false'],
    ]);
    // A list with both kinds of games gets the filter, off.
    expect(html).toMatch(
      /aria-pressed="false"><span[^>]*aria-hidden="true"><svg[^]*?<\/span>Multiplayer only<\/button>/,
    );
    expect(html).toContain('role="status"');
  });

  it('labels the controls in Turkish', () => {
    const html = render(
      <ListBrowser tiles={TILES} labels={LABELS} sorts={['popular', 'new', 'az']} />,
      'tr',
    );
    for (const label of ['Sırala', 'Popüler', 'Yeni', 'A–Z', 'Yalnızca çok oyunculu']) {
      expect(html).toContain(label);
    }
  });

  it('leaves the filter out when every game is (or none is) multiplayer', () => {
    const solo = TILES.filter((t) => !t.multiplayer);
    expect(
      render(<ListBrowser tiles={solo} labels={LABELS} sorts={['new', 'az']} />),
    ).not.toContain('Multiplayer only');
  });

  it('has no toolbar on a page without sorts (multiplayer, favorites)', () => {
    const html = render(<ListBrowser tiles={TILES} labels={LABELS} />);
    expect(html).not.toContain('<button');
    expect(html).not.toContain('role="status"');
    expect(titles(html)).toEqual(['sudoku', 'reversi', 'block-drop', 'mangala']);
  });

  it('puts rank chips with medals on the top three of a ranked list only', () => {
    const plain = render(<ListBrowser tiles={TILES} labels={LABELS} sorts={['popular', 'az']} />);
    expect(plain).not.toContain('data-medal');
    const ranked = render(
      <ListBrowser tiles={TILES} labels={LABELS} sorts={['popular', 'az']} ranked />,
    );
    expect([...ranked.matchAll(/data-medal="(\w+)"/g)].map((m) => m[1])).toEqual([
      'gold',
      'silver',
      'bronze',
    ]);
    expect(ranked).toContain('<span class="visually-hidden">Rank 1</span>');
    expect(ranked).not.toContain('Rank 4');
  });
});

describe('CategoryCards', () => {
  it('links every other category with its count under a heading', () => {
    const html = render(
      <CategoryCards
        headingId="more-categories"
        title="More categories"
        cards={[
          { category: 'arcade', name: 'Arcade', href: '/c/arcade', count: '69 games' },
          { category: 'multiplayer', name: 'Multiplayer', href: '/multiplayer', count: '19 games' },
        ]}
      />,
    );
    expect(html).toMatch(/^<section class="[^"]*" aria-labelledby="more-categories">/);
    expect(html).toContain('<h2 id="more-categories"');
    const links = [...html.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
    expect(links).toEqual(['/c/arcade', '/multiplayer']);
    expect(html).toContain('69 games');
    // Icons and the arrow are decorative.
    expect(html.match(/<span class="[^"]*" aria-hidden="true">/g)).toHaveLength(4);
  });

  it('renders nothing without cards', () => {
    expect(render(<CategoryCards headingId="x" title="More" cards={[]} />)).toBe('');
  });
});

describe('EmptyState', () => {
  it('shows a decorative icon, the title, the help and one call to action', () => {
    const html = render(
      <EmptyState
        icon={<svg data-icon="" />}
        title={tr.library.favoritesEmptyTitle}
        text={tr.library.favoritesEmpty}
        action={{ href: '/', label: tr.library.browse }}
      />,
      'tr',
    );
    expect(html).toMatch(/<span class="[^"]*emptyIcon[^"]*" aria-hidden="true"><svg/);
    expect(html).toContain('Henüz favorin yok');
    expect(html).toContain('Bir oyunun altındaki kalbe dokun, oyun seni burada beklesin.');
    expect(html).toMatch(/<a href="\/" class="[^"]*">Oyunlara göz at<\/a>/);
  });

  it('leaves the title out when not given', () => {
    const html = render(
      <EmptyState icon={null} text="Nothing yet." action={{ href: '/', label: 'Browse' }} />,
    );
    expect(html).not.toContain('emptyTitle');
    expect(html).toContain('Nothing yet.');
  });
});
