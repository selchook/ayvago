import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import {
  BOARD_KEYS,
  boardDocKey,
  isBetterScore,
  periodKey,
  seasonArchiveKey,
  upsertRow,
  type BoardKey,
  type BoardRow,
  type ModeId,
} from '../../../packages/shared/src/leaderboard';
import { readCharacterId } from '../../../packages/shared/src/characters';
import type { ScoreOrder } from '../../../packages/shared/src/library';
import { levelForXp } from '../../../packages/shared/src/progress';
import { db } from './admin';
import { leaderboardGames, type LeaderboardGame } from './games';

// Board documents and entries (docs/specs/leaderboards.md §9):
//   leaderboards/{gameId}/boards/{season|all}              { periodKey, order, top[100], updatedAt }
//   leaderboards/{gameId}/boards/{season|all}/entries/{uid} { score, achievedAt, periodKey, continued, sessionId }
//   leaderboards/{gameId}/seasons/{seasonKey}               { periodKey, order, top, closedAt }
// Entries only ever hold accepted scores; flagged scores wait in scoreFlags/ for review. Practice
// runs (difficulty Easy, docs/adr/0018-difficulty-easy-is-practice.md) never reach a board, so
// boards and the server best they hold (GHA_START `best`, protocol 2.4) are Normal-only.
//
// Mode boards (docs/adr/0032-mode-boards.md): a game with `boards` keeps the documents above for
// its default board (mode null); every other board `m` has the same layout under its own keys,
// leaderboards/{gameId}/boards/{season_m|all_m}(/entries/{uid}) and seasons/{seasonKey_m}.

export const boardRef = (gameId: string, board: BoardKey, mode: ModeId = null) =>
  db().doc(`leaderboards/${gameId}/boards/${boardDocKey(board, mode)}`);
export const entryRef = (gameId: string, board: BoardKey, uid: string, mode: ModeId = null) =>
  db().doc(`leaderboards/${gameId}/boards/${boardDocKey(board, mode)}/entries/${uid}`);
const archiveRef = (gameId: string, season: string, mode: ModeId) =>
  db().doc(`leaderboards/${gameId}/seasons/${seasonArchiveKey(season, mode)}`);

type Entry = { score: number; achievedAt: Timestamp; periodKey: string };

/**
 * The public part of a profile shown on boards. Since slice 5.40 it carries the level (from the
 * profile's server-written `xp`) and the chosen character: board rows are the only place where
 * they are public, `users/{uid}` stays owner-only (docs/adr/0013-player-characters.md, amendment).
 */
export type PlayerCard = Pick<BoardRow, 'username' | 'avatarId' | 'isGuest'> & {
  level: number;
  characterId: BoardRow['characterId'];
};

export function playerCard(data: FirebaseFirestore.DocumentData | undefined): PlayerCard {
  return {
    username: typeof data?.username === 'string' ? data.username : '?',
    avatarId: typeof data?.avatarId === 'string' ? data.avatarId : null,
    isGuest: data?.isGuest === true,
    level: levelForXp(typeof data?.xp === 'number' ? data.xp : 0),
    characterId: readCharacterId(data?.characterId),
  };
}

function rows(data: FirebaseFirestore.DocumentData | undefined): BoardRow[] {
  return Array.isArray(data?.top) ? (data.top as BoardRow[]) : [];
}

export type BoardOutcome = {
  board: BoardKey;
  improved: boolean;
  best: number;
  /** The player's previous best in this period, if any. */
  previous: number | null;
  achievedAt: number;
  /** The player's place in the board's cached top list before and after the score (null: absent). */
  previousPlace: number | null;
  place: number | null;
};

/**
 * Extra work inside the score transaction (progress, docs/adr/0016-achievements-and-xp.md): it
 * does its reads when called, then returns the step that writes once the outcomes are known.
 */
export type ScoreHook = (
  tx: FirebaseFirestore.Transaction,
) => Promise<(outcomes: BoardOutcome[]) => void>;

const placeOf = (top: BoardRow[], uid: string) => {
  const index = top.findIndex((row) => row.uid === uid);
  return index < 0 ? null : index + 1;
};

/**
 * Writes an accepted score: for each board, the player's entry and the cached top list change
 * only when the score beats their best in the current period. A season board still holding last
 * week's list is archived and reset here, so it never depends on the weekly job having run.
 */
export async function applyScore(options: {
  game: LeaderboardGame;
  uid: string;
  score: number;
  continued: boolean;
  sessionId: string;
  now: number;
  /** When the score was reached; defaults to `now` (an approved flag keeps its original time). */
  achievedAt?: number;
  /** Boards to write; defaults to both. */
  boards?: readonly BoardKey[];
  /** The mode board (resolveModeBoard); null or absent: the game's default board. */
  mode?: ModeId;
  /** Runs in the same transaction (finishSession awards progress here). */
  hook?: ScoreHook;
}): Promise<BoardOutcome[]> {
  const { game, uid, score, continued, sessionId, now } = options;
  const achievedAt = options.achievedAt ?? now;
  const keys = options.boards ?? BOARD_KEYS;
  const mode = options.mode ?? null;
  const order = game.scoring.order;
  return db().runTransaction(async (tx) => {
    const profile = await tx.get(db().doc(`users/${uid}`));
    const card = playerCard(profile.data());
    const reads = await Promise.all(
      keys.map(async (board) => {
        const [boardDoc, entry] = await Promise.all([
          tx.get(boardRef(game.gameId, board, mode)),
          tx.get(entryRef(game.gameId, board, uid, mode)),
        ]);
        return { board, boardDoc, entry };
      }),
    );
    const archives = await Promise.all(
      reads.map(async ({ board, boardDoc }) => {
        const stale = staleSeason(board, boardDoc.data(), now);
        return stale
          ? { board, stale, exists: (await tx.get(archiveRef(game.gameId, stale, mode))).exists }
          : null;
      }),
    );
    const finish = options.hook ? await options.hook(tx) : null;

    const outcomes = reads.map(({ board, boardDoc, entry }, i): BoardOutcome => {
      const period = periodKey(board, now);
      const archive = archives[i];
      let top = rows(boardDoc.data());
      if (archive) {
        if (!archive.exists) {
          writeArchive(tx, game.gameId, mode, archive.stale, boardDoc.data(), order);
        }
        top = [];
      }
      const previousPlace = placeOf(top, uid);
      const old = entry.data() as Entry | undefined;
      const previous = old && old.periodKey === period ? old.score : null;
      const improved = previous === null || isBetterScore(score, previous, order);
      if (!improved) {
        if (archive) writeBoard(tx, game.gameId, mode, board, period, order, top);
        return {
          board,
          improved,
          best: previous,
          previous,
          achievedAt: old!.achievedAt.toMillis(),
          previousPlace,
          place: previousPlace,
        };
      }
      tx.set(entryRef(game.gameId, board, uid, mode), {
        score,
        achievedAt: Timestamp.fromMillis(achievedAt),
        periodKey: period,
        continued,
        sessionId,
      });
      top = upsertRow(top, { uid, ...card, score, achievedAt, continued }, order);
      writeBoard(tx, game.gameId, mode, board, period, order, top);
      return {
        board,
        improved,
        best: score,
        previous,
        achievedAt,
        previousPlace,
        place: placeOf(top, uid),
      };
    });
    finish?.(outcomes);
    return outcomes;
  });
}

function staleSeason(
  board: BoardKey,
  data: FirebaseFirestore.DocumentData | undefined,
  now: number,
): string | null {
  if (board !== 'season' || typeof data?.periodKey !== 'string') return null;
  return data.periodKey === periodKey('season', now) ? null : data.periodKey;
}

function writeBoard(
  tx: FirebaseFirestore.Transaction,
  gameId: string,
  mode: ModeId,
  board: BoardKey,
  period: string,
  order: ScoreOrder,
  top: BoardRow[],
) {
  tx.set(boardRef(gameId, board, mode), {
    periodKey: period,
    order,
    top,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

function writeArchive(
  tx: FirebaseFirestore.Transaction,
  gameId: string,
  mode: ModeId,
  season: string,
  data: FirebaseFirestore.DocumentData | undefined,
  order: ScoreOrder,
) {
  tx.set(archiveRef(gameId, season, mode), {
    periodKey: season,
    order,
    top: rows(data),
    closedAt: FieldValue.serverTimestamp(),
  });
}

/**
 * 1-based rank of a score among the period's entries: players with a better score, plus players
 * with the same score reached earlier, plus one. Uses count() queries (composite indexes in
 * firestore.indexes.json; they cover every board's `entries`, mode boards included).
 */
export async function rankOf(
  gameId: string,
  board: BoardKey,
  order: ScoreOrder,
  score: number,
  achievedAt: number,
  now = Date.now(),
  mode: ModeId = null,
): Promise<number> {
  const entries = db()
    .collection(`leaderboards/${gameId}/boards/${boardDocKey(board, mode)}/entries`)
    .where('periodKey', '==', periodKey(board, now));
  const [better, tied] = await Promise.all([
    entries
      .where('score', order === 'desc' ? '>' : '<', score)
      .count()
      .get(),
    entries
      .where('score', '==', score)
      .where('achievedAt', '<', Timestamp.fromMillis(achievedAt))
      .count()
      .get(),
  ]);
  return better.data().count + tied.data().count + 1;
}

/**
 * Board documents that contain a row for `uid`, found through the player's entries: every board
 * of every game, mode boards included (one batched read).
 */
async function boardsWithPlayer(
  uid: string,
): Promise<{ game: LeaderboardGame; board: BoardKey; mode: ModeId }[]> {
  const targets = leaderboardGames().flatMap((game) =>
    game.modes.flatMap((mode) =>
      BOARD_KEYS.map((board) => ({
        game,
        board,
        mode,
        ref: entryRef(game.gameId, board, uid, mode),
      })),
    ),
  );
  if (targets.length === 0) return [];
  const snapshots = await db().getAll(...targets.map((target) => target.ref));
  return targets.filter((_, i) => snapshots[i]!.exists);
}

/**
 * Keeps the player's rows in the cached top lists in step with their profile: a new username or
 * avatar is copied into every row; `null` (account deleted) removes the rows and the entries.
 */
export async function syncPlayerRows(uid: string, card: PlayerCard | null): Promise<number> {
  const boards = await boardsWithPlayer(uid);
  for (const { game, board, mode } of boards) {
    const ref = boardRef(game.gameId, board, mode);
    await db().runTransaction(async (tx) => {
      const top = rows((await tx.get(ref)).data());
      if (top.some((row) => row.uid === uid)) {
        tx.update(ref, {
          top: card
            ? top.map((row) => (row.uid === uid ? { ...row, ...card } : row))
            : top.filter((row) => row.uid !== uid),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      if (!card) tx.delete(entryRef(game.gameId, board, uid, mode));
    });
  }
  return boards.length;
}

/**
 * Copies the player's current card (name, avatar, level, character) into every board row they
 * hold, on every game. Called after a level-up (finishSession), a guest merge and a profile change
 * (syncLeaderboardProfile): a level rises at most 98 times per player, so refreshing every board
 * then stays rare and bounded, while rows on other games would otherwise keep the old level.
 */
export async function refreshPlayerRows(uid: string): Promise<number> {
  const card = playerCard((await db().doc(`users/${uid}`).get()).data());
  return syncPlayerRows(uid, card);
}

/**
 * Guest merge: the guest's best scores in the current periods move to the account when they are
 * better than the account's own. The guest's rows are removed afterwards with syncPlayerRows.
 */
export async function moveScores(guestUid: string, uid: string, now = Date.now()) {
  const boards = await boardsWithPlayer(guestUid);
  for (const { game, board, mode } of boards) {
    const order = game.scoring.order;
    const period = periodKey(board, now);
    await db().runTransaction(async (tx) => {
      const [guestEntry, entry, boardDoc, profile] = await Promise.all([
        tx.get(entryRef(game.gameId, board, guestUid, mode)),
        tx.get(entryRef(game.gameId, board, uid, mode)),
        tx.get(boardRef(game.gameId, board, mode)),
        tx.get(db().doc(`users/${uid}`)),
      ]);
      const moved = guestEntry.data() as (Entry & { continued?: boolean }) | undefined;
      if (!moved || moved.periodKey !== period || boardDoc.get('periodKey') !== period) return;
      const own = entry.data() as Entry | undefined;
      if (own && own.periodKey === period && !isBetterScore(moved.score, own.score, order)) return;
      tx.set(entry.ref, guestEntry.data()!);
      const row: BoardRow = {
        uid,
        ...playerCard(profile.data()),
        score: moved.score,
        achievedAt: moved.achievedAt.toMillis(),
        continued: moved.continued === true,
      };
      tx.update(boardDoc.ref, {
        top: upsertRow(rows(boardDoc.data()), row, order),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  }
}

/**
 * Weekly job (Monday 09:00 UTC): archives every season board still holding last week's list
 * (mode boards included), starts the new season and deletes entries from finished seasons.
 * Returns the archived count.
 */
export async function closeSeasons(now = Date.now()): Promise<number> {
  const current = periodKey('season', now);
  let archived = 0;
  for (const game of leaderboardGames()) {
    for (const mode of game.modes) {
      const ref = boardRef(game.gameId, 'season', mode);
      const closed = await db().runTransaction(async (tx) => {
        const boardDoc = await tx.get(ref);
        const stale = staleSeason('season', boardDoc.data(), now);
        if (!stale) return false;
        const archive = await tx.get(archiveRef(game.gameId, stale, mode));
        if (!archive.exists) {
          writeArchive(tx, game.gameId, mode, stale, boardDoc.data(), game.scoring.order);
        }
        writeBoard(tx, game.gameId, mode, 'season', current, game.scoring.order, []);
        return true;
      });
      if (closed) archived++;
      await deleteOldEntries(game.gameId, mode, current);
    }
  }
  return archived;
}

async function deleteOldEntries(gameId: string, mode: ModeId, current: string) {
  const old = db()
    .collection(`leaderboards/${gameId}/boards/${boardDocKey('season', mode)}/entries`)
    .where('periodKey', '<', current)
    .limit(400);
  for (;;) {
    const page = await old.get();
    if (page.empty) return;
    const batch = db().batch();
    page.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    logger.info('Deleted finished season entries', { gameId, mode, count: page.size });
  }
}
