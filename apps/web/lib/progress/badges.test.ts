import {
  ACHIEVEMENT_GROUPS,
  ACHIEVEMENTS,
  achievementContext,
  EMPTY_PROGRESS,
  type ProgressSummary,
} from '@ayvago/shared';
import { describe, expect, it } from 'vitest';
import { badgeGroups, RECENT_BADGE_MS } from './badges';

const NOW = Date.parse('2026-12-03T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const context = achievementContext([{ id: 'orbsurge', categories: ['arcade'] }]);
const summary = (overrides: Partial<ProgressSummary>): ProgressSummary => ({
  ...EMPTY_PROGRESS,
  ...overrides,
});

describe('badgeGroups', () => {
  it('lists every badge once, in the group order', () => {
    const groups = badgeGroups(EMPTY_PROGRESS, context, NOW);
    expect(groups.map((g) => g.group)).toEqual([...ACHIEVEMENT_GROUPS]);
    expect(groups.flatMap((g) => g.badges).length).toBe(ACHIEVEMENTS.length);
    expect(groups.every((g) => g.unlocked === 0)).toBe(true);
  });

  it('puts earned badges first, the most recent on top, and marks the last week as new', () => {
    const groups = badgeGroups(
      summary({
        runs: 120,
        achievements: {
          'first-run': NOW - 30 * DAY,
          'runs-25': NOW - 2 * DAY,
          'runs-100': NOW - RECENT_BADGE_MS,
        },
      }),
      context,
      NOW,
    );
    const runs = groups.find((g) => g.group === 'runs')!;
    expect(runs.unlocked).toBe(3);
    expect(runs.badges.map((b) => b.achievement.id)).toEqual([
      'runs-25',
      'runs-100',
      'first-run',
      'runs-500',
      'runs-1000',
    ]);
    expect(runs.badges.map((b) => b.recent)).toEqual([true, false, false, false, false]);
    // Locked badges keep their progress.
    expect(runs.badges[3]).toMatchObject({ value: 120, target: 500, unlockedAt: null });
  });
});
