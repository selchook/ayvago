'use client';

import { useTranslations } from 'next-intl';
import styles from './leaderboard.module.css';

/** Gold, silver and bronze for the top three (slice 5.40). */
export function medalFor(rank: number): 'gold' | 'silver' | 'bronze' | undefined {
  return rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : undefined;
}

/** "Lv 12" next to a name; rows written before slice 5.40 carry no level and show none. */
export function LevelTag({ level }: { level: number | null }) {
  const t = useTranslations('leaderboard');
  if (level === null) return null;
  const label = t('levelLabel', { level });
  return (
    <span className={styles.level} title={label} aria-label={label} role="img">
      {t('level', { level })}
    </span>
  );
}
