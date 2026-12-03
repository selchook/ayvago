'use client';

import type { AchievementRarity } from '@ayvago/shared';
import { useTranslations } from 'next-intl';
import { useRarityText } from '@/lib/progress/rarity';
import styles from './progress.module.css';

/**
 * A badge's rarity (slice 5.41): the tier as a coloured chip and the share of players that holds
 * it. Shown only once the daily stats cover the badge.
 */
export function RarityChip({ rarity }: { rarity: AchievementRarity }) {
  const t = useTranslations('progress');
  const share = useRarityText()(rarity);
  const tier = t(`rarity.${rarity.tier}`);
  return (
    <span className={styles.rarityRow} data-tier={rarity.tier}>
      <span className="visually-hidden">{t('rarityLabel', { tier, share })}</span>
      <span className={styles.rarity} aria-hidden="true">
        {tier}
      </span>
      <span className={styles.rarityShare} aria-hidden="true">
        {share}
      </span>
    </span>
  );
}
