import {
  DEFAULT_TABLE_SETTINGS,
  type LobbyPresence,
  type LobbySeat,
  type LobbyTable,
} from '@ayvago/shared';
import { NextIntlClientProvider } from 'next-intl';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import { LobbyScreen, type LobbyScreenProps } from './lobby-view';
import { OnlinePlayers } from './online-players';

// The lobby as drawn from its data (slice 5.51): hero, table cards, people, empty and error
// states. The listeners live in LobbyView and are not exercised here.

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: { href: string } & Record<string, unknown>) => (
    <a href={href} {...props} />
  ),
  useRouter: () => ({ push: () => undefined }),
}));

const NOW = 50_000_000;
const player = (name: string): LobbySeat => ({ kind: 'player', name, character: 'rookie' });
const bot: LobbySeat = { kind: 'bot', name: 'Bot 1' };
const empty: LobbySeat = { kind: 'empty' };

function table(
  code: string,
  hostName: string,
  seats: LobbySeat[],
  changes: Partial<LobbyTable> = {},
) {
  return {
    code,
    gameId: 'okey',
    slug: 'okey',
    size: seats.length,
    status: 'open',
    createdAt: NOW - 3 * 60_000,
    hostName,
    hostCharacter: 'explorer',
    seats,
    online: 1,
    settings: DEFAULT_TABLE_SETTINGS,
    autoStart: false,
    ...changes,
  } satisfies LobbyTable;
}

const presence = (
  uid: string,
  name: string,
  changes: Partial<LobbyPresence> = {},
): LobbyPresence => ({
  uid,
  name,
  character: 'soldier',
  level: 7,
  state: 'lobby',
  since: NOW,
  dnd: false,
  ...changes,
});

const tables: LobbyTable[] = [
  table('DNZ345', 'Deniz', [player('Deniz'), player('Ali'), bot, empty]),
  table('MYT234', 'PixelFox', [player('PixelFox'), empty, empty, empty]),
  table('MRT567', 'Murat', [player('Murat'), player('Can'), player('Ece'), player('Zeynep')]),
  table('KAN678', 'Kaan', [player('Kaan'), bot, bot, player('Selin')], { status: 'playing' }),
];

const base: LobbyScreenProps = {
  title: 'Okey',
  gamePath: '/games/okey',
  duel: false,
  art: {
    id: 'okey',
    category: 'card',
    card: 'https://x.test/card.webp',
    card2x: null,
    cover: null,
  },
  error: null,
  loading: false,
  tables,
  players: [
    presence('me', 'PixelFox', { level: 12, state: 'table' }),
    presence('u2', 'Gökçe', { level: 23 }),
  ],
  uid: 'me',
  myTable: { code: 'MYT234', open: true },
  now: NOW,
  busy: null,
  ready: true,
  notice: null,
  canInvite: true,
  seated: ['me'],
  outgoing: {},
  onInvite: () => undefined,
  setup: {
    open: false,
    draft: DEFAULT_TABLE_SETTINGS,
    visibility: 'public',
    onDraft: () => undefined,
    onVisibility: () => undefined,
    onOpen: () => undefined,
    onClose: () => undefined,
    onSubmit: () => undefined,
  },
  announcement: '',
  quickPlay: <button type="button">Quick play</button>,
  recent: <section data-recent-slot="" />,
};

function render(props: Partial<LobbyScreenProps> = {}, locale: 'en' | 'tr' = 'en') {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : tr} timeZone="UTC">
      <LobbyScreen {...base} {...props} />
    </NextIntlClientProvider>,
  );
}

/** The table cards' codes in the order they are drawn. */
const cardOrder = (html: string) =>
  [...html.matchAll(/Table ([A-Z0-9]{6})</g)].map((match) => match[1]);

describe('LobbyScreen', () => {
  it('opens with a back link, the hero title, art, live chips and three actions', () => {
    const html = render();
    expect(html).toContain('href="/games/okey"');
    expect(html).toContain('Back to Okey');
    expect(html).toMatch(/<h1[^>]*>Okey lobby<\/h1>/);
    expect(html).toContain('https://x.test/card.webp');
    expect(html).toContain('aria-label="The lobby right now"');
    expect(html).toContain('2 open tables');
    expect(html).toContain('2 players online');
    expect(html).toMatch(/role="group" aria-label="Ways to play"/);
    expect(html).toContain('Open a table');
    expect(html).toContain('Private table');
    expect(html).toContain('data-lobby-state="ready"');
  });

  it("puts the player's own table first with its waiting line and a way back", () => {
    const html = render();
    expect(cardOrder(html)).toEqual(['MYT234', 'DNZ345', 'MRT567', 'KAN678']);
    expect(html).toMatch(/data-mine="true"[\s\S]*Your table[\s\S]*Waiting for players…/);
    expect(html).toContain('href="/games/okey/table/MYT234"');
    expect(html.match(/Waiting for players…/g)).toHaveLength(1);
  });

  it('offers Sit down only at tables with a free seat, labelled with code and host', () => {
    const html = render();
    expect(html).toContain('aria-label="Sit at table DNZ345, host Deniz"');
    expect(html).not.toContain('Sit at table MRT567');
    expect(html).not.toContain('Sit at table KAN678');
    expect(html.match(/>Sit down</g)).toHaveLength(1);
  });

  it('shows the seats as faces with a count and a spoken summary', () => {
    const html = render();
    expect(html).toContain('3/4');
    expect(html).toContain('4/4');
    expect(html).toContain('2 players, 1 bot, 1 free seat');
    expect(html).toContain('Full, about to start');
    expect(html).toContain('Playing');
  });

  it('announces new tables in a polite live region', () => {
    const html = render({ announcement: 'Deniz opened a table.' });
    expect(html).toMatch(/role="status" aria-live="polite">Deniz opened a table\.</);
  });

  it('shows a private table the list cannot show as a notice with a way back', () => {
    const html = render({ myTable: { code: 'PRV999', open: true } });
    expect(html).toContain('You have a table: PRV999.');
    expect(html).toContain('href="/games/okey/table/PRV999"');
  });

  it('shows a friendly empty state with a button that opens a table', () => {
    const html = render({ tables: [], myTable: null });
    expect(html).toContain('No open tables yet');
    expect(html).toContain('players who tap Quick play will join you');
    expect(html).toMatch(
      /<button type="button" class="[^"]*emptyAction[^"]*">.*Open a table<\/button>/,
    );
    expect(html).toContain('No open tables');
  });

  it('draws skeletons and a status line while the lists load, with the actions off', () => {
    const html = render({ loading: true, tables: [], players: [] });
    expect(html).toContain('data-lobby-state="loading"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toMatch(/role="status">.*Entering the lobby…/);
    expect(html).not.toContain('open tables');
    expect(html).toMatch(/<button type="button"[^>]*disabled=""[^>]*>.*Open a table/);
    expect(html).not.toContain('data-recent-slot');
  });

  it('turns an error into an info card with the way back and no actions', () => {
    const html = render({ error: 'unavailable', tables: [], players: [] });
    expect(html).toContain('role="alert"');
    expect(html).toContain('Online play is paused');
    expect(html).toContain('Online play is not available right now.');
    expect(html).not.toContain('Ways to play');
    expect(html).not.toContain('lobby-tables');
  });

  it('speaks of an opponent at a two-seat table', () => {
    const duel = [table('MYT234', 'PixelFox', [player('PixelFox'), empty], { size: 2 })];
    const html = render({ duel: true, tables: duel });
    expect(html).toContain('Waiting for an opponent…');
    expect(render({ duel: true, tables: [], myTable: null })).toContain(
      'the next player looking for a match will join you',
    );
  });

  it('opens the setup form with the chosen visibility', () => {
    const html = render({ setup: { ...base.setup, open: true, visibility: 'private' } });
    expect(html).toContain('id="lobby-open-table"');
    expect(html).toMatch(
      /aria-expanded="true" aria-controls="lobby-open-table"[^>]*>.*Private table/,
    );
  });

  it('is in Turkish', () => {
    const html = render({}, 'tr');
    expect(html).toMatch(/<h1[^>]*>Okey lobisi<\/h1>/);
    expect(html).toContain('2 açık masa');
    expect(html).toContain('2 oyuncu çevrimiçi');
    expect(html).toContain('Oyuncular bekleniyor…');
    expect(render({ tables: [], myTable: null }, 'tr')).toContain('Henüz açık masa yok');
  });
});

describe('OnlinePlayers', () => {
  function renderPlayers(players: LobbyPresence[]) {
    return renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        <OnlinePlayers
          players={players}
          me="me"
          seated={[]}
          canInvite
          outgoing={{ u3: { to: 'u3', tableCode: 'MYT234', status: 'pending' } }}
          busy={null}
          onInvite={() => undefined}
        />
      </NextIntlClientProvider>,
    );
  }

  it('shows the level tag, a presence dot and a labelled invite button', () => {
    const html = renderPlayers([
      presence('me', 'PixelFox'),
      presence('u2', 'Gökçe', { level: 23 }),
    ]);
    expect(html).toContain('aria-label="Level 23"');
    expect(html).toContain('>Lv 23<');
    expect(html).toMatch(/presenceDot[^"]*" data-state="lobby" aria-hidden="true"/);
    expect(html).toContain('aria-label="Invite Gökçe to your table"');
    expect(html).toContain('>you<');
    // The player's own row has no invite.
    expect(html.match(/Invite</g)).toHaveLength(1);
  });

  it('shows a waiting invite as a disabled button with its status', () => {
    const html = renderPlayers([presence('u3', 'Burak')]);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Invited<\/button>/);
  });

  it('leaves out the level for players without one and says who takes no invites', () => {
    const html = renderPlayers([presence('u4', 'Kaan', { level: null, dnd: true })]);
    expect(html).not.toContain('Lv ');
    expect(html).toContain('Not taking invites');
  });
});
