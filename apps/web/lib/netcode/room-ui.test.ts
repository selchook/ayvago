import { DEFAULT_TABLE_SETTINGS } from '@ayvago/shared';
import { describe, expect, it } from 'vitest';
import {
  codeGroups,
  roomErrorActions,
  roomStep,
  seatCount,
  tableErrorActions,
  tableStep,
} from './room-ui';
import type { Table } from './table-data';

function table(seats: Table['seats']): Table {
  return {
    code: 'P3RT9W',
    gameId: 'okey',
    slug: 'okey',
    hostUid: 'a',
    size: seats.length,
    seats,
    status: 'open',
    visibility: 'private',
    createdAt: 0,
    online: {},
    settings: DEFAULT_TABLE_SETTINGS,
    startAt: null,
    hostLeft: false,
  };
}

const PLAYER = { kind: 'player', uid: 'a', name: 'Ada', character: null } as const;
const BOT = { kind: 'bot', name: 'Bot 1' } as const;

describe('roomStep', () => {
  it('is on "create" until the room is ready', () => {
    expect(roomStep({ ready: false, isHost: true, guestJoined: false })).toBe(0);
    expect(roomStep({ ready: false, isHost: false, guestJoined: true })).toBe(0);
  });

  it('is on "invite" while the host waits for a friend', () => {
    expect(roomStep({ ready: true, isHost: true, guestJoined: false })).toBe(1);
  });

  it('is on "play" once both seats are taken, for both players', () => {
    expect(roomStep({ ready: true, isHost: true, guestJoined: true })).toBe(2);
    expect(roomStep({ ready: true, isHost: false, guestJoined: true })).toBe(2);
    // A guest's page has their own seat even before the room record shows it.
    expect(roomStep({ ready: true, isHost: false, guestJoined: false })).toBe(2);
  });
});

describe('tableStep', () => {
  it('is on "settings" before the table exists', () => {
    expect(tableStep(null)).toBe(0);
  });

  it('is on "invite" while a seat is free, "play" when every seat is taken', () => {
    expect(tableStep(table([PLAYER, null, BOT, null]))).toBe(1);
    expect(tableStep(table([PLAYER, BOT, BOT, BOT]))).toBe(2);
    expect(tableStep(table([PLAYER, null]))).toBe(1);
  });
});

describe('codeGroups', () => {
  it('splits a six-letter code into two groups of three', () => {
    expect(codeGroups('K7XQ4M')).toEqual(['K7X', 'Q4M']);
  });

  it('keeps short codes whole and splits odd lengths with the longer half first', () => {
    expect(codeGroups('AB')).toEqual(['AB']);
    expect(codeGroups('ABCDE')).toEqual(['ABC', 'DE']);
  });
});

describe('seatCount', () => {
  it('counts players and bots as taken', () => {
    expect(seatCount(table([PLAYER, null, BOT, null]))).toEqual({ taken: 2, total: 4 });
    expect(seatCount(table([PLAYER, PLAYER]))).toEqual({ taken: 2, total: 2 });
  });
});

describe('error actions', () => {
  it('offers a new room, or only the game page when online play is off', () => {
    expect(roomErrorActions('expired')).toEqual(['newRoom']);
    expect(roomErrorActions('full')).toEqual(['newRoom']);
    expect(roomErrorActions('unavailable')).toEqual(['game']);
  });

  it('sends players from a full or started table to the lobby first', () => {
    expect(tableErrorActions('full')).toEqual(['lobby', 'newTable']);
    expect(tableErrorActions('started')).toEqual(['lobby', 'newTable']);
  });

  it('offers a new table first for a missing, closed, expired or failed table', () => {
    for (const reason of ['missing', 'closed', 'expired', 'failed'] as const) {
      expect(tableErrorActions(reason)).toEqual(['newTable', 'lobby']);
    }
    expect(tableErrorActions('unavailable')).toEqual(['game']);
  });
});
