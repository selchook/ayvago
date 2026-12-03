'use client';

import {
  ACHIEVEMENTS,
  achievementRarity,
  type AchievementContext,
  type AchievementStats,
  type ProgressSummary,
} from '@ayvago/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { badgeGroups } from '@/lib/progress/badges';
import { AchievementIcon } from './achievement-icon';
import { RarityChip } from './rarity-chip';
import profileStyles from './profile.module.css';
import styles from './progress.module.css';

/**
 * The profile's "Progress and badges" section (docs/adr/0016-achievements-and-xp.md): the counters
 * behind the level and every achievement as a badge, grouped, with its rarity (slice 5.41). The
 * level and XP bar sit in the profile's hero since slice 5.45. `summary` is null while it loads.
 */
export function ProgressSection({
  summary,
  stats,
  context,
}: {
  summary: ProgressSummary | null;
  stats: AchievementStats | null;
  context: AchievementContext;
}) {
  const t = useTranslations('progress');
  // Badges earned in the last week are marked; the clock is read once per visit.
  const [now] = useState(() => Date.now());
  return (
    <section
      id="progress"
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
  const number = new Intl.NumberFormat(locale);
  const unlockedCount = ACHIEVEMENTS.filter((a) => a.id in summary.achievements).length;
  const playedCategories = context.categories.filter((c) => summary.categories.includes(c)).length;

  // Runs, games, badges and play time lead the hero; these are the rest of the counters.
  const counters: [string, string][] = [
    [
      t('statCategories'),
      t('count', { value: playedCategories, target: context.categories.length }),
    ],
    [t('statBests'), number.format(summary.bests)],
  ];

  return (
    <>
      <div className={styles.progressIntro}>
        <dl className={styles.stats}>
          {counters.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className={profileStyles.muted}>{t('howTo')}</p>
      </div>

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
  // Slice 5.45: at first each group shows its earned badges and the next one to earn; the rest
  // open with "Show all badges" (they stay in the page, hidden, so find-in-page still works).
  const [all, setAll] = useState(false);
  const groups = badgeGroups(summary, context, now);
  const folded = groups.reduce(
    (sum, { unlocked, badges }) => sum + Math.max(0, badges.length - unlocked - 1),
    0,
  );
  return (
    <>
      <div
        className={styles.badgeGroups}
        id="badge-groups"
        data-testid="badges"
        data-all={all || undefined}
      >
        {groups.map(({ group, unlocked, badges }) => (
          <section key={group} className={styles.badgeGroup} aria-labelledby={`badges-${group}`}>
            <h4 id={`badges-${group}`} className={styles.groupTitle}>
              <span>{t(`groups.${group}`)}</span>
              <span className={styles.groupCount}>
                {t('count', { value: unlocked, target: badges.length })}
              </span>
            </h4>
            <ul className={styles.badges}>
              {badges.map(({ achievement, value, target, unlockedAt, recent }, index) => {
                const rarity = achievementRarity(stats, achievement.id);
                return (
                  <li
                    key={achievement.id}
                    hidden={!all && index > unlocked}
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
      {folded > 0 ? (
        <button
          type="button"
          className={styles.moreBadges}
          aria-expanded={all}
          aria-controls="badge-groups"
          onClick={() => setAll((value) => !value)}
        >
          {all ? t('showFewerBadges') : t('showAllBadges', { count: ACHIEVEMENTS.length })}
        </button>
      ) : null}
    </>
  );
}
