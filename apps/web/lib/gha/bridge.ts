import { isCharacterId, MODE_BOARD_ID, type CharacterId, type TableSettings } from '@ayvago/shared';
import type { ColorMode, ThemeId } from '@ayvago/themes';

// Platform side of the game SDK protocol (v1-compatible GHA_* messages, protocol 2).
// Pure functions only, so the security-relevant parts can be unit tested.

export const PROTOCOL_VERSION = 2;

/**
 * Protocol 2.6: the difficulty a run was played at. Easy runs are practice: recorded for play
 * stats and XP, never ranked (docs/adr/0018-difficulty-easy-is-practice.md).
 */
export type Difficulty = 'easy' | 'normal';

export type GameMessage =
  | { type: 'ready' }
  | { type: 'sessionStart' }
  | { type: 'loading'; progress: number }
  | { type: 'score'; score: number }
  /** `difficulty` is 'normal' unless the game said 'easy' (older games send nothing). */
  | {
      type: 'end';
      score: number | null;
      won: boolean | null;
      difficulty: Difficulty;
      continues: 0 | 1;
      /**
       * Protocol 2.9: the mode board the game named (a well-formed id, not yet checked against
       * the game's `boards`: resolveModeBoard does that). Absent: the default board.
       */
      board?: string;
    }
  | { type: 'moveOut'; data: unknown }
  | { type: 'openLeaderboard' }
  /** Protocol 2.5: the game's own sound switch, so the player's sound button can match it. */
  | { type: 'muteState'; muted: boolean }
  | { type: 'adRequest'; id: number; format: 'rewarded' | 'interstitial'; placement: string };

/** Protocol 2.3: one seat at a table game (the game plays bot seats on the host's side). */
export type SeatConfig = { name: string; character?: CharacterId; bot: boolean };

/**
 * Protocol 2.7, table games: the host's settings and the host's seat (0 unless a hand-over moved
 * it; docs/adr/0020-quick-play-settings-host-handover.md).
 */
export type TableConfig = { settings: TableSettings; hostSeat: number };

export type StartConfig = {
  mode: 'solo' | 'multiplayer';
  isHost: boolean;
  playerIndex: number;
  playerCount: number;
  /** Multiplayer only: the other player's display name. */
  peerName?: string;
  /** Protocol 2.2: the player's chosen character; absent when they have not chosen one. */
  character?: CharacterId;
  /** Protocol 2.2, multiplayer only: the other player's chosen character, when they chose one. */
  peerCharacter?: CharacterId;
  /** Protocol 2.3, table games only: every seat in order (`playerCount` entries). */
  seats?: SeatConfig[];
  /** Protocol 2.7, table games only: settings and the host's seat. */
  table?: TableConfig;
  /**
   * Protocol 2.4: the player's best score for this game on the platform's all-time board;
   * `null` when they have none yet. Absent when the platform does not know it (Firebase off,
   * a failed or slow read): the game then keeps its own stored best.
   */
  best?: number | null;
  /**
   * Protocol 2.9, games with mode boards only: the player's best on each board by board id
   * (`null`: no score there). Absent when unknown, like `best`.
   */
  bests?: Record<string, number | null>;
  theme: ThemeId;
  colorMode: ColorMode;
  tokens: Record<string, string>;
  locale: string;
  adsEnabled: boolean;
  protocol: number;
};

export type PlatformMessage =
  | { type: 'GHA_START'; config: StartConfig }
  | { type: 'GHA_PAUSE' }
  | { type: 'GHA_RESUME' }
  | { type: 'GHA_MUTE'; muted: boolean }
  | {
      type: 'GHA_THEME_CHANGE';
      theme: ThemeId;
      colorMode: ColorMode;
      tokens: Record<string, string>;
    }
  | { type: 'GHA_LOCALE_CHANGE'; locale: string }
  // Online matches (adapter 2.1): moves from another player, presence changes. Tables (2.3)
  // add the sender's or the player's seat.
  | { type: 'GHA_MOVE_IN'; data: unknown; from?: number }
  | { type: 'GHA_PEER_LEAVE'; seat?: number }
  | { type: 'GHA_PEER_JOIN'; name: string; seat?: number }
  // Protocol 2.7, tables: another player took over as host (the host's page was gone).
  | { type: 'GHA_HOST_CHANGE'; hostSeat: number }
  | { type: 'GHA_AD_RESULT'; id: number; shown: boolean; rewarded: boolean };

// Highest score accepted from a game message; larger values are treated as malformed.
const MAX_REPORTED_SCORE = 1e12;

/**
 * A message is trusted only if it comes from the game's own iframe window AND from the
 * game's registered origin. Checking only one of the two is not enough: another frame on the
 * page could share the origin, or a navigated iframe could change origin.
 */
export function isTrustedGameMessage(
  event: { origin: string; source: unknown },
  frameWindow: unknown,
  gameOrigin: string,
): boolean {
  return frameWindow != null && event.source === frameWindow && event.origin === gameOrigin;
}

export function originOf(url: string): string {
  return new URL(url).origin;
}

function scoreValue(value: unknown): number | null {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    Math.abs(value) <= MAX_REPORTED_SCORE
    ? value
    : null;
}

// Validates and normalizes a raw postMessage payload from a game. Unknown or malformed
// messages return null and are ignored.
export function parseGameMessage(data: unknown): GameMessage | null {
  if (typeof data !== 'object' || data === null) return null;
  const msg = data as Record<string, unknown>;

  switch (msg.type) {
    case 'GHA_READY':
    case 'GHA_BRIDGE_READY':
      return { type: 'ready' };
    case 'GHA_SESSION_START':
      return { type: 'sessionStart' };
    case 'GHA_LOADING': {
      const progress = typeof msg.progress === 'number' ? msg.progress : NaN;
      return Number.isFinite(progress)
        ? { type: 'loading', progress: Math.min(1, Math.max(0, progress)) }
        : null;
    }
    case 'GHA_SCORE': {
      const score = scoreValue(msg.score);
      return score === null ? null : { type: 'score', score };
    }
    case 'GHA_END':
      return {
        type: 'end',
        score: scoreValue(msg.score),
        won: typeof msg.won === 'boolean' ? msg.won : null,
        // Only an explicit 'easy' makes a run practice; a game can only lower its own rewards.
        difficulty: msg.difficulty === 'easy' ? 'easy' : 'normal',
        // One rewarded-ad continue at most (protocol 2.8); finishSession checks it again.
        continues: msg.continues === 1 ? 1 : 0,
        // The mode board (protocol 2.9); finishSession checks it against the catalog again.
        ...(typeof msg.board === 'string' && MODE_BOARD_ID.test(msg.board)
          ? { board: msg.board }
          : {}),
      };
    case 'GHA_MOVE_OUT':
      return { type: 'moveOut', data: msg.data };
    case 'GHA_OPEN_LEADERBOARD':
      return { type: 'openLeaderboard' };
    case 'GHA_MUTE_STATE':
      return typeof msg.muted === 'boolean' ? { type: 'muteState', muted: msg.muted } : null;
    case 'GHA_AD_REQUEST': {
      const { id, format, placement } = msg;
      if (typeof id !== 'number' || !Number.isInteger(id)) return null;
      if (format !== 'rewarded' && format !== 'interstitial') return null;
      return {
        type: 'adRequest',
        id,
        format,
        placement: typeof placement === 'string' ? placement : '',
      };
    }
    default:
      // GHA_SESSION_END duplicates GHA_END in the v1 SDK; GHA_GAMEPLAY_STOP and GHA_HAPPY_TIME
      // are accepted by the protocol but not used by the platform yet.
      return null;
  }
}

export type MatchSeat = {
  isHost: boolean;
  peerName: string;
  /** The other player's character as stored with their seat (null: none chosen). */
  peerCharacter?: string | null;
  /**
   * A table game (protocol 2.3): this player's seat and every seat in order. Absent for
   * two-player rooms, where the host is player 0 and the guest player 1.
   */
  table?: {
    index: number;
    seats: Array<{ name: string; character?: string | null; bot: boolean }>;
    /** Protocol 2.7: the table's settings and the host's seat when the game starts. */
    settings?: TableSettings;
    hostSeat?: number;
  };
};

export function buildStartConfig(
  options: {
    theme: ThemeId;
    colorMode: ColorMode;
    tokens: Record<string, string>;
    locale: string;
    adsEnabled: boolean;
    /** The player's chosen character (null or unknown ids are left out). */
    character?: string | null;
    /**
     * The player's server best (protocol 2.4): a number, `null` for no score yet, `undefined`
     * when unknown (left out). Non-finite numbers count as unknown.
     */
    best?: number | null;
    /** The player's best per mode board (protocol 2.9); non-finite values are left out. */
    bests?: Record<string, number | null>;
  },
  /** An online match: the seat in the room (host = player 0) and the opponent's name. */
  match?: MatchSeat,
): StartConfig {
  const { character, best, bests, ...rest } = options;
  const boardBests = Object.entries(bests ?? {}).filter(
    ([id, value]) =>
      MODE_BOARD_ID.test(id) &&
      (value === null || (typeof value === 'number' && Number.isFinite(value))),
  );
  const table = match?.table;
  // At a two-seat table (docs/adr/0026) the other seat is the opponent, as in a room: games
  // written for rooms read `peerName` and `peerCharacter`.
  const other = table?.seats.length === 2 ? table.seats[1 - table.index] : undefined;
  const peerName = match?.peerName || other?.name || '';
  const peerCharacter = match?.peerCharacter ?? (other && !other.bot ? other.character : null);
  const seat = match
    ? {
        mode: 'multiplayer' as const,
        isHost: match.isHost,
        playerIndex: table ? table.index : match.isHost ? 0 : 1,
        playerCount: table ? table.seats.length : 2,
        peerName,
        ...(isCharacterId(peerCharacter) ? { peerCharacter } : {}),
        ...(table
          ? {
              seats: table.seats.map((s): SeatConfig => ({
                name: s.name,
                bot: s.bot,
                ...(!s.bot && isCharacterId(s.character) ? { character: s.character } : {}),
              })),
              ...(table.settings
                ? {
                    table: {
                      settings: { ...table.settings },
                      hostSeat:
                        typeof table.hostSeat === 'number' &&
                        table.hostSeat >= 0 &&
                        table.hostSeat < table.seats.length
                          ? table.hostSeat
                          : 0,
                    },
                  }
                : {}),
            }
          : {}),
      }
    : { mode: 'solo' as const, isHost: true, playerIndex: 0, playerCount: 1 };
  return {
    ...seat,
    ...(isCharacterId(character) ? { character } : {}),
    ...(best === null || (typeof best === 'number' && Number.isFinite(best)) ? { best } : {}),
    ...(boardBests.length > 0 ? { bests: Object.fromEntries(boardBests) } : {}),
    protocol: PROTOCOL_VERSION,
    ...rest,
  };
}

/** Largest move a game may send (serialized JSON, characters), as in the adapter. */
export const MAX_MOVE_SIZE = 16_000;

/** A move is relayed only when it serializes to JSON within the size limit. */
export function relayableMove(data: unknown): string | null {
  try {
    const json = JSON.stringify(data);
    return json !== undefined && json.length <= MAX_MOVE_SIZE ? json : null;
  } catch {
    return null;
  }
}

/**
 * The answer to a game's GHA_AD_REQUEST. `rewarded` is true only when the ad was shown and the
 * server confirmed the reward (grantAdReward); games must carry on either way.
 */
export function adResult(
  id: number,
  answer: { shown: boolean; rewarded: boolean },
): PlatformMessage {
  return {
    type: 'GHA_AD_RESULT',
    id,
    shown: answer.shown,
    rewarded: answer.shown && answer.rewarded,
  };
}
