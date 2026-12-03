import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import type { AccountState } from '@/lib/account/store';
import { EmptyState } from './empty-state';
import {
  FavoriteCard,
  FavoritesHowTo,
  FavoritesToolbar,
  SyncNote,
  UndoBar,
  UndoStatus,
} from './favorite-parts';
import type { TileData, TileLabels } from './game-tile';
import { LibraryList } from './library-list';

// The favorites page (slice 5.49): the toolbar, a favorite's card with its remove button and best
// score, the undo bar, the empty state's steps, the sync note and the server render of the list.

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: { href: string } & Record<string, unknown>) => (
    <a href={href} {...props} />
  ),
}));

// The sync note's account store loads Firebase lazily; only its state type is needed here.
vi.mock('@/lib/account/store', () => ({ useAccount: () => ({ status: 'loading' }) }));

function render(node: ReactNode, locale: 'en' | 'tr' = 'en') {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : tr} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

const TILE: TileData = {
  slug: 'block-drop',
  id: 'blockdrop',
  title: 'Block Drop',
  category: 'puzzle',
  categories: ['puzzle', 'retro'],
  categoryLabels: ['Puzzle', 'Retro'],
  comingSoon: false,
  isNew: false,
  addedAt: '2026-10-25',
  multiplayer: false,
  cover: null,
  screenshot: null,
  card: null,
  card2x: null,
  landscape: true,
  likePercent: null,
  search: 'block drop',
};
const LABELS: TileLabels = {
  comingSoon: 'Soon',
  new: 'New',
  multiplayer: 'Multiplayer',
  likes: '{percent}%',
};
const noop = () => {};

describe('FavoriteCard', () => {
  it('puts a labelled remove button beside the tile link, never inside it', () => {
    const html = render(<FavoriteCard tile={TILE} labels={LABELS} onRemove={noop} />);
    expect(html).toMatch(/^<li[^>]*>/);
    expect(html).toContain('href="/games/block-drop"');
    expect(html).toMatch(
      /<\/a><button type="button" class="[^"]*" data-remove="block-drop" aria-label="Remove Block Drop from favorites"/,
    );
    // The heart is filled: the game is a favorite.
    expect(html).toMatch(/<button[^>]*data-remove[^>]*>.*fill="currentColor"/);
    expect(html).not.toContain('Your best');
  });

  it('shows the best score inside the tile with a hidden label', () => {
    const html = render(<FavoriteCard tile={TILE} labels={LABELS} best="12,840" onRemove={noop} />);
    const link = html.slice(html.indexOf('<a '), html.indexOf('</a>'));
    expect(link).toContain('<span class="visually-hidden">Your best: </span>12,840');
  });

  it('names the button in Turkish', () => {
    const html = render(<FavoriteCard tile={TILE} labels={LABELS} onRemove={noop} />, 'tr');
    expect(html).toContain('aria-label="Favorilerden çıkar: Block Drop"');
  });
});

describe('FavoritesToolbar', () => {
  const categories = [
    { category: 'puzzle' as const, name: 'Puzzle' },
    { category: 'strategy' as const, name: 'Strategy' },
  ];

  it('renders a labelled sort group and the category pills as toggle buttons', () => {
    const html = render(
      <FavoritesToolbar
        sorts={['added', 'az', 'played']}
        state={{ sort: 'az', category: 'strategy' }}
        categories={categories}
        shown={2}
        onChange={noop}
      />,
    );
    expect(html).toMatch(/role="group" aria-labelledby="[^"]+"/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Recently added</);
    expect(html).toMatch(/aria-pressed="true"[^>]*>A–Z</);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Most played</);
    // "All" first, then the categories; only the chosen one is pressed.
    expect(html.indexOf('All')).toBeLessThan(html.indexOf('Puzzle'));
    expect(html.match(/<button type="button" class="[^"]*" aria-pressed="true"/g)).toHaveLength(2);
    expect(html).toContain('>Category</span>');
    expect(html).toContain('role="status">2 games shown</p>');
  });

  it('leaves out a filter with one category and says nothing while showing all', () => {
    const html = render(
      <FavoritesToolbar
        sorts={['added', 'az']}
        state={{ sort: 'added', category: null }}
        categories={[]}
        shown={5}
        onChange={noop}
      />,
    );
    expect(html).toContain('Recently added');
    expect(html).not.toContain('Category');
    expect(html).toContain('role="status"></p>');
  });

  it('renders nothing when there is nothing to choose', () => {
    expect(
      render(
        <FavoritesToolbar
          sorts={['added']}
          state={{ sort: 'added', category: null }}
          categories={[]}
          shown={1}
          onChange={noop}
        />,
      ),
    ).toBe('');
  });

  it('speaks Turkish', () => {
    const html = render(
      <FavoritesToolbar
        sorts={['added', 'az', 'played']}
        state={{ sort: 'added', category: null }}
        categories={categories}
        shown={1}
        onChange={noop}
      />,
      'tr',
    );
    expect(html).toContain('Son eklenen');
    expect(html).toContain('En çok oynanan');
    expect(html).toContain('Tümü');
  });
});

describe('UndoBar', () => {
  it('says what was removed and offers Undo and a named close button', () => {
    const html = render(<UndoBar title="Okey" onUndo={noop} onDismiss={noop} />);
    expect(html).toContain('data-testid="undo-bar"');
    expect(html).toContain('Okey removed from favorites');
    expect(html).toMatch(/<button type="button"[^>]*>Undo<\/button>/);
    expect(html).toContain('aria-label="Dismiss"');
  });

  it('is in Turkish', () => {
    const html = render(<UndoBar title="Okey" onUndo={noop} onDismiss={noop} />, 'tr');
    expect(html).toContain('Favorilerden çıkarıldı: Okey');
    expect(html).toContain('>Geri al</button>');
    expect(html).toContain('aria-label="Kapat"');
  });

  it('announces through a status line that stays in the page', () => {
    expect(render(<UndoStatus title={null} />)).toBe(
      '<p class="visually-hidden" role="status"></p>',
    );
    expect(render(<UndoStatus title="Okey" />)).toContain('Okey removed from favorites');
  });
});

describe('the empty state', () => {
  it('shows the three steps between the help and the Browse button', () => {
    const html = render(
      <EmptyState
        icon={null}
        title={en.library.favoritesEmptyTitle}
        text={en.library.favoritesEmpty}
        action={{ href: '/', label: en.library.browse }}
      >
        <FavoritesHowTo />
      </EmptyState>,
    );
    expect(html).toContain('No favorites yet');
    expect(html).toMatch(/<ol[^>]*aria-label="How to save a favorite"/);
    expect(html.match(/<li /g)).toHaveLength(3);
    const steps = ['Open a game</li>', 'Tap the heart</li>', 'Find it here</li>', '>Browse games<'];
    const at = steps.map((step) => html.indexOf(step));
    expect(at.every((index) => index > html.indexOf('Tap the heart under any game'))).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
});

describe('SyncNote', () => {
  it('links signed-out and guest players to sign in', () => {
    const local = render(<SyncNote kind="local" />);
    expect(local).toContain('saved in this browser only');
    expect(local).toContain('href="/profile"');
    expect(render(<SyncNote kind="guest" />)).toContain('href="/profile#account"');
  });

  it('tells account holders their favorites follow them, without a link', () => {
    const html = render(<SyncNote kind="account" />);
    expect(html).toContain('synced with your account');
    expect(html).not.toContain('<a ');
  });

  it('drops the link where signing in is not possible', () => {
    expect(render(<SyncNote kind="local" signIn={false} />)).not.toContain('<a ');
  });

  it('is in Turkish', () => {
    expect(render(<SyncNote kind="local" />, 'tr')).toContain('Her yerde görmek için giriş yap');
  });
});

describe('syncKind', async () => {
  const { syncKind } =
    await vi.importActual<typeof import('./favorites-sync-note')>('./favorites-sync-note');
  const signedIn = (isGuest: boolean) =>
    ({ status: 'signedIn', uid: 'u', isGuest }) as unknown as AccountState;

  it('maps the account to where the favorites live', () => {
    expect(syncKind({ status: 'loading' })).toBeNull();
    expect(syncKind({ status: 'disabled' })).toBe('local');
    expect(syncKind({ status: 'signedOut' })).toBe('local');
    expect(syncKind(signedIn(true))).toBe('guest');
    expect(syncKind(signedIn(false))).toBe('account');
  });
});

describe('LibraryList on the server', () => {
  it('renders the hero without a count and a placeholder until the library is read', () => {
    const html = render(
      <LibraryList
        tiles={[TILE]}
        labels={LABELS}
        plays={{}}
        scoreFormats={{}}
        after={<p>after</p>}
        suggestions={<p>suggestions</p>}
      />,
    );
    expect(html).toContain('<h1');
    expect(html).toContain('Favorites');
    expect(html).not.toContain('games</p>');
    expect(html).toContain('aria-busy="true"');
    // Neither the empty state nor the shelves flash in before the favorites are known.
    expect(html).not.toContain('No favorites yet');
    expect(html).not.toContain('after');
    expect(html).not.toContain('suggestions');
    expect(html).not.toContain('undo-bar');
  });
});
