'use client';

import {
  achievementRarity,
  findAchievement,
  type AchievementId,
  type AchievementStats,
} from '@ayvago/shared';
import { useTranslations } from 'next-intl';
import { AchievementIcon } from './achievement-icon';
import { RarityChip } from './rarity-chip';
import styles from './progress.module.css';

/**
 * The new-badge moment after a run (slice 5.41): the badge's icon, name and rarity on a card at
 * the top of the stage. `stats` null leaves the rarity out.
 */
export function BadgeCard({ id, stats }: { id: AchievementId; stats: AchievementStats | null }) {
  const t = useTranslations('progress');
  const ta = useTranslations('achievements');
  const achievement = findAchievement(id);
  const rarity = achievementRarity(stats, id);
  return (
    <li
      className={styles.badgeCard}
      data-kind="achievement"
      data-tier={rarity?.tier}
      data-achievement={id}
    >
      <span className={styles.badgeCardIcon}>
        <AchievementIcon icon={achievement?.icon ?? 'trophy'} size={30} />
      </span>
      <span className={styles.badgeCardText}>
        <span className={styles.badgeCardKicker}>{t('newBadge')}</span>
        <strong className={styles.badgeCardName}>{ta(`${id}.name`)}</strong>
        {rarity ? <RarityChip rarity={rarity} /> : null}
      </span>
    </li>
  );
}
