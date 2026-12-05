'use client';

import { previousSeasonKey, seasonArchiveKey, type BoardDoc, type ModeId } from '@ayvago/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { firebaseEnabled, loadFirestore } from '@/lib/firebase/client';
import { formatScore, type ScoreFormat } from '@/lib/format';
import gameStyles from '@/components/game/game.module.css';
import { LeaderboardRow } from './leaderboard-panel';
import styles from './leaderboard.module.css';

/**
 * Top 10 of the season that ended most recently, from its archive document; for a mode board
 * (docs/adr/0032-mode-boards.md), that board's archive, titled with its name.
 */
export function LastSeason(props: {
  gameId: string;
  scoreFormat: ScoreFormat;
  scoreLabel: string;
  mode?: ModeId;
  /** The mode board's title in the page locale (absent for the default board). */
  modeTitle?: string | null;
}) {
  const { gameId, scoreFormat, scoreLabel, mode = null, modeTitle = null } = props;
  const t = useTranslations('leaderboard');
  const locale = useLocale();
  const [archive, setArchive] = useState<BoardDoc | null>(null);

  useEffect(() => {
    setArchive(null);
    if (!firebaseEnabled()) return;
    let cancelled = false;
    (async () => {
      const db = await loadFirestore();
      const { doc, getDoc } = await import('firebase/firestore');
      const snapshot = await getDoc(
        doc(
          db,
          'leaderboards',
          gameId,
          'seasons',
          seasonArchiveKey(previousSeasonKey(Date.now()), mode),
        ),
      );
      if (!cancelled && snapshot.exists()) setArchive(snapshot.data() as BoardDoc);
    })().catch((error) => console.warn('[leaderboard] archive unavailable', error));
    return () => {
      cancelled = true;
    };
  }, [gameId, mode]);

  if (!archive || archive.top.length === 0) return null;
  return (
    <section className={gameStyles.card} aria-labelledby="last-season-heading">
      <h2 id="last-season-heading">
        {modeTitle ? t('lastSeasonMode', { mode: modeTitle }) : t('lastSeason')}
      </h2>
      <ol className={styles.rows}>
        <li className={styles.header} aria-hidden="true">
          <span>#</span>
          <span>{t('player')}</span>
          <span>{scoreLabel}</span>
        </li>
        {archive.top.slice(0, 10).map((row, index) => (
          <LeaderboardRow
            key={row.uid}
            row={row}
            rank={index + 1}
            own={false}
            score={formatScore(row.score, scoreFormat, locale)}
          />
        ))}
      </ol>
    </section>
  );
}
