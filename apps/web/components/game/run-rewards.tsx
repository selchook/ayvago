'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { progressNotes, type ProgressNote, type RunProgress } from '@/lib/progress/notes';
import { useAchievementStats } from '@/lib/progress/rarity';
import { BadgeCard } from '../account/badge-card';
import styles from '../account/progress.module.css';

/** How long each note stays; notes take turns so only one strip of the stage is covered. */
const NOTE_MS = 1800;
/** A new badge is the big moment of a run: its card stays longer. */
const BADGE_MS = 3200;
const FADE_MS = 300;

const noteMs = (note: ProgressNote) => (note.kind === 'achievement' ? BADGE_MS : NOTE_MS);

/**
 * What a finished run earned ("+35 XP", "Level 5!", then a card for each new badge with its icon,
 * name and rarity), shown one after another at the top edge of the stage. It never takes clicks,
 * so the game's own result screen stays usable underneath (docs/adr/0016-achievements-and-xp.md,
 * slice 5.41).
 */
export function RunRewards({ progress }: { progress: RunProgress | null }) {
  const t = useTranslations('progress');
  const [shown, setShown] = useState<{ note: ProgressNote; leaving: boolean } | null>(null);
  // The rarity stats are fetched only when the run unlocked a badge.
  const stats = useAchievementStats((progress?.unlocked.length ?? 0) > 0);

  useEffect(() => {
    const notes = progressNotes(progress ?? undefined);
    setShown(null);
    const timers: number[] = [];
    let start = 0;
    for (const note of notes) {
      const end = start + noteMs(note);
      timers.push(
        window.setTimeout(() => setShown({ note, leaving: false }), start),
        window.setTimeout(() => setShown({ note, leaving: true }), end - FADE_MS),
      );
      start = end;
    }
    timers.push(window.setTimeout(() => setShown(null), start));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [progress]);

  const note = shown?.note;
  return (
    <ul
      className={styles.toasts}
      aria-live="polite"
      aria-label={t('toasts')}
      data-leaving={shown?.leaving ?? false}
      data-testid="run-rewards"
    >
      {note?.kind === 'xp' ? (
        <li key="xp" className={styles.toast} data-kind="xp">
          {t('toastXp', { xp: note.xp })}
        </li>
      ) : note?.kind === 'level' ? (
        <li key="level" className={styles.toast} data-kind="level">
          {t('toastLevel', { level: note.level })}
        </li>
      ) : note?.kind === 'achievement' ? (
        <BadgeCard key={note.id} id={note.id} stats={stats} />
      ) : null}
    </ul>
  );
}
