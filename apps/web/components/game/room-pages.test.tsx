import { DEFAULT_TABLE_SETTINGS } from '@ayvago/shared';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import type { Room } from '@/lib/netcode/rooms';
import type { Table } from '@/lib/netcode/tables';
import { LeaveTableDialog } from './leave-table-dialog';
import { SeatCard, SharePanel, StepList } from './room-parts';
import { RoomScreen, type RoomScreenProps } from './room-screen';
import { TableScreen, type TableScreenProps } from './table-screen';

// The room and table pages (slice 5.52): steps, the share block, the player cards, each state of
// a room and a table, the error cards and the leave dialog, in English and Turkish.

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, prefetch: _, ...props }: { href: string; prefetch?: boolean }) => (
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

const noop = () => {};
const text = (html: string) => html.replace(/<[^>]+>/g, '');

describe('StepList', () => {
  it('marks the current step and reads finished steps as done', () => {
    const html = render(
      <StepList
        label="Room steps"
        steps={['Create', 'Invite', 'Play']}
        current={1}
        doneLabel="done"
      />,
    );
    expect(html).toMatch(/^<ol class="[^"]*" aria-label="Room steps">/);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toMatch(/data-state="current" aria-current="step">.*Invite/);
    expect(html).toContain('Create<span class="visually-hidden">, done</span>');
    expect(html).toMatch(/data-state="next">.*Play/);
  });
});

describe('SharePanel', () => {
  const panel = (copied: 'link' | 'code' | null, canShare = true) =>
    render(
      <SharePanel
        code="K7XQ4M"
        codeLabel="Room code"
        url="https://ayvago.com/en/games/air-hockey/room/K7XQ4M"
        canShare={canShare}
        copied={copied}
        onCopyLink={noop}
        onCopyCode={noop}
        onShare={noop}
      />,
    );

  it('draws the code as hidden key caps in two groups and reads it letter by letter', () => {
    const html = panel(null);
    expect(html).toContain('<span class="visually-hidden">Room code: K 7 X Q 4 M</span>');
    expect(html.match(/<kbd/g)).toHaveLength(6);
    expect(html.match(/aria-hidden="true"><kbd/g)).toHaveLength(2);
  });

  it('offers Copy link, Copy code and Share, with the link in a labelled field', () => {
    const html = panel(null);
    expect(text(html)).toContain('Copy link');
    expect(text(html)).toContain('Copy code');
    expect(text(html)).toContain('Share');
    expect(html).toMatch(
      /<label[^>]*><span class="visually-hidden">Invite link<\/span><input readOnly="" value="https:\/\/ayvago.com/,
    );
    expect(text(panel(null, false))).not.toContain('Share');
  });

  it('says what was copied on the button and in a polite status line', () => {
    expect(panel(null)).toContain('<p class="visually-hidden" role="status"></p>');
    const link = panel('link');
    expect(link).toMatch(/data-copy="link">.*Link copied<\/button>/);
    expect(link).toContain('role="status">Link copied</p>');
    const code = panel('code');
    expect(code).toMatch(/data-copy="code">.*Code copied<\/button>/);
    expect(code).toContain('role="status">Code copied</p>');
  });
});

describe('SeatCard', () => {
  it('shows a player with their character, You, Host and level tags and presence', () => {
    const html = render(
      <SeatCard
        layout="versus"
        hostLabel="Host"
        seat={{
          kind: 'player',
          uid: 'a',
          name: 'SwiftFox42',
          character: 'explorer',
          level: 7,
          me: true,
          host: true,
          presence: 'here',
        }}
      />,
    );
    expect(html).toMatch(/<li[^>]*data-layout="versus" data-kind="player" data-me="true"/);
    expect(html).toContain('/characters/explorer');
    expect(text(html)).toContain('SwiftFox42');
    expect(text(html)).toContain('You');
    expect(text(html)).toContain('Host');
    expect(html).toContain('aria-label="Level 7"');
    expect(text(html)).toContain('Here');
  });

  it('draws an empty seat as a waiting placeholder, numbered in a row', () => {
    const versus = render(
      <SeatCard layout="versus" hostLabel="Host" seat={{ kind: 'empty', number: 2 }} />,
    );
    expect(versus).toContain('data-kind="empty"');
    expect(text(versus)).toBe('Waiting for a player…');
    const row = render(
      <SeatCard layout="row" hostLabel="Host" seat={{ kind: 'empty', number: 4 }} />,
    );
    expect(row).toContain('<span class="visually-hidden">Seat 4: </span>');
  });

  it('tags bots and players who are away from a table', () => {
    expect(
      text(
        render(<SeatCard layout="row" hostLabel="Host" seat={{ kind: 'bot', name: 'Bot 1' }} />),
      ),
    ).toBe('Bot 1Bot');
    const away = render(
      <SeatCard
        layout="row"
        hostLabel="Host"
        seat={{ kind: 'player', uid: 'b', name: 'Ada', character: null, presence: 'away' }}
      />,
    );
    expect(text(away)).toContain('Away');
  });
});

const ROOM: Room = {
  code: 'K7XQ4M',
  gameId: 'airhockey',
  slug: 'air-hockey',
  hostUid: 'me',
  hostName: 'SwiftFox42',
  guestUid: null,
  guestName: null,
  hostCharacter: 'explorer',
  guestCharacter: null,
  status: 'open',
  createdAt: 0,
  online: { me: 's' },
};

function roomProps(over: Partial<RoomScreenProps> = {}): RoomScreenProps {
  return {
    view: { kind: 'room', isHost: true },
    title: 'Air Hockey',
    gamePath: '/games/air-hockey',
    thumb: <span data-thumb />,
    roomCode: 'K7XQ4M',
    room: ROOM,
    isHost: true,
    gameOn: false,
    me: { uid: 'me', name: 'SwiftFox42', character: 'explorer', avatarId: null, level: 7 },
    peerUid: null,
    peerName: '',
    peerCharacter: null,
    peerOnline: false,
    peerAway: false,
    route: 'connecting',
    inviteUrl: 'https://ayvago.com/en/games/air-hockey/room/K7XQ4M',
    copied: null,
    canShare: false,
    onCopyLink: noop,
    onCopyCode: noop,
    onShare: noop,
    player: null,
    ...over,
  };
}

describe('RoomScreen', () => {
  it('shows the host the header, the invite step, the code and an empty seat', () => {
    const html = render(<RoomScreen {...roomProps()} />);
    expect(html).toContain('data-room-state="room"');
    expect(html).toMatch(/<h1[^>]*>Air Hockey with a friend<\/h1>/);
    expect(text(html)).toContain('Private room');
    expect(text(html)).toContain('Room code: K7XQ4M');
    expect(html).toContain('href="/games/air-hockey"');
    expect(html).toMatch(/aria-current="step">.*Invite/);
    expect(html).toContain('id="invite-heading"');
    expect(html).toContain('data-code="K7XQ4M"');
    expect(html).toMatch(/<ul class="[^"]*" aria-label="Players">/);
    expect(text(html)).toContain('Waiting for a player…');
    expect(html).toMatch(/role="status">.*Waiting for your friend…<\/p>/);
  });

  it('shows the guest both players and no share block', () => {
    const html = render(
      <RoomScreen
        {...roomProps({
          view: { kind: 'room', isHost: false },
          isHost: false,
          room: { ...ROOM, guestUid: 'me', guestName: 'SwiftFox42' },
          peerUid: 'host',
          peerName: 'MaviKedi',
          peerCharacter: 'rookie',
        })}
      />,
    );
    expect(html).not.toContain('data-code=');
    expect(html).toMatch(/aria-current="step">.*Play/);
    expect(text(html)).toContain('MaviKedi');
    expect(text(html)).toContain('On the way…');
    expect(text(html)).toContain('Waiting for MaviKedi…');
    expect(text(html)).not.toContain('Waiting for a player…');
  });

  it('puts the players and the connection over the game while it runs', () => {
    const html = render(
      <RoomScreen
        {...roomProps({
          gameOn: true,
          peerUid: 'guest',
          peerName: 'MaviKedi',
          peerAway: true,
          route: 'turn',
          player: <div data-player="x" />,
        })}
      />,
    );
    expect(html).toContain('data-room-state="playing"');
    expect(html).toMatch(/aria-live="polite"><ul class="[^"]*" aria-label="Match">/);
    expect(text(html)).toContain('VS');
    expect(html).toContain('data-route="turn"');
    expect(text(html)).toContain('MaviKedi left the room.');
    expect(html).toContain('<div data-player="x"></div>');
    expect(html).not.toContain('data-code=');
  });

  it('turns an expired room into an error card with a new room', () => {
    const html = render(
      <RoomScreen {...roomProps({ view: { kind: 'error', reason: 'expired' } })} />,
    );
    expect(html).toMatch(/<section class="[^"]*" role="alert" data-problem="true">/);
    expect(text(html)).toContain('This room has expired');
    expect(text(html)).toContain('Rooms stay open for two hours.');
    expect(html).toContain('href="/games/air-hockey/room"');
    // No room code chip for a room that is not there.
    expect(text(html)).not.toContain('Room code:');
  });

  it('offers only the game page when online play is off, and a spinner while loading', () => {
    const off = render(
      <RoomScreen {...roomProps({ view: { kind: 'error', reason: 'unavailable' } })} />,
    );
    expect(off).not.toContain('href="/games/air-hockey/room"');
    expect(text(off)).toContain('Online play is off');
    const loading = render(<RoomScreen {...roomProps({ view: { kind: 'loading' } })} />);
    expect(loading).toContain('aria-busy="true"');
    expect(text(loading)).toContain('Preparing the room…');
  });
});

function table(over: Partial<Table> = {}): Table {
  return {
    code: 'P3RT9W',
    gameId: 'okey',
    slug: 'okey',
    hostUid: 'me',
    size: 4,
    seats: [
      { kind: 'player', uid: 'me', name: 'SwiftFox42', character: 'explorer' },
      { kind: 'player', uid: 'u2', name: 'MaviKedi', character: 'adventurer' },
      { kind: 'bot', name: 'Bot 1' },
      null,
    ],
    status: 'open',
    visibility: 'public',
    createdAt: 0,
    online: { me: 'a', u2: 'b' },
    settings: DEFAULT_TABLE_SETTINGS,
    startAt: null,
    hostLeft: false,
    ...over,
  };
}

function tableProps(over: Partial<TableScreenProps> = {}): TableScreenProps {
  return {
    view: { kind: 'table' },
    table: table(),
    title: 'Okey',
    gamePath: '/games/okey',
    thumb: <span data-thumb />,
    size: 4,
    tableCode: 'P3RT9W',
    uid: 'me',
    myAvatar: null,
    myLevel: 7,
    isHost: true,
    mySeat: 0,
    playing: false,
    duel: false,
    busy: false,
    hostNotice: null,
    hostIndex: 0,
    hostName: 'SwiftFox42',
    autoStart: false,
    left: null,
    ready: false,
    away: [],
    seatedHere: true,
    waitingHere: true,
    leaving: false,
    departed: false,
    leaveMode: 'host',
    confirmLeave: false,
    leaveFailed: false,
    inviteUrl: 'https://ayvago.com/en/games/okey/table/P3RT9W',
    copied: null,
    canShare: false,
    draft: DEFAULT_TABLE_SETTINGS,
    draftVisibility: 'private',
    creating: false,
    canCreate: true,
    canInvite: true,
    lobbyPlayers: [
      {
        uid: 'u2',
        name: 'MaviKedi',
        character: 'adventurer',
        level: 12,
        state: 'table',
        since: 0,
        dnd: false,
      },
    ],
    outgoing: {},
    inviting: null,
    inviteNotice: null,
    player: null,
    onCopyLink: noop,
    onCopyCode: noop,
    onShare: noop,
    onOpenLeave: noop,
    onLeave: noop,
    onStay: noop,
    onDraft: noop,
    onDraftVisibility: noop,
    onCreate: noop,
    onAddBot: noop,
    onClearSeat: noop,
    onStart: noop,
    onVisibility: noop,
    onAutoStart: noop,
    onSettings: noop,
    onInvite: noop,
    ...over,
  };
}

describe('TableScreen', () => {
  it('opens with the steps and the settings as radio groups', () => {
    const html = render(
      <TableScreen
        {...tableProps({
          view: { kind: 'setup' },
          table: null,
          tableCode: null,
          seatedHere: false,
        })}
      />,
    );
    expect(html).toMatch(/aria-current="step">.*Settings/);
    expect(html.match(/type="radio"/g)?.length).toBeGreaterThanOrEqual(9);
    expect(text(html)).toContain('Open a table');
    expect(html).not.toContain('data-leave=');
  });

  it('shows the host the seats, the count, the seat actions, start and the lobby switches', () => {
    const html = render(<TableScreen {...tableProps()} />);
    expect(html).toContain('data-wide="true"');
    expect(html).toMatch(/<h1[^>]*>Okey table<\/h1>/);
    expect(text(html)).toContain('Table for 4');
    expect(text(html)).toContain('Table code: P3RT9W');
    expect(text(html)).toContain('Public');
    expect(text(html)).toContain('3/4 seats taken');
    expect(html.match(/data-layout="row"/g)).toHaveLength(4);
    // The other player's level comes from the lobby list, this player's from their profile.
    expect(html).toContain('aria-label="Level 12"');
    expect(html).toContain('aria-label="Level 7"');
    expect(text(html)).toContain('Free the seat');
    expect(text(html)).toContain('Remove the bot');
    expect(text(html)).toContain('Add a bot');
    expect(html).toMatch(/data-start="true">.*Start now with bots/);
    expect(html.match(/role="switch"/g)).toHaveLength(2);
    expect(html).toContain('aria-describedby="table-visibility-hint"');
    expect(html).toContain('data-auto-start="true"');
    expect(html).toContain('data-code="P3RT9W"');
    expect(html).toContain('data-leave="true"');
  });

  it('shows another player a waiting line and the settings as chips', () => {
    const html = render(
      <TableScreen
        {...tableProps({ isHost: false, mySeat: 1, uid: 'u2', hostName: 'SwiftFox42' })}
      />,
    );
    expect(html).toMatch(/role="status">.*Waiting for SwiftFox42 to start the game…/);
    expect(html).not.toContain('data-start');
    expect(html).not.toContain('role="switch"');
    expect(text(html)).toContain('5 hands');
    expect(text(html)).not.toContain('Free the seat');
  });

  it('draws a two-seat table as a duel', () => {
    const duel = table({
      size: 2,
      seats: [{ kind: 'player', uid: 'me', name: 'SwiftFox42', character: 'explorer' }, null],
    });
    const html = render(<TableScreen {...tableProps({ table: duel, size: 2, duel: true })} />);
    expect(text(html)).toContain('Table for 2');
    expect(html.match(/data-layout="versus"/g)).toHaveLength(2);
    expect(text(html)).toContain('VS');
    expect(html.match(/type="radio"/g)).toBeNull();
    expect(html.match(/role="switch"/g)).toHaveLength(2);
  });

  it('sends players from a full table to the lobby first', () => {
    const html = render(
      <TableScreen
        {...tableProps({ view: { kind: 'error', reason: 'full' }, table: null, seatedHere: false })}
      />,
    );
    expect(text(html)).toContain('This table is full');
    const lobby = html.indexOf('Back to the lobby');
    const next = html.indexOf('Open a new table');
    expect(lobby).toBeGreaterThan(0);
    expect(next).toBeGreaterThan(lobby);
  });

  it('lists the players and the settings over a running game', () => {
    const html = render(
      <TableScreen
        {...tableProps({
          table: table({ status: 'playing' }),
          playing: true,
          away: [1],
          player: <div data-player="x" />,
        })}
      />,
    );
    expect(html).toContain('data-room-state="playing"');
    expect(html).toMatch(/aria-label="Players at the table"/);
    expect(html).toContain('data-away="true"');
    expect(text(html)).toContain('MaviKedi left the table.');
    expect(html).toContain('<div data-player="x"></div>');
  });

  it('speaks Turkish', () => {
    const html = render(<TableScreen {...tableProps()} />, 'tr');
    expect(text(html)).toContain('4 kişilik masa');
    expect(text(html)).toContain('Masa kodu');
    expect(text(html)).toContain('3/4 koltuk dolu');
    expect(text(html)).toContain('Kodu kopyala');
    expect(text(html)).toContain('Herkese açık');
  });
});

describe('LeaveTableDialog', () => {
  it('keeps Stay first and Leave as the marked destructive action', () => {
    const html = render(
      <LeaveTableDialog
        open={false}
        mode="game"
        busy={false}
        failed={false}
        onLeave={noop}
        onStay={noop}
      />,
    );
    expect(html).toMatch(/^<dialog[^>]*aria-labelledby="leave-table-title"/);
    expect(html.indexOf('Stay')).toBeLessThan(html.indexOf('data-leave-confirm'));
    expect(text(html)).toContain('Leave the game?');
    expect(text(html)).toContain('A bot will play your seat');
  });
});
