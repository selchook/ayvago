import { describe, expect, it } from 'vitest';
import {
  ADMIN_TABS,
  afterReview,
  filterRows,
  isFlagReason,
  parseTab,
  tabKeyTarget,
  verifiedShare,
  withTab,
} from './panel';

describe('admin tabs in the address', () => {
  it('reads a known tab and falls back to the flags', () => {
    expect(parseTab('?tab=games')).toBe('games');
    expect(parseTab('?fx=1&tab=appCheck')).toBe('appCheck');
    expect(parseTab('')).toBe('flags');
    expect(parseTab('?tab=nope')).toBe('flags');
    expect(parseTab('?tab=GAMES')).toBe('flags');
  });

  it('writes the tab, keeps other parameters and leaves the default out', () => {
    expect(withTab('', 'ads')).toBe('?tab=ads');
    expect(withTab('?lang=tr', 'players')).toBe('?lang=tr&tab=players');
    expect(withTab('?tab=ads&x=1', 'flags')).toBe('?x=1');
    expect(withTab('?tab=ads', 'flags')).toBe('');
  });

  it('round-trips every tab', () => {
    for (const tab of ADMIN_TABS) expect(parseTab(withTab('?a=b', tab))).toBe(tab);
  });
});

describe('tab list keyboard', () => {
  it('steps with the arrows and wraps', () => {
    expect(tabKeyTarget(0, 'ArrowRight', 7)).toBe(1);
    expect(tabKeyTarget(6, 'ArrowRight', 7)).toBe(0);
    expect(tabKeyTarget(0, 'ArrowLeft', 7)).toBe(6);
  });

  it('jumps with Home and End and ignores other keys', () => {
    expect(tabKeyTarget(3, 'Home', 7)).toBe(0);
    expect(tabKeyTarget(3, 'End', 7)).toBe(6);
    expect(tabKeyTarget(3, 'Enter', 7)).toBeNull();
    expect(tabKeyTarget(3, 'ArrowDown', 7)).toBeNull();
    expect(tabKeyTarget(0, 'ArrowRight', 0)).toBeNull();
  });

  it('swaps the arrows right to left', () => {
    expect(tabKeyTarget(2, 'ArrowLeft', 7, true)).toBe(3);
    expect(tabKeyTarget(2, 'ArrowRight', 7, true)).toBe(1);
  });
});

describe('games filter', () => {
  const rows = [
    { title: 'Asteroid Storm', id: 'asteroidstorm' },
    { title: 'Yılan', id: 'snake' },
    { title: 'Merge 2048', id: 'merge2048' },
    { title: 'Kör Ebe Şehri', id: 'blindcity' },
  ];
  const texts = (r: (typeof rows)[number]) => [r.title, r.id];

  it('keeps every row for an empty query', () => {
    expect(filterRows(rows, '  ', texts)).toEqual(rows);
  });

  it('matches titles and ids, ignoring case, accents and Turkish letters', () => {
    expect(filterRows(rows, 'STORM', texts).map((r) => r.id)).toEqual(['asteroidstorm']);
    expect(filterRows(rows, 'yilan', texts).map((r) => r.id)).toEqual(['snake']);
    expect(filterRows(rows, 'snake', texts).map((r) => r.id)).toEqual(['snake']);
    expect(filterRows(rows, 'sehri', texts).map((r) => r.id)).toEqual(['blindcity']);
    expect(filterRows(rows, '2048', texts).map((r) => r.id)).toEqual(['merge2048']);
  });

  it('needs every word and keeps the given order', () => {
    expect(filterRows(rows, 'merge 20', texts).map((r) => r.id)).toEqual(['merge2048']);
    expect(filterRows(rows, 'merge storm', texts)).toEqual([]);
    expect(filterRows(rows, 'e', texts).map((r) => r.id)).toEqual([
      'asteroidstorm',
      'snake',
      'merge2048',
      'blindcity',
    ]);
  });
});

describe('App Check share', () => {
  it('is the verified part of the sessions, 0 without sessions', () => {
    expect(verifiedShare(368, 412)).toBeCloseTo(0.893, 3);
    expect(verifiedShare(0, 0)).toBe(0);
    expect(verifiedShare(5, -1)).toBe(0);
    expect(verifiedShare(30, 20)).toBe(1);
  });
});

describe('flag reviews', () => {
  const flags = [
    { sessionId: 's1', uid: 'a' },
    { sessionId: 's2', uid: 'b' },
    { sessionId: 's3', uid: 'a' },
  ];

  it('drops the one score on approve and reject', () => {
    expect(afterReview(flags, flags[0]!, 'approve').map((f) => f.sessionId)).toEqual(['s2', 's3']);
    expect(afterReview(flags, flags[1]!, 'reject').map((f) => f.sessionId)).toEqual(['s1', 's3']);
  });

  it('drops every flag of a banned player', () => {
    expect(afterReview(flags, flags[0]!, 'ban').map((f) => f.sessionId)).toEqual(['s2']);
  });

  it('knows the reasons the server records', () => {
    expect(isFlagReason('too-fast')).toBe(true);
    expect(isFlagReason('outlier')).toBe(true);
    expect(isFlagReason('something-new')).toBe(false);
  });
});
