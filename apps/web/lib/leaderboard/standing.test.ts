import type { BoardRow } from '@ayvago/shared';
import { describe, expect, it } from 'vitest';
import { nextRank, resolveStanding, type PlayerStanding } from './standing';

const row = (uid: string, score: number, extra: Partial<BoardRow> = {}): BoardRow => ({
  uid,
  username: uid,
  avatarId: null,
  isGuest: false,
  score,
  achievedAt: 0,
  continued: false,
  ...extra,
});

// A high-score board: 900, 700, 700, 400.
const TOP = [row('a', 900), row('b', 700), row('c', 700), row('d', 400)];

describe('resolveStanding', () => {
  const counted: PlayerStanding = { rank: 140, score: 12, continued: false, tiedAbove: 0 };

  it("reads the player's row from the top list when it is there", () => {
    expect(resolveStanding(TOP, 'd', counted)).toEqual({
      rank: 4,
      score: 400,
      continued: false,
      tiedAbove: 0,
    });
    expect(resolveStanding([row('x', 5, { continued: true })], 'x', null)).toMatchObject({
      rank: 1,
      continued: true,
    });
  });

  it('counts the tied players above, who reached the score earlier', () => {
    expect(resolveStanding(TOP, 'c', undefined)).toMatchObject({ rank: 3, tiedAbove: 1 });
  });

  it('falls back to the counted standing, loading or none', () => {
    expect(resolveStanding(TOP, 'z', counted)).toBe(counted);
    expect(resolveStanding(TOP, 'z', undefined)).toBeUndefined();
    expect(resolveStanding(TOP, 'z', null)).toBeNull();
  });
});

describe('nextRank', () => {
  it('has nothing to climb for first place', () => {
    expect(nextRank(TOP, { rank: 1, score: 900, tiedAbove: 0 }, 'desc')).toEqual({
      kind: 'first',
    });
  });

  it('needs one more than the player above (ties rank the earlier score first)', () => {
    expect(nextRank(TOP, { rank: 2, score: 700, tiedAbove: 0 }, 'desc')).toEqual({
      kind: 'gap',
      rank: 1,
      gap: 201,
    });
    // Tied with #2: one point passes them.
    expect(nextRank(TOP, { rank: 3, score: 700, tiedAbove: 1 }, 'desc')).toEqual({
      kind: 'gap',
      rank: 2,
      gap: 1,
    });
  });

  it('counts down for lower-is-better boards (times in milliseconds)', () => {
    const times = [row('a', 61_000), row('b', 64_500)];
    expect(nextRank(times, { rank: 2, score: 64_500, tiedAbove: 0 }, 'asc')).toEqual({
      kind: 'gap',
      rank: 1,
      gap: 3501,
    });
  });

  it('uses the row above from the top list for a player shown further down', () => {
    // A player outside the shown ten but inside the cached hundred.
    const hundred = Array.from({ length: 100 }, (_, i) => row(`p${i}`, 10_000 - i * 10));
    expect(nextRank(hundred, { rank: 12, score: 9880, tiedAbove: 0 }, 'desc')).toEqual({
      kind: 'gap',
      rank: 11,
      gap: 21,
    });
  });

  it('asks for the nearest better score beyond the cached list, then uses it', () => {
    const standing = { rank: 141, score: 1200, tiedAbove: 0 };
    expect(nextRank(TOP, standing, 'desc')).toEqual({ kind: 'unknown', rank: 140 });
    expect(nextRank(TOP, standing, 'desc', 1540)).toEqual({ kind: 'gap', rank: 140, gap: 341 });
    // A tie above needs no query: the player above has the same score.
    expect(nextRank(TOP, { ...standing, tiedAbove: 2 }, 'desc')).toEqual({
      kind: 'gap',
      rank: 140,
      gap: 1,
    });
  });

  it('never asks for less than one step when the list is out of step', () => {
    const stale = [row('a', 100), row('b', 300)];
    expect(nextRank(stale, { rank: 3, score: 500, tiedAbove: 0 }, 'desc')).toMatchObject({
      gap: 1,
    });
  });
});
