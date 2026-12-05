import { describe, expect, it } from 'vitest';
import { boardChoices, modeTitle } from './boards';

const boards = [
  { id: 'nine', title: { en: '9 holes', tr: '9 delik' } },
  { id: 'eighteen', title: { en: 'All 18 holes' } },
];

describe('boardChoices', () => {
  it('lists the boards with their titles in the page locale, the default board as null', () => {
    expect(boardChoices(boards, 'tr')).toEqual([
      { id: 'nine', title: '9 delik', mode: null },
      // A title without Turkish falls back to English.
      { id: 'eighteen', title: 'All 18 holes', mode: 'eighteen' },
    ]);
  });

  it('is empty for a game with one board', () => {
    expect(boardChoices(undefined, 'en')).toEqual([]);
    expect(boardChoices(boards.slice(0, 1), 'en')).toEqual([]);
  });
});

describe('modeTitle', () => {
  it('names mode boards only', () => {
    const choices = boardChoices(boards, 'en');
    expect(modeTitle(choices, 'eighteen')).toBe('All 18 holes');
    expect(modeTitle(choices, null)).toBeNull();
    expect(modeTitle(choices, 'gone')).toBeNull();
    expect(modeTitle([], 'eighteen')).toBeNull();
  });
});
