'use client';

import {
  ACHIEVEMENTS,
  achievementRarity,
  levelProgress,
  type AchievementContext,
  type AchievementStats,
  type ProgressSummary,
} from '@ayvago/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { badgeGroups } from '@/lib/progress/badges';
import { useAchievementStats } from '@/lib/progress/rarity';
import { useProgressSummary } from '@/lib/progress/summary';
import { AchievementIcon } from './achievement-icon';
import { RarityChip } from './rarity-chip';
import { LevelChip, useLevelLabel } from './level-chip';
import profileStyles from './profile.module.css';
import styles from './progress.module.css';

/**
 * The profile's Progress section (docs/adr/0016-achievements-and-xp.md): level, XP bar, the
 * counters behind them and every achievement as a badge, grouped, with its rarity (slice 5.41).
 */
export function ProgressSection({ uid, context }: { uid: string; context: AchievementContext }) {
  const t = useTranslations('progress');
  const summary = useProgressSummary(uid);
  const stats = useAchievementStats();
  // Badges earned in the last week are marked; the clock is read once per visit.
  const [now] = useState(() => Date.now());
  return (
    <section
      className={profileStyles.card}
      aria-labelledby="progress-heading"
      data-testid="progress-section"
    >
      <h2 id="progress-heading">{t('title')}</h2>
      {summary ? (
        <ProgressBody summary={summary} context={context} stats={stats} now={now} />
      ) : (
        <p className={profileStyles.muted} role="status">
          {t('loading')}
        </p>
      )}
    </section>
  );
}

/** The section's content; `stats` null hides the rarity (before the daily job's first run). */
export function ProgressBody({
  summary,
  context,
  stats,
  now,
}: {
  summary: ProgressSummary;
  context: AchievementContext;
  stats: AchievementStats | null;
  now: number;
}) {
  const t = useTranslations('progress');
  const locale = useLocale();
  const levelLabel = useLevelLabel();
  const { level, into, needed } = levelProgress(summary.xp);
  const number = new Intl.NumberFormat(locale);
  const minutes = Math.floor(summary.playSeconds / 60);
  const unlockedCount = ACHIEVEMENTS.filter((a) => a.id in summary.achievements).length;
  const playedCategories = context.categories.filter((c) => summary.categories.includes(c)).length;

  const counters: [string, string][] = [
    [t('statRuns'), number.format(summary.runs)],
    [t('statGames'), number.format(summary.games.length)],
    [
      t('statCategories'),
      t('count', { value: playedCategories, target: context.categories.length }),
    ],
    [t('statBests'), number.format(summary.bests)],
    [
      t('statPlayTime'),
      minutes >= 60
        ? t('playHours', { hours: Math.floor(minutes / 60), minutes: minutes % 60 })
        : t('playMinutes', { minutes }),
    ],
    [t('statBadges'), t('count', { value: unlockedCount, target: ACHIEVEMENTS.length })],
  ];

  return (
    <>
      <div className={styles.levelRow}>
        <LevelChip xp={summary.xp} size={64} label={levelLabel(summary.xp)} />
        <div className={styles.levelText}>
          <strong className={styles.levelTitle}>{t('level', { level })}</strong>
          <div
            className={styles.bar}
            role="progressbar"
            aria-label={levelLabel(summary.xp)}
            aria-valuemin={0}
            aria-valuemax={needed || 1}
            aria-valuenow={needed ? into : 1}
          >
            <span style={{ width: `${needed ? (into / needed) * 100 : 100}%` }} />
          </div>
          <p className={styles.levelMeta}>
            {needed ? (
              <>
                <span>
                  {t('xpOf', { into: number.format(into), needed: number.format(needed) })}
                </span>
                <span>{t('toNext', { xp: number.format(needed - into), next: level + 1 })}</span>
              </>
            ) : (
              <span>{t('maxLevel')}</span>
            )}
            <span>{t('totalXp', { xp: number.format(summary.xp) })}</span>
          </p>
        </div>
      </div>

      <dl className={styles.stats}>
        {counters.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className={profileStyles.muted}>{t('howTo')}</p>

      <div className={styles.badgesHead}>
        <h3 id="badges-heading">{t('badgesTitle')}</h3>
        <span className={styles.badgesCount}>
          {t('badgesCount', { value: unlockedCount, target: ACHIEVEMENTS.length })}
        </span>
      </div>
      <BadgeBoard summary={summary} context={context} stats={stats} now={now} />
    </>
  );
}

function BadgeBoard({
  summary,
  context,
  stats,
  now,
}: {
  summary: ProgressSummary;
  context: AchievementContext;
  stats: AchievementStats | null;
  now: number;
}) {
  const t = useTranslations('progress');
  const ta = useTranslations('achievements');
  const locale = useLocale();
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  return (
    <div className={styles.badgeGroups} data-testid="badges">
      {badgeGroups(summary, context, now).map(({ group, unlocked, badges }) => (
        <section key={group} className={styles.badgeGroup} aria-labelledby={`badges-${group}`}>
          <h4 id={`badges-${group}`} className={styles.groupTitle}>
            <span>{t(`groups.${group}`)}</span>
            <span className={styles.groupCount}>
              {t('count', { value: unlocked, target: badges.length })}
            </span>
          </h4>
          <ul className={styles.badges}>
            {badges.map(({ achievement, value, target, unlockedAt, recent }) => {
              const rarity = achievementRarity(stats, achievement.id);
              return (
                <li
                  key={achievement.id}
                  className={styles.badge}
                  data-unlocked={unlockedAt !== null}
                  data-recent={recent}
                  data-achievement={achievement.id}
                >
                  <span className={styles.badgeIcon}>
                    <AchievementIcon icon={achievement.icon} />
                  </span>
                  <span className={styles.badgeText}>
                    <strong>
                      {ta(`${achievement.id}.name`)}
                      {recent ? <span className={styles.newTag}>{t('recent')}</span> : null}
                    </strong>
                    <span className={styles.badgeDesc}>
                      {ta(`${achievement.id}.desc`, { target })}
                    </span>
                    {unlockedAt !== null ? (
                      <span className={styles.badgeState}>
                        {t('unlockedOn', { date: date.format(unlockedAt) })}
                      </span>
                    ) : (
                      <span className={styles.badgeState}>
                        <span className="visually-hidden">{t('locked')}: </span>
                        <span className={styles.miniBar} aria-hidden="true">
                          <span style={{ width: `${(value / target) * 100}%` }} />
                        </span>
                        {t('count', { value, target })}
                      </span>
                    )}
                    {rarity ? <RarityChip rarity={rarity} /> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
