import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import { CategoryChips } from './category-chips';
import { ShelfHeader } from './shelf-header';
import { SpotlightCarousel, type SpotlightSlide } from './spotlight-carousel';

// The home page's section headers, quick category chips and spotlight (slice 5.46).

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

describe('ShelfHeader', () => {
  it('renders the heading with a decorative icon and a named "See all" pill', () => {
    const html = render(
      <ShelfHeader
        headingId="shelf-new"
        title="New on Ayvago"
        icon={<svg data-icon="" />}
        seeAll={{ href: '/new', label: 'See all', name: 'See all: New on Ayvago' }}
      />,
    );
    expect(html).toMatch(/<h2 id="shelf-new"[^>]*>/);
    expect(html).toContain('New on Ayvago</span></h2>');
    // The icon tile is decorative.
    expect(html).toMatch(/<span class="[^"]*shelfIcon[^"]*" aria-hidden="true"><svg data-icon=""/);
    // The accessible name starts with the visible label (WCAG 2.5.3, label in name).
    expect(html).toContain('href="/new"');
    expect(html).toContain('aria-label="See all: New on Ayvago"');
    expect(html).toContain('<span>See all</span>');
  });

  it('has no link when the section has no page of its own', () => {
    const html = render(
      <ShelfHeader headingId="spotlight-heading" title="Spotlight" icon={null} />,
    );
    expect(html).toContain('Spotlight');
    expect(html).not.toContain('<a ');
  });

  it('keeps the visible label at the start of the name in every locale', () => {
    for (const messages of [en, tr]) {
      const label = messages.home.seeAll;
      const name = messages.home.seeAllNamed.replace('{title}', messages.home.newShelf);
      expect(name.startsWith(label)).toBe(true);
      expect(name).toContain(messages.home.newShelf);
    }
  });
});

describe('CategoryChips', () => {
  it('links every category with games, then multiplayer, in one named nav', () => {
    const html = render(
      <CategoryChips
        label="Categories"
        categories={[
          { category: 'arcade', name: 'Arcade', href: '/c/arcade' },
          { category: 'puzzle', name: 'Puzzle', href: '/c/puzzle' },
        ]}
        multiplayer={{ href: '/multiplayer', name: 'Multiplayer' }}
      />,
    );
    expect(html).toMatch(/^<nav class="[^"]*" aria-label="Categories"><ul/);
    const links = [...html.matchAll(/<a href="([^"]+)"[^>]*>.*?<\/a>/g)].map((m) => m[1]);
    expect(links).toEqual(['/c/arcade', '/c/puzzle', '/multiplayer']);
    expect(html).toContain('Puzzle</a>');
    // Icons are decorative.
    expect(html.match(/aria-hidden="true"><svg/g)).toHaveLength(3);
  });

  it('renders nothing without categories', () => {
    expect(render(<CategoryChips label="Categories" categories={[]} />)).toBe('');
  });
});

const slide = (slug: string, reason: SpotlightSlide['reason']): SpotlightSlide => ({
  slug,
  href: `/games/${slug}`,
  id: slug.replace(/-/g, ''),
  title: slug,
  description: `About ${slug}`,
  category: 'arcade',
  cover: null,
  card: null,
  card2x: null,
  categoryLabels: ['Arcade', 'Retro'],
  badge: reason === 'today' ? '#2 Trending today' : 'Featured',
  reason,
});

describe('SpotlightCarousel', () => {
  it('puts the badge, title and Play inside each slide link', () => {
    const html = render(
      <SpotlightCarousel
        slides={[slide('brick-breaker', 'today'), slide('hex-merge', 'featured')]}
        labelledBy="spotlight-heading"
      />,
    );
    const first = html.slice(html.indexOf('data-slide="0"'), html.indexOf('data-slide="1"'));
    expect(first).toMatch(/href="\/games\/brick-breaker"/);
    expect(first).toMatch(/data-reason="today"><svg[^>]*aria-hidden="true"/);
    expect(first).toContain('#2 Trending today');
    expect(first).toMatch(/aria-hidden="true"><svg[^>]*>.*?<\/svg>Play<\/span>/);
    expect(html).toContain('aria-labelledby="spotlight-heading"');
    expect(html).toContain('aria-roledescription="carousel"');
  });

  it('groups prev, stop and next under the progress bar', () => {
    const html = render(
      <SpotlightCarousel
        slides={[slide('a-game', 'new'), slide('b-game', 'week'), slide('c-game', 'today')]}
        labelledBy="spotlight-heading"
      />,
    );
    const labels = [
      ...html.matchAll(/<button type="button" class="[^"]*control[^"]*" aria-label="([^"]+)"/g),
    ].map((m) => m[1]);
    expect(labels).toEqual(['Previous game', 'Stop the slideshow', 'Next game']);
    expect(html).toContain('aria-label="Choose a game"');
  });

  it('shows no controls for a single slide', () => {
    const html = render(
      <SpotlightCarousel slides={[slide('only-game', 'new')]} labelledBy="spotlight-heading" />,
    );
    expect(html).not.toContain('<button');
  });

  it('reads in Turkish', () => {
    const html = render(
      <SpotlightCarousel
        slides={[slide('a-game', 'new'), slide('b-game', 'week')]}
        labelledBy="spotlight-heading"
      />,
      'tr',
    );
    expect(html).toContain('Oyna</span>');
    expect(html).toContain('aria-label="Önceki oyun"');
    expect(html).toContain('aria-label="Sonraki oyun"');
  });
});
