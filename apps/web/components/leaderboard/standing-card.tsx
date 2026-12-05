'use client';

import {
  readCharacterId,
  type BoardKey,
  type BoardRow,
  type CharacterId,
  type ModeId,
} from '@ayvago/shared';
import { useLocale, useTranslations } from 'next-intl';
import { PlayerFace } from '@/components/lobby/player-face';
import { formatScore, type ScoreFormat } from '@/lib/format';
import { useScoreAbove } from '@/lib/leaderboard/board';
import { nextRank, type PlayerStanding } from '@/lib/leaderboard/standing';
import { LevelTag, medalFor } from './medal';
import styles from './leaderboard.module.css';

export type StandingPlayer = {
  uid: string;
  username: string;
  avatarId: string | null;
  characterId: CharacterId | null;
  level: number;
};

/**
 * "Your standing" under a board (slice 5.40): the player's rank, best score and the gap to the
 * next rank up, or a nudge to play when they have no score there yet. Nothing while it loads.
 */
export function StandingCard(props: {
  gameId: string;
  board: BoardKey;
  /** The mode board (docs/adr/0032-mode-boards.md); null or absent: the default board. */
  mode?: ModeId;
  order: 'asc' | 'desc';
  scoreFormat: ScoreFormat;
  top: readonly BoardRow[];
  /** `undefined` while loading, null without a score (or signed out). */
  standing: PlayerStanding | null | undefined;
  /** The signed-in player's own card, from their profile (fresher than any row). */
  player: StandingPlayer | null;
}) {
  const { gameId, board, mode = null, order, scoreFormat, top, standing, player } = props;
  const t = useTranslations('leaderboard.standing');
  const locale = useLocale();
  const first = standing ? nextRank(top, standing, order) : null;
  // One extra query only when the player above is beyond the cached top list.
  const above = useScoreAbove(
    gameId,
    board,
    standing?.score ?? null,
    order,
    first?.kind === 'unknown',
    mode,
  );

  if (standing === undefined) return null;
  if (standing === null || !player) {
    return (
      <p className={styles.standing} data-nudge>
        {board === 'season' ? t('nudgeWeek') : t('nudge')}
      </p>
    );
  }

  const next = first?.kind === 'unknown' ? nextRank(top, standing, order, above) : first;
  const format = (value: number) => formatScore(value, scoreFormat, locale);
  let line: string | null = null;
  if (next?.kind === 'first') line = t('first');
  if (next?.kind === 'gap') {
    if (scoreFormat === 'number' && order === 'desc') {
      line = t('gapPoints', { count: next.gap, rank: next.rank });
    } else {
      const key = order === 'desc' ? 'gapMore' : scoreFormat === 'time' ? 'gapFaster' : 'gapLower';
      line = t(key, { gap: format(next.gap), rank: next.rank });
    }
  }

  return (
    <section
      className={styles.standing}
      aria-label={t('title')}
      data-medal={medalFor(standing.rank)}
    >
      <span className={styles.standingRank}>
        <span className={styles.standingCaption}>{t('rank')}</span>
        <strong>#{standing.rank}</strong>
      </span>
      <span className={styles.standingBody}>
        <span className={styles.name}>
          <PlayerFace
            uid={player.uid}
            name={player.username}
            character={readCharacterId(player.characterId)}
            avatarId={player.avatarId}
            size={32}
          />
          <span className={styles.username}>{player.username}</span>
          <LevelTag level={player.level} />
        </span>
        <span className={styles.standingBest}>{t('best', { score: format(standing.score) })}</span>
        {line ? <span className={styles.standingNext}>{line}</span> : null}
      </span>
    </section>
  );
}
