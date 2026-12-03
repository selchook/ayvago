import { NextIntlClientProvider } from 'next-intl';
import type { ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import { GameHeader } from './game-header';

// The game page's details header (slice 5.48): the title, the category chips and the facts.

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: { href: string } & Record<string, unknown>) => (
    <a href={href} {...props} />
  ),
}));

type Props = ComponentProps<typeof GameHeader>;

const base: Props = {
  title: 'Backgammon',
  titleHidden: true,
  chipsLabel: en.home.categoriesLabel,
  categories: [
    { category: 'strategy', href: '/c/strategy', name: 'Strategy' },
    { category: 'casual', href: '/c/casual', name: 'Casual' },
  ],
  multiplayer: { href: '/multiplayer', name: 'Multiplayer' },
  factsLabel: en.game.facts,
  players: '2 players',
  liked: '93% liked',
  plays: '12.8K plays',
};

function render(props: Partial<Props> = {}, locale: 'en' | 'tr' = 'en') {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : tr} timeZone="UTC">
      <GameHeader {...base} {...props} />
    </NextIntlClientProvider>,
  );
}

describe('GameHeader', () => {
  it('keeps the h1 for screen readers when the art carries the logo', () => {
    expect(render()).toContain('<h1 class="visually-hidden">Backgammon</h1>');
  });

  it('shows the h1 for games without art', () => {
    const html = render({ titleHidden: false });
    expect(html).toMatch(/<h1 class="[^"]*gameTitle[^"]*">Backgammon<\/h1>/);
  });

  it('links each category and multiplayer as chips in a labelled nav, none marked current', () => {
    const html = render();
    expect(html).toContain('<nav class="');
    expect(html).toContain('aria-label="Categories"');
    expect(html).toContain('href="/c/strategy"');
    expect(html).toContain('href="/c/casual"');
    expect(html).toContain('href="/multiplayer"');
    expect(html).not.toContain('aria-current');
  });

  it('lists the facts it is given and leaves out the missing ones', () => {
    const html = render();
    expect(html).toContain('aria-label="Game facts"');
    expect(html).toContain('2 players');
    expect(html).toContain('93% liked');
    expect(html).toContain('12.8K plays');

    const bare = render({ liked: null, plays: null, multiplayer: undefined });
    expect(bare).toContain('2 players');
    expect(bare).not.toContain('data-fact');
    expect(bare).not.toContain('/multiplayer');
  });

  it('has Turkish labels for the facts and the like share', () => {
    expect(tr.game.facts).toBe('Oyun bilgileri');
    expect(tr.game.liked.replace('{percent}', '93')).toBe('%93 beğeni');
    expect(en.game.liked.replace('{percent}', '93')).toBe('93% liked');
  });
});
