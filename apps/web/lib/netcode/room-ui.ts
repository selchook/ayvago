// What the room and table pages show (slice 5.52). Pure, so tests can import it: the step a
// player is on, the code's key caps, the actions of an error card and how full a table is.
import type { Table } from './table-data';

/** The three steps over a waiting room or table: create (or settings), invite, play. */
export type RoomStep = 0 | 1 | 2;

/**
 * The step of a private room: 0 while it is created, 1 while the host waits for a friend to open
 * the link, 2 once both seats are taken (the game starts as soon as both pages are there).
 */
export function roomStep(input: {
  ready: boolean;
  isHost: boolean;
  guestJoined: boolean;
}): RoomStep {
  if (!input.ready) return 0;
  return input.isHost && !input.guestJoined ? 1 : 2;
}

/** The step of a table: 0 while its settings are picked, 1 while seats are free, 2 when full. */
export function tableStep(table: Table | null): RoomStep {
  if (!table) return 0;
  return table.seats.every((seat) => seat !== null) ? 2 : 1;
}

/** "K7XQ4M" → ["K7X", "Q4M"]: two groups of three key caps, easy to read out loud. */
export function codeGroups(code: string): string[] {
  const half = Math.ceil(code.length / 2);
  return code.length > 4 ? [code.slice(0, half), code.slice(half)] : [code];
}

/** Seats taken by a player or a bot, out of all seats. */
export function seatCount(table: Table): { taken: number; total: number } {
  return {
    taken: table.seats.filter((seat) => seat !== null).length,
    total: table.seats.length,
  };
}

export type RoomErrorReason = 'full' | 'missing' | 'closed' | 'expired' | 'failed' | 'unavailable';
export type TableErrorReason = RoomErrorReason | 'started';

/** Where an error card sends the player: a new room, the lobby or the game page. */
export type ProblemAction = 'newRoom' | 'newTable' | 'lobby' | 'game';

/**
 * A room that cannot be used: a new room is the way on, except when online play is off, where
 * only the game page is left. (The header links to the game page in every state.)
 */
export function roomErrorActions(reason: RoomErrorReason): ProblemAction[] {
  return reason === 'unavailable' ? ['game'] : ['newRoom'];
}

/**
 * A table that cannot be used: a full or started table sends the player to the lobby to find
 * another one; a missing, closed or expired one (or a failed load) to a new table first. Only the
 * game page is left when online play is off.
 */
export function tableErrorActions(reason: TableErrorReason): ProblemAction[] {
  if (reason === 'unavailable') return ['game'];
  if (reason === 'full' || reason === 'started') return ['lobby', 'newTable'];
  return ['newTable', 'lobby'];
}
