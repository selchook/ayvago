import { describe, expect, it } from 'vitest';
import { profileBests } from './bests';

const games = [
  { slug: 'orb-surge', title: 'Orb Surge' },
  { slug: 'tetrix', title: 'Tetrix' },
  { slug: 'alpha', title: 'Alpha' },
  { slug: 'zeta', title: 'Zeta' },
];

describe('profileBests', () => {
  it('lists the most recently played first, then the rest by title', () => {
    const list = profileBests(
      {
        zeta: { score: 1, order: 'desc' },
        alpha: { score: 2, order: 'desc' },
        tetrix: { score: 3, order: 'desc' },
        'orb-surge': { score: 4, order: 'asc' },
      },
      games,
      [
        { slug: 'tetrix', playedAt: 300 },
        { slug: 'orb-surge', playedAt: 500 },
      ],
      'en',
    );
    expect(list.map(({ game }) => game.slug)).toEqual(['orb-surge', 'tetrix', 'alpha', 'zeta']);
    expect(list[0]!.score).toBe(4);
  });

  it('leaves out games that are not in the catalog', () => {
    const list = profileBests({ gone: { score: 9, order: 'desc' } }, games, [], 'en');
    expect(list).toEqual([]);
  });
});
