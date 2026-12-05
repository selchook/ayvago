'use client';

import {
  rowCharacter,
  rowLevel,
  seasonEnd,
  type BoardKey,
  type BoardRow,
  type ModeId,
} from '@ayvago/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { PlayerFace } from '@/components/lobby/player-face';
import { Link } from '@/i18n/navigation';
import { useAccount, type AccountState } from '@/lib/account/store';
import { formatScore, type ScoreFormat } from '@/lib/format';
import {
  useBoard,
  usePlayerStanding,
  useSeasonCountdown,
  type BoardView,
} from '@/lib/leaderboard/board';
import { SHOW_BOARD_EVENT, type BoardChoice, type ShowBoardDetail } from '@/lib/leaderboard/boards';
import { resolveStanding, type PlayerStanding } from '@/lib/leaderboard/standing';
import { LevelTag, medalFor } from './medal';
import { Podium } from './podium';
import { StandingCard } from './standing-card';
import styles from './leaderboard.module.css';

export type LeaderboardPanelProps = {
  gameId: string;
  slug: string;
  order: 'asc' | 'desc';
  scoreFormat: ScoreFormat;
  /** The game's score label in the page locale ("Score", "Puan", …). */
  scoreLabel: string;
  /** Rows shown: 10 in the game page panel, 100 on the leaderboard page. */
  limit: number;
  /** Panel on the game page: adds a link to the full leaderboard page. */
  compact?: boolean;
  /**
   * The game's mode boards with their titles in the page locale, the default board first
   * (docs/adr/0032-mode-boards.md); absent or one entry: the game has one board.
   */
  boards?: BoardChoice[];
  /** The mode board shown, when the parent keeps it (the full page shares it with LastSeason). */
  mode?: ModeId;
  onMode?: (mode: ModeId) => void;
};

const HOUR_MS = 60 * 60 * 1000;

export function LeaderboardPanel(props: LeaderboardPanelProps) {
  const { gameId, order } = props;
  const account = useAccount();
  const [board, setBoard] = useState<BoardKey>('season');
  const [ownMode, setOwnMode] = useState<ModeId>(null);
  const mode = props.onMode ? (props.mode ?? null) : ownMode;
  const setMode = props.onMode ?? setOwnMode;
  useShowBoard(gameId, setMode);
  const view = useBoard(gameId, board, mode);
  const uid = account.status === 'signedIn' ? account.uid : null;
  const counted = usePlayerStanding(gameId, board, uid, order, mode);
  const left = useSeasonCountdown(seasonEnd);
  return (
    <LeaderboardView
      {...props}
      board={board}
      onBoard={setBoard}
      mode={mode}
      onMode={setMode}
      view={view}
      account={account}
      counted={counted}
      left={left}
    />
  );
}

/**
 * Switches to the board the game asked for (GHA_OPEN_LEADERBOARD after a run on a mode board,
 * docs/adr/0032-mode-boards.md).
 */
export function useShowBoard(gameId: string, setMode: (mode: ModeId) => void) {
  useEffect(() => {
    function onShow(event: Event) {
      const detail = (event as CustomEvent<ShowBoardDetail>).detail;
      if (detail.gameId === gameId) setMode(detail.board);
    }
    window.addEventListener(SHOW_BOARD_EVENT, onShow);
    return () => window.removeEventListener(SHOW_BOARD_EVENT, onShow);
  }, [gameId, setMode]);
}

/** The panel as drawn from its data: the hooks above feed it, and so can a fixture. */
export function LeaderboardView(
  props: LeaderboardPanelProps & {
    board: BoardKey;
    onBoard: (board: BoardKey) => void;
    mode?: ModeId;
    onMode?: (mode: ModeId) => void;
    view: BoardView;
    account: AccountState;
    /** The counted standing (usePlayerStanding). */
    counted: PlayerStanding | null | undefined;
    /** Time left in the season, ms. */
    left: number | null;
  },
) {
  const { gameId, slug, order, scoreFormat, scoreLabel, limit, compact = true } = props;
  const { board, onBoard: setBoard, view, account, counted, left } = props;
  const { boards = [], mode = null, onMode } = props;
  const t = useTranslations('leaderboard');
  const locale = useLocale();
  const uid = account.status === 'signedIn' ? account.uid : null;

  const score = (value: number) => formatScore(value, scoreFormat, locale);
  const top = view.status === 'ready' ? view.top : [];
  const rows = top.slice(0, limit);
  const profile = account.status === 'signedIn' ? account.profile : null;
  const standing = uid ? resolveStanding(top, uid, counted) : null;

  // Mode boards: one button per board, the default board (null) first.
  const modes = boards.length > 1 ? boards : [];
  const modeTitle = modes.find((choice) => choice.mode === mode)?.title;

  return (
    <div className={styles.panel} data-board={board} data-mode={mode ?? undefined}>
      {modes.length > 0 ? (
        <div className={styles.modes} role="group" aria-label={t('modes')}>
          {modes.map((choice) => (
            <button
              key={choice.id}
              type="button"
              className={styles.mode}
              aria-pressed={choice.mode === mode}
              onClick={() => onMode?.(choice.mode)}
            >
              {choice.title}
            </button>
          ))}
        </div>
      ) : null}

      <div className={styles.tabs} role="tablist" aria-label={t('boards')}>
        {(['season', 'all'] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={board === key}
            className={styles.tab}
            onClick={() => setBoard(key)}
          >
            {key === 'season' ? t('weekly') : t('allTime')}
          </button>
        ))}
      </div>

      {board === 'season' && left !== null ? (
        <p className={styles.countdown}>
          {t('endsIn', {
            days: Math.floor(left / (24 * HOUR_MS)),
            hours: Math.floor((left % (24 * HOUR_MS)) / HOUR_MS),
          })}
        </p>
      ) : null}

      {view.status === 'loading' ? (
        <p className={styles.note} role="status">
          {t('loading')}
        </p>
      ) : view.status === 'error' || view.status === 'disabled' ? (
        <p className={styles.note}>{t('unavailable')}</p>
      ) : rows.length === 0 ? (
        <p className={styles.note}>{board === 'season' ? t('emptyWeek') : t('empty')}</p>
      ) : (
        <>
          {compact ? null : <Podium rows={rows.slice(0, 3)} uid={uid} score={score} />}
          <ol
            className={styles.rows}
            aria-label={
              modeTitle
                ? t('modeBoard', {
                    mode: modeTitle,
                    board: board === 'season' ? t('weekly') : t('allTime'),
                  })
                : board === 'season'
                  ? t('weekly')
                  : t('allTime')
            }
          >
            <li className={styles.header} aria-hidden="true">
              <span>#</span>
              <span>{t('player')}</span>
              <span>{scoreLabel}</span>
            </li>
            {rows.map((row, index) => (
              <LeaderboardRow
                key={row.uid}
                row={row}
                rank={index + 1}
                own={row.uid === uid}
                score={score(row.score)}
              />
            ))}
          </ol>
        </>
      )}

      {/* Signed-out visitors and players without a score get a nudge; it would repeat the empty
          board's own line, so an empty board shows none. */}
      {top.length > 0 && account.status !== 'loading' && account.status !== 'disabled' ? (
        <StandingCard
          gameId={gameId}
          board={board}
          mode={mode}
          order={order}
          scoreFormat={scoreFormat}
          top={top}
          standing={standing}
          player={
            uid && profile
              ? {
                  uid,
                  username: profile.username,
                  avatarId: profile.avatarId,
                  characterId: profile.characterId,
                  level: profile.level,
                }
              : null
          }
        />
      ) : null}

      {account.status === 'signedIn' && account.isGuest && rows.some((row) => row.uid === uid) ? (
        <p className={styles.note}>
          {t('claimAsGuest')}{' '}
          <Link href="/profile#account" className={styles.noteLink}>
            {t('claimLink')}
          </Link>
        </p>
      ) : null}

      {compact ? (
        <Link className={styles.more} href={`/games/${slug}/leaderboard`}>
          {t('seeAll')}
        </Link>
      ) : null}
    </div>
  );
}

export function LeaderboardRow(props: {
  row: BoardRow;
  rank: number;
  own: boolean;
  score: string;
}) {
  const { row, rank, own, score } = props;
  const t = useTranslations('leaderboard');
  const continuedLabel = t('continued');
  return (
    <li className={styles.row} data-own={own || undefined} data-medal={medalFor(rank)}>
      <span className={styles.rank}>{rank}</span>
      <span className={styles.name}>
        <PlayerFace
          uid={row.uid}
          name={row.username}
          character={rowCharacter(row)}
          avatarId={row.avatarId}
          size={28}
        />
        <span className={styles.username}>{row.username}</span>
        <LevelTag level={rowLevel(row)} />
        {own ? <span className={styles.badge}>{t('you')}</span> : null}
        {/* The player's own guest status is explained below the list instead. */}
        {row.isGuest && !own ? <span className={styles.badge}>{t('guest')}</span> : null}
        {row.continued ? (
          <span className={styles.continued} title={continuedLabel} aria-label={continuedLabel}>
            ↻
          </span>
        ) : null}
      </span>
      <span className={styles.score}>{score}</span>
    </li>
  );
}
