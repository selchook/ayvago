import { gameModes, pickLocalized, type Locale, type ModeBoard, type ModeId } from '@ayvago/shared';

// Mode boards on the page (docs/adr/0032-mode-boards.md): a game may list 2 to 4 boards in its
// manifest, the first its default board. Pure helpers; the Firestore keys are in @ayvago/shared.

/** One board as the leaderboard views show it: its id, its title in the page locale, its mode. */
export type BoardChoice = { id: string; title: string; mode: ModeId };

/** The game's boards in order, titles in `locale`; empty for a game with one board. */
export function boardChoices(
  boards: readonly ModeBoard[] | undefined,
  locale: Locale,
): BoardChoice[] {
  if (!boards || boards.length < 2) return [];
  const modes = gameModes(boards);
  return boards.map((board, i) => ({
    id: board.id,
    title: pickLocalized(board.title, locale),
    mode: modes[i] ?? null,
  }));
}

/** The title of a mode board, or null for the default board and games without boards. */
export function modeTitle(choices: readonly BoardChoice[], mode: ModeId): string | null {
  return mode === null ? null : (choices.find((choice) => choice.mode === mode)?.title ?? null);
}

/**
 * Fired on window to show a board in the game page's leaderboard panel: the game asked for the
 * leaderboard (GHA_OPEN_LEADERBOARD) after a run on that board.
 */
export const SHOW_BOARD_EVENT = 'ayvago:show-board';

export type ShowBoardDetail = { gameId: string; board: ModeId };
