'use client';

import {
  ACHIEVEMENT_STATS_PATH,
  readAchievementStats,
  type AchievementRarity,
  type AchievementStats,
  type RarityShare,
} from '@ayvago/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { firebaseEnabled, loadFirestore } from '@/lib/firebase/client';

// Badge rarity on the client (slice 5.41, docs/adr/0030-badge-rarity-and-backfill.md): the public
// stats/achievements document, read once per page load, and the words for a share of players.

let cached: Promise<AchievementStats | null> | null = null;

function loadStats(): Promise<AchievementStats | null> {
  if (!cached) {
    cached = Promise.all([loadFirestore(), import('firebase/firestore')])
      .then(([db, { doc, getDoc }]) => getDoc(doc(db, ACHIEVEMENT_STATS_PATH)))
      .then((snapshot) => readAchievementStats(snapshot.data()))
      .catch((error: unknown) => {
        console.warn('[progress] achievement stats not loaded', error);
        // Try again on the next page that asks.
        cached = null;
        return null;
      });
  }
  return cached;
}

/**
 * The badge rarity stats, or null while loading, before the daily job's first run, without
 * Firebase or when `enabled` is false (nothing to show them on yet). Null hides the rarity.
 */
export function useAchievementStats(enabled = true): AchievementStats | null {
  const [stats, setStats] = useState<AchievementStats | null>(null);
  useEffect(() => {
    if (!enabled || !firebaseEnabled()) return;
    let cancelled = false;
    void loadStats().then((loaded) => {
      if (!cancelled) setStats(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return stats;
}

/**
 * The values the share messages use. Turkish puts a suffix after the percentage that follows the
 * number's last spoken word, so the message picks it from the last two digits.
 */
export function shareValues(display: Extract<RarityShare, { kind: 'percent' }>) {
  return {
    share: display.value,
    ones: String(display.value % 10),
    tens: String(Math.floor(display.value / 10) % 10),
  };
}

/** "4% of players" / "Oyuncuların %4'ü", "Under 1% of players", "No player yet". */
export function useRarityText() {
  const t = useTranslations('progress');
  return (rarity: AchievementRarity) =>
    rarity.display.kind === 'percent'
      ? t('rarityShare', shareValues(rarity.display))
      : rarity.display.kind === 'under'
        ? t('rarityUnder')
        : t('rarityNone');
}
