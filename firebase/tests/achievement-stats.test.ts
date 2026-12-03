import { Timestamp } from 'firebase/firestore';
import { xpForLevel } from '@ayvago/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { computeAchievementStats } from '../functions/src/achievement-stats';
import { guest, play, read, seedProfile, useEmulators, write } from './helpers';

// Badge rarity and the badge backfill (slice 5.41, docs/adr/0030-badge-rarity-and-backfill.md):
// computeAchievementStats runs in this process with the Admin SDK against the emulator, as the
// daily schedule runs it in production.

useEmulators();

beforeAll(() => {
  // Lets the functions code called in this process see the emulator-only fixture game.
  process.env.FUNCTIONS_EMULATOR = 'true';
});

const NOW = Date.parse('2026-12-03T01:30:00Z');
const PROGRESS = (uid: string) => `users/${uid}/progress/summary`;
const at = Timestamp.fromMillis(Date.parse('2026-11-10T12:00:00Z'));
const LAUNCH_RUN_BADGES = { 'first-run': at, 'runs-25': at, 'runs-100': at, 'runs-500': at };

/** A summary from before slice 5.41: 1,200 runs and level 12, none of the new badges. */
async function seedVeteran(uid: string) {
  await seedProfile(uid, { isGuest: false, xp: xpForLevel(12) + 40, level: 12 });
  await write(PROGRESS(uid), {
    xp: xpForLevel(12) + 40,
    level: 12,
    runs: 1200,
    games: [],
    categories: [],
    bests: 0,
    playSeconds: 1800,
    top10: false,
    champion: false,
    achievements: LAUNCH_RUN_BADGES,
    xpDay: '2026-11-10',
    xpToday: 0,
    xpGameToday: {},
  });
}

describe('computeAchievementStats', () => {
  it('counts holders over players with a run and writes the public stats document', async () => {
    const player = await guest();
    await play(player, 500);
    await seedVeteran('veteran');
    // A summary without a run is not a player, and documents elsewhere named "progress" are skipped.
    await write(PROGRESS('idle'), { xp: 0, runs: 0, achievements: { 'first-run': at } });
    await write('games/x/progress/summary', { runs: 5, achievements: { champion: at } });

    const result = await computeAchievementStats(NOW);
    expect(result).toEqual({ players: 2, backfilledPlayers: 1, backfilledBadges: 2 });

    const stats = await read('stats/achievements');
    expect(stats?.players).toBe(2);
    const counts = stats?.counts as Record<string, number>;
    expect(counts['first-run']).toBe(2);
    expect(counts['runs-500']).toBe(1);
    expect(counts['runs-1000']).toBe(1);
    expect(counts['level-10']).toBe(1);
    expect(counts.champion).toBe(1);
    expect(counts['level-50']).toBe(0);
    expect((stats?.updatedAt as Timestamp).toMillis()).toBe(NOW);
  });

  it('grants badges a summary already meets, with their XP, on the summary and the profile', async () => {
    await seedVeteran('veteran');
    await computeAchievementStats(NOW);

    const summary = await read(PROGRESS('veteran'));
    const achievements = summary?.achievements as Record<string, Timestamp>;
    expect(achievements['runs-1000']?.toMillis()).toBe(NOW);
    expect(achievements['level-10']?.toMillis()).toBe(NOW);
    // Earlier unlocks keep their time; the counters are untouched.
    expect(achievements['first-run']?.toMillis()).toBe(at.toMillis());
    expect(summary).toMatchObject({ xp: xpForLevel(12) + 100, level: 12, runs: 1200 });
    expect(await read('users/veteran')).toMatchObject({ xp: xpForLevel(12) + 100, level: 12 });

    // Nothing is left to grant the next day.
    expect(await computeAchievementStats(NOW + 86_400_000)).toEqual({
      players: 1,
      backfilledPlayers: 0,
      backfilledBadges: 0,
    });
    expect((await read(PROGRESS('veteran')))?.xp).toBe(xpForLevel(12) + 100);
  });

  it('writes zero counts for everything when nobody has played', async () => {
    await computeAchievementStats(NOW);
    const stats = await read('stats/achievements');
    expect(stats?.players).toBe(0);
    expect((stats?.counts as Record<string, number>)['first-run']).toBe(0);
  });
});

describe('new badges after a run', () => {
  it('reach players who already meet them on their next accepted run', async () => {
    const player = await guest();
    await play(player, 500);
    // The same player as if they had played 999 runs before the badge existed.
    const stored = await read(PROGRESS(player.uid));
    await write(PROGRESS(player.uid), {
      ...stored,
      runs: 999,
      achievements: { ...(stored?.achievements as object), ...LAUNCH_RUN_BADGES },
    });
    const result = await play(player, 100);
    expect(result).toMatchObject({ status: 'recorded', progress: { unlocked: ['runs-1000'] } });
  });
});
