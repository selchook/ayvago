import type { CatalogRankings } from '@ayvago/shared';
import { describe, expect, it } from 'vitest';
import guideFile from '../../content/arcade-guides.json';
import { gameFacts, splitKeyCaps, tagHref } from './game-page';
import { getAllGames, getGameBySlug } from './index';

// The game page's pure helpers (slice 5.48).

/** The segments as text with the caps in brackets: "[←] [→] or [A] / [D] turn". */
const caps = (text: string) =>
  splitKeyCaps(text)
    .map((segment) => (segment.key ? `[${segment.text}]` : segment.text))
    .join('');

describe('splitKeyCaps', () => {
  it('marks arrows, letters and named keys, and keeps the text between them', () => {
    expect(caps('← → or A / D turn, Space, Z or Enter fires. Esc or P pauses.')).toBe(
      '[←] [→] or [A] / [D] turn, [Space], [Z] or [Enter] fires. [Esc] or [P] pauses.',
    );
    expect(caps('WASD or arrows move; Shift + ← → move it, Backspace or Delete undoes.')).toBe(
      '[WASD] or arrows move; [Shift] + [←] [→] move it, [Backspace] or [Delete] undoes.',
    );
  });

  it('merges plain text into one segment and returns the text whole without keys', () => {
    expect(splitKeyCaps('Tap anywhere to jump.')).toEqual([{ text: 'Tap anywhere to jump.' }]);
    expect(splitKeyCaps('')).toEqual([]);
    const segments = splitKeyCaps('Hold Space to fly.');
    expect(segments).toEqual([
      { text: 'Hold ' },
      { text: 'Space', key: true },
      { text: ' to fly.' },
    ]);
  });

  it('keeps Turkish suffixes and letters next to a key as text', () => {
    expect(caps("Boşluk'u, Enter'a ya da 1'den 7'ye bas; AÇ ile BAYRAK.")).toBe(
      "[Boşluk]'u, [Enter]'a ya da [1]'den [7]'ye bas; AÇ ile BAYRAK.",
    );
  });

  it('leaves words in capitals and numbers that are not keys alone', () => {
    expect(caps('Space is GO. On the 2048 screen, Enter continues.')).toBe(
      '[Space] is GO. On the 2048 screen, [Enter] continues.',
    );
    // A number after a name in capitals is part of the name.
    expect(caps('1 uses REVEAL and 2 uses DROP 5.')).toBe('[1] uses REVEAL and [2] uses DROP 5.');
    expect(caps('1–3 pick a blessing.')).toBe('[1]–[3] pick a blessing.');
  });

  it('reads "A" and "I" opening a sentence as words, elsewhere as keys', () => {
    expect(caps('Hold Space to slash. A slash lasts under a second.')).toBe(
      'Hold [Space] to slash. A slash lasts under a second.',
    );
    expect(caps('← or A turns the ring. M map, I hero.')).toBe(
      '[←] or [A] turns the ring. [M] map, [I] hero.',
    );
    expect(caps('A / D steer.')).toBe('[A] / [D] steer.');
  });

  it('keeps every keyboard row of the synced guides intact', () => {
    const guides = (guideFile as { guides: Record<string, { controls: Record<string, unknown> }> })
      .guides;
    let rows = 0;
    for (const guide of Object.values(guides)) {
      const keyboard = guide.controls.keyboard as { en: string; tr?: string } | undefined;
      if (!keyboard) continue;
      for (const text of [keyboard.en, keyboard.tr ?? '']) {
        const segments = splitKeyCaps(text);
        expect(segments.map((segment) => segment.text).join('')).toBe(text);
        rows += 1;
      }
    }
    expect(rows).toBeGreaterThan(0);
  });
});

describe('tagHref', () => {
  it('links category tags to their page and "multiplayer" to the multiplayer list', () => {
    expect(tagHref('retro')).toBe('/c/retro');
    expect(tagHref('Puzzle')).toBe('/c/puzzle');
    expect(tagHref('multiplayer')).toBe('/multiplayer');
  });

  it('has no link for other tags', () => {
    expect(tagHref('hockey')).toBeNull();
    expect(tagHref('')).toBeNull();
  });
});

describe('gameFacts', () => {
  const game = getGameBySlug('backgammon') ?? getAllGames()[0]!;
  const rankings = (entry: Partial<CatalogRankings['games'][string]>): CatalogRankings => ({
    games: {
      [game.manifest.id]: {
        likes: 0,
        dislikes: 0,
        qualityScore: 0,
        trendScore: 0,
        todayScore: 0,
        plays7d: 0,
        playsTotal: 0,
        ...entry,
      },
    },
  });

  it('reads the players from the manifest and nothing else without rankings', () => {
    expect(gameFacts(game, null)).toEqual({
      players: game.manifest.players.max,
      likePercent: null,
      plays: null,
    });
  });

  it('gives the share of likes from 20 votes and the plays once any are counted', () => {
    expect(gameFacts(game, rankings({ likes: 93, dislikes: 7, playsTotal: 12840 }))).toEqual({
      players: game.manifest.players.max,
      likePercent: 93,
      plays: 12840,
    });
    const few = gameFacts(game, rankings({ likes: 5, dislikes: 1, playsTotal: 0 }));
    expect(few.likePercent).toBeNull();
    expect(few.plays).toBeNull();
  });
});
