import {
  ACHIEVEMENT_GROUPS,
  ACHIEVEMENTS,
  achievementProgress,
  type Achievement,
  type AchievementContext,
  type AchievementGroup,
  type ProgressSummary,
} from '@ayvago/shared';

// The profile's badge list (slice 5.41): one section per achievement group, earned badges first
// (the most recent on top), then the locked ones in catalog order with their progress.

/** A badge earned this recently is marked "New" on the profile. */
export const RECENT_BADGE_MS = 7 * 24 * 60 * 60 * 1000;

export type BadgeView = {
  achievement: Achievement;
  value: number;
  target: number;
  unlockedAt: number | null;
  recent: boolean;
};

export type BadgeGroupView = {
  group: AchievementGroup;
  unlocked: number;
  badges: BadgeView[];
};

export function badgeGroups(
  summary: ProgressSummary,
  context: AchievementContext,
  now: number,
): BadgeGroupView[] {
  const views: BadgeView[] = ACHIEVEMENTS.map((achievement) => {
    const progress = achievementProgress(achievement, summary, context);
    return {
      achievement,
      ...progress,
      recent: progress.unlockedAt !== null && now - progress.unlockedAt < RECENT_BADGE_MS,
    };
  });
  return ACHIEVEMENT_GROUPS.map((group) => {
    const inGroup = views.filter((view) => view.achievement.group === group);
    const earned = inGroup
      .filter((view) => view.unlockedAt !== null)
      .sort((a, b) => b.unlockedAt! - a.unlockedAt!);
    const locked = inGroup.filter((view) => view.unlockedAt === null);
    return { group, unlocked: earned.length, badges: [...earned, ...locked] };
  }).filter((group) => group.badges.length > 0);
}
