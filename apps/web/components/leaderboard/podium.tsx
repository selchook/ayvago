'use client';

import { rowCharacter, rowLevel, type BoardRow } from '@ayvago/shared';
import { useTranslations } from 'next-intl';
import { PlayerFace } from '@/components/lobby/player-face';
import { LevelTag, medalFor } from './medal';
import styles from './leaderboard.module.css';

/**
 * The full leaderboard page's header (slice 5.40): the top three, larger, on gold, silver and
 * bronze steps in the classic order (second, first, third). The markup stays in rank order, so
 * screen readers read first to third; the list below repeats them.
 */
export function Podium(props: {
  rows: readonly BoardRow[];
  uid: string | null;
  score: (value: number) => string;
}) {
  const { rows, uid, score } = props;
  const t = useTranslations('leaderboard');
  if (rows.length === 0) return null;
  return (
    <ol className={styles.podium} aria-label={t('podium')}>
      {rows.slice(0, 3).map((row, index) => {
        const place = index + 1;
        return (
          <li
            key={row.uid}
            className={styles.place}
            data-medal={medalFor(place)}
            data-own={row.uid === uid || undefined}
          >
            <PlayerFace
              uid={row.uid}
              name={row.username}
              character={rowCharacter(row)}
              avatarId={row.avatarId}
              size={place === 1 ? 72 : 56}
            />
            <span className={styles.placeName}>{row.username}</span>
            <LevelTag level={rowLevel(row)} />
            <span className={styles.placeScore}>{score(row.score)}</span>
            <span className={styles.step} aria-hidden="true">
              {place}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
