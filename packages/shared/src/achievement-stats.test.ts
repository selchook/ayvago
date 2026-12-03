import { describe, expect, it } from 'vitest';
import {
  achievementRarity,
  countAchievementHolders,
  rarityTier,
  readAchievementStats,
} from './achievement-stats';
import { ACHIEVEMENT_IDS } from './achievements';

describe('rarityTier', () => {
  it('splits shares at 2%, 8% and 25%', () => {
    expect(rarityTier(0)).toBe('legendary');
    expect(rarityTier(0.0199)).toBe('legendary');
    expect(rarityTier(0.02)).toBe('epic');
    expect(rarityTier(0.0799)).toBe('epic');
    expect(rarityTier(0.08)).toBe('rare');
    expect(rarityTier(0.2499)).toBe('rare');
    expect(rarityTier(0.25)).toBe('common');
    expect(rarityTier(1)).toBe('common');
  });

  it('reads nonsense as nobody', () => {
    expect(rarityTier(Number.NaN)).toBe('legendary');
    expect(rarityTier(-1)).toBe('legendary');
  });
});

describe('countAchievementHolders', () => {
  it('counts players with a run and the holders among them', () => {
    const result = countAchievementHolders([
      { runs: 3, achievements: { 'first-run': 1, 'runs-25': 2 } },
      { runs: 1, achievements: { 'first-run': 1, 'from-the-future': 5 } },
      // No run yet: neither a player nor a holder.
      { runs: 0, achievements: { 'first-run': 1 } },
    ]);
    expect(result.players).toBe(2);
    expect(result.counts['first-run']).toBe(2);
    expect(result.counts['runs-25']).toBe(1);
    expect(result.counts.champion).toBe(0);
    expect(Object.keys(result.counts)).toEqual([...ACHIEVEMENT_IDS]);
  });

  it('counts nobody from nothing', () => {
    expect(countAchievementHolders([]).players).toBe(0);
  });
});

describe('readAchievementStats', () => {
  it('reads the document the job writes', () => {
    expect(
      readAchievementStats({
        players: 200,
        counts: { 'first-run': 200, champion: 3, nope: 4, 'runs-25': 900 },
        updatedAt: { toMillis: () => 1234 },
      }),
    ).toEqual({
      players: 200,
      counts: { 'first-run': 200, champion: 3, 'runs-25': 200 },
      updatedAt: 1234,
    });
  });

  it('is null before the first run or without players', () => {
    expect(readAchievementStats(undefined)).toBeNull();
    expect(readAchievementStats({ players: 0, counts: {} })).toBeNull();
    expect(readAchievementStats({ counts: { 'first-run': 1 } })).toBeNull();
  });
});

describe('achievementRarity', () => {
  const stats = readAchievementStats({
    players: 400,
    counts: { 'first-run': 400, 'runs-25': 100, 'runs-100': 16, 'runs-500': 2, champion: 0 },
  });

  it('turns counts into a share, a tier and a whole percentage', () => {
    expect(achievementRarity(stats, 'first-run')).toEqual({
      holders: 400,
      share: 1,
      tier: 'common',
      display: { kind: 'percent', value: 100 },
    });
    expect(achievementRarity(stats, 'runs-25')).toMatchObject({
      tier: 'common',
      display: { kind: 'percent', value: 25 },
    });
    expect(achievementRarity(stats, 'runs-100')).toMatchObject({
      tier: 'epic',
      display: { kind: 'percent', value: 4 },
    });
    expect(achievementRarity(stats, 'runs-500')).toMatchObject({
      tier: 'legendary',
      display: { kind: 'under' },
    });
    expect(achievementRarity(stats, 'champion')).toMatchObject({
      tier: 'legendary',
      display: { kind: 'none' },
    });
  });

  it('rounds the percentage down, so it agrees with the tier', () => {
    const few = readAchievementStats({ players: 1250, counts: { champion: 20, 'top-10': 99 } });
    expect(achievementRarity(few, 'champion')).toMatchObject({
      tier: 'legendary',
      display: { kind: 'percent', value: 1 },
    });
    expect(achievementRarity(few, 'top-10')).toMatchObject({
      tier: 'epic',
      display: { kind: 'percent', value: 7 },
    });
  });

  it('hides the rarity before the job counted the badge', () => {
    expect(achievementRarity(null, 'first-run')).toBeNull();
    expect(achievementRarity(stats, 'level-50')).toBeNull();
  });
});
