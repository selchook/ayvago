'use client';

import {
  boardDocKey,
  periodKey,
  type BoardDoc,
  type BoardKey,
  type BoardRow,
  type ModeId,
} from '@ayvago/shared';
import { useEffect, useState } from 'react';
import { firebaseEnabled, loadFirestore } from '@/lib/firebase/client';
import { SCORE_RECORDED_EVENT, type ScoreRecordedDetail } from './session';
import type { PlayerStanding } from './standing';

// Reading leaderboards: the board document holds the cached top 100, so a view costs one read;
// a player outside the list sees their own rank from one count query. Every hook takes the mode
// board (docs/adr/0032-mode-boards.md); null, the default, reads the game's default board.

export type BoardView =
  { status: 'disabled' | 'loading' | 'error' } | { status: 'ready'; top: BoardRow[] };

/** Live view of a board. A season board still holding last week's list shows as empty. */
export function useBoard(gameId: string, board: BoardKey, mode: ModeId = null): BoardView {
  const [view, setView] = useState<BoardView>(() =>
    firebaseEnabled() ? { status: 'loading' } : { status: 'disabled' },
  );

  useEffect(() => {
    if (!firebaseEnabled()) return;
    let unsubscribe: (() => void) | null = null;
    let cancelled = false;
    setView({ status: 'loading' });
    Promise.all([loadFirestore(), import('firebase/firestore')])
      .then(([db, { doc, onSnapshot }]) => {
        if (cancelled) return;
        unsubscribe = onSnapshot(
          doc(db, 'leaderboards', gameId, 'boards', boardDocKey(board, mode)),
          (snapshot) => {
            const data = snapshot.data() as BoardDoc | undefined;
            const current = data && data.periodKey === periodKey(board, Date.now());
            setView({ status: 'ready', top: current ? data.top : [] });
          },
          (error) => {
            console.warn('[leaderboard] board unavailable', error);
            setView({ status: 'error' });
          },
        );
      })
      .catch(() => setView({ status: 'error' }));
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [gameId, board, mode]);

  return view;
}

/**
 * The signed-in player's rank and best score on a board in the current period: `undefined` while
 * it loads, null when they have no score there (or nobody is signed in). Refreshes after the
 * player records a new score in this game.
 */
export function usePlayerStanding(
  gameId: string,
  board: BoardKey,
  uid: string | null,
  order: 'asc' | 'desc',
  mode: ModeId = null,
): PlayerStanding | null | undefined {
  const [standing, setStanding] = useState<PlayerStanding | null | undefined>(undefined);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    function onRecorded(event: Event) {
      if ((event as CustomEvent<ScoreRecordedDetail>).detail.gameId === gameId) {
        setVersion((v) => v + 1);
      }
    }
    window.addEventListener(SCORE_RECORDED_EVENT, onRecorded);
    return () => window.removeEventListener(SCORE_RECORDED_EVENT, onRecorded);
  }, [gameId]);

  useEffect(() => {
    if (!uid || !firebaseEnabled()) {
      setStanding(null);
      return;
    }
    setStanding(undefined);
    let cancelled = false;
    (async () => {
      const db = await loadFirestore();
      const { collection, doc, getCountFromServer, getDoc, query, where } =
        await import('firebase/firestore');
      const key = boardDocKey(board, mode);
      const entry = await getDoc(doc(db, 'leaderboards', gameId, 'boards', key, 'entries', uid));
      const data = entry.data() as
        | {
            score: number;
            achievedAt: { toMillis(): number };
            periodKey: string;
            continued?: boolean;
          }
        | undefined;
      const period = periodKey(board, Date.now());
      if (!data || data.periodKey !== period) {
        if (!cancelled) setStanding(null);
        return;
      }
      const entries = collection(db, 'leaderboards', gameId, 'boards', key, 'entries');
      const inPeriod = where('periodKey', '==', period);
      const [better, tied] = await Promise.all([
        getCountFromServer(
          query(entries, inPeriod, where('score', order === 'desc' ? '>' : '<', data.score)),
        ),
        getCountFromServer(
          query(
            entries,
            inPeriod,
            where('score', '==', data.score),
            where('achievedAt', '<', data.achievedAt),
          ),
        ),
      ]);
      if (cancelled) return;
      setStanding({
        rank: better.data().count + tied.data().count + 1,
        score: data.score,
        continued: data.continued === true,
        tiedAbove: tied.data().count,
      });
    })().catch((error) => {
      console.warn('[leaderboard] rank unavailable', error);
      if (!cancelled) setStanding(null);
    });
    return () => {
      cancelled = true;
    };
  }, [gameId, board, mode, uid, order, version]);

  return standing;
}

/**
 * The nearest better score than `score` in the board's current period: one query for a player
 * whose next rank up lies beyond the cached top list (slice 5.40). Null until known, or when
 * `enabled` is false or the query fails (the card then leaves the gap out).
 */
export function useScoreAbove(
  gameId: string,
  board: BoardKey,
  score: number | null,
  order: 'asc' | 'desc',
  enabled: boolean,
  mode: ModeId = null,
): number | null {
  const [above, setAbove] = useState<number | null>(null);

  useEffect(() => {
    setAbove(null);
    if (!enabled || score === null || !firebaseEnabled()) return;
    let cancelled = false;
    (async () => {
      const db = await loadFirestore();
      const { collection, getDocs, limit, orderBy, query, where } =
        await import('firebase/firestore');
      const key = boardDocKey(board, mode);
      const entries = collection(db, 'leaderboards', gameId, 'boards', key, 'entries');
      // Index: periodKey + score, ascending and descending (firebase/firestore.indexes.json).
      const snapshot = await getDocs(
        query(
          entries,
          where('periodKey', '==', periodKey(board, Date.now())),
          where('score', order === 'desc' ? '>' : '<', score),
          orderBy('score', order === 'desc' ? 'asc' : 'desc'),
          limit(1),
        ),
      );
      const value = snapshot.docs[0]?.get('score');
      if (!cancelled && typeof value === 'number') setAbove(value);
    })().catch((error) => console.warn('[leaderboard] next rank unavailable', error));
    return () => {
      cancelled = true;
    };
  }, [gameId, board, mode, score, order, enabled]);

  return above;
}

/** Time left in the current weekly season, refreshed every minute. */
export function useSeasonCountdown(end: (now: number) => number): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, end(Date.now()) - Date.now()));
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, [end]);
  return left;
}
