import { categoryFromSlug, type CatalogRankings } from '@ayvago/shared';
import { categoryPath, type CatalogGame } from './index';
import { gameLikePercent } from './rankings';

// Pure helpers of the game page (slice 5.48): the facts under the player, links for the tags and
// the key caps in the written guide's keyboard row.

/** What the details header shows about a game, from the catalog and the hourly rankings only. */
export type GameFacts = {
  /** The manifest's player count (`game.players` reads the maximum). */
  players: number;
  /** The share of likes, from 20 votes (`likePercent`); null below that or without rankings. */
  likePercent: number | null;
  /** Finished runs of all time; null when none are counted yet (or without rankings). */
  plays: number | null;
};

export function gameFacts(game: CatalogGame, rankings: CatalogRankings | null): GameFacts {
  const plays = rankings?.games[game.manifest.id]?.playsTotal ?? 0;
  return {
    players: game.manifest.players.max,
    likePercent: gameLikePercent(game, rankings),
    plays: plays > 0 ? plays : null,
  };
}

/**
 * Where a manifest tag links: a category's page when the tag names one ("retro", "puzzle"), the
 * multiplayer list for "multiplayer", and nowhere for every other tag (there are no tag pages).
 */
export function tagHref(tag: string): string | null {
  const normalized = tag.trim().toLowerCase();
  if (normalized === 'multiplayer') return '/multiplayer';
  const category = categoryFromSlug(normalized);
  return category ? categoryPath(category) : null;
}

/** A run of guide text: plain text, or a key to draw as a key cap. */
export type KeySegment = { text: string; key?: true };

// Named keys in the guides (English and Turkish), the four arrows, single letters and digits.
// A key never touches another letter or digit, so "AÇ", "2048" or "Enter'a" keep their text
// around it ("Enter" becomes a cap, "'a" stays text).
const KEY_PATTERN =
  /(?<![\p{L}\p{N}])(?:WASD|Backspace|Delete|Boşluk|Space|Enter|Shift|Ctrl|Alt|Tab|Esc|[A-Z0-9])(?![\p{L}\p{N}])|[←→↑↓]/gu;

// "A" and "I" open English sentences too ("A slash lasts under a second"): at the start of a
// sentence and followed by a lowercase word they are words, not keys.
const SENTENCE_WORDS = new Set(['A', 'I']);

// A digit right after a word in capitals is part of a name the game shows ("DROP 5"), not a key.
const NAMED_NUMBER = /\p{Lu}{2,} $/u;

function startsSentence(text: string, index: number): boolean {
  const before = text.slice(0, index).trimEnd();
  return before === '' || /[.!?:;]$/.test(before);
}

/**
 * Splits a keyboard description into text and key caps, e.g. "← → or A / D turn" into the caps
 * ←, →, A and D with the text between them. Adjacent text segments are merged.
 */
export function splitKeyCaps(text: string): KeySegment[] {
  const segments: KeySegment[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const last = segments.at(-1);
    if (last && !last.key) last.text += value;
    else segments.push({ text: value });
  };
  let cursor = 0;
  for (const match of text.matchAll(KEY_PATTERN)) {
    const key = match[0];
    const index = match.index;
    const isWord =
      SENTENCE_WORDS.has(key) &&
      startsSentence(text, index) &&
      /^ \p{Ll}/u.test(text.slice(index + 1, index + 3));
    const isName = /^\d$/.test(key) && NAMED_NUMBER.test(text.slice(0, index));
    if (isWord || isName) continue;
    pushText(text.slice(cursor, index));
    segments.push({ text: key, key: true });
    cursor = index + key.length;
  }
  pushText(text.slice(cursor));
  return segments;
}
