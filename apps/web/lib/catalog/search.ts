import type { GameCategory } from '@ayvago/shared';

// Game search (slice 5.50), as on the Ayvago Arcade games portal but ranked. A game matches when
// every word of the query is found in its titles (every language), tags, category names or the
// description; the best place a word was found decides the game's score, so an exact or leading
// title match comes first, then a title word, then tags and categories, then the description.
// Matching ignores case and accents and folds the Turkish letters (ı i, ş s, ğ g, ç c, ö o, ü u),
// so "yilan" finds "Yılan" and "CEKER" finds "Çeker". Pure functions: the search page and the
// top bar run them in the browser over data the server prepared.

/** Folds one character: no accents, lower case, the dotless ı as i ("İ" becomes "i"). */
function foldChar(char: string): string {
  return char
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/ı/g, 'i');
}

/** Lowercases, removes accents and folds the Turkish dotless ı, so both spellings match. */
export function normalizeSearch(text: string): string {
  return Array.from(text, foldChar).join('').replace(/\s+/g, ' ').trim();
}

/** The words of a folded text: runs of letters and digits ("tito's tank" → tito, s, tank). */
function wordsOf(folded: string): string[] {
  return folded.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

// Words that only say "a game" ("snake game", "yılan oyunu"); dropped while other words remain.
const FILLER_WORDS = new Set(['game', 'games', 'oyun', 'oyunu', 'oyunlar', 'oyunlari']);

/** The folded words of a query, without filler words unless nothing else is left. */
export function queryWords(query: string): string[] {
  const words = wordsOf(normalizeSearch(query));
  const meaningful = words.filter((word) => !FILLER_WORDS.has(word));
  return meaningful.length > 0 ? meaningful : words;
}

/** Category-like groups a query can name: the categories and multiplayer. */
export type SearchGroup = GameCategory | 'multiplayer';

/** What the server sends per game: raw text, folded once in the browser. */
export type SearchSource = {
  slug: string;
  /** The game's titles, the page's language first. */
  titles: string[];
  /** Manifest tags (`multiplayer`, `tower`, `defense` …). */
  tags: string[];
  categories: GameCategory[];
  multiplayer: boolean;
  /** The description in the page's language; left out where it would only add weight (top bar). */
  description?: string;
};

/** The names of every category and of multiplayer, in every language. */
export type GroupNames = Partial<Record<SearchGroup, string[]>>;

type IndexedGame = {
  slug: string;
  titles: {
    folded: string;
    words: string[];
    /** The title's words run together ("titostank"), and where each word starts in it. */
    compact: string;
    starts: number[];
    raw: string;
  }[];
  tags: string[];
  groups: SearchGroup[];
  text: string[];
};

export type SearchIndex = {
  games: IndexedGame[];
  groups: { group: SearchGroup; words: string[]; names: string[] }[];
};

export function buildSearchIndex(sources: readonly SearchSource[], names: GroupNames): SearchIndex {
  const groups = (Object.entries(names) as [SearchGroup, string[]][]).map(([group, list]) => {
    const folded = list.map(normalizeSearch);
    return { group, names: folded, words: folded.flatMap(wordsOf) };
  });
  return {
    groups,
    games: sources.map((source) => {
      const titles = source.titles.map((raw) => {
        const folded = normalizeSearch(raw);
        const words = wordsOf(folded);
        // A one-letter word ("s" of "Tito's") starts no joined match: "sta" is not in "Tito's Tank".
        const starts = words.flatMap((w, i) =>
          i === 0 || w.length > 1 ? [words.slice(0, i).join('').length] : [],
        );
        return { raw, folded, words, compact: words.join(''), starts };
      });
      return {
        slug: source.slug,
        titles,
        tags: [
          ...new Set([...source.tags.flatMap((tag) => wordsOf(tag)), ...wordsOf(source.slug)]),
        ],
        groups: [...source.categories, ...(source.multiplayer ? ['multiplayer' as const] : [])],
        text: source.description ? wordsOf(normalizeSearch(source.description)) : [],
      };
    }),
  };
}

/** How much each kind of match is worth; a game's score is the sum over the query's words. */
export const SEARCH_SCORES = {
  /** The whole query is a title. */
  exactTitle: 1000,
  /** A title starts with the whole query. */
  titleStart: 400,
  /** A word of a title starts with the query word. */
  titleWord: 200,
  /** The query word is inside a title ("ball" in "Pinball"). */
  titleInside: 120,
  /** A tag (or a word of the slug) starts with the query word. */
  tag: 80,
  /** A word of one of the game's category names starts with the query word. */
  category: 60,
  /** A word of the description starts with the query word (three letters or more). */
  description: 20,
} as const;

// Shorter query words would find nearly every description.
const MIN_DESCRIPTION_WORD = 3;

/** The word spans title words written together ("titos" for "Tito's", "tictac"), from a word start. */
function joinedMatch(title: IndexedGame['titles'][number], word: string): boolean {
  return title.starts.some((start) => title.compact.startsWith(word, start));
}

function wordScore(game: IndexedGame, word: string, index: SearchIndex): number {
  if (game.titles.some((title) => title.words.some((w) => w.startsWith(word)))) {
    return SEARCH_SCORES.titleWord;
  }
  if (game.titles.some((title) => title.folded.includes(word) || joinedMatch(title, word))) {
    return SEARCH_SCORES.titleInside;
  }
  if (game.tags.some((tag) => tag.startsWith(word))) return SEARCH_SCORES.tag;
  const named = index.groups.some(
    ({ group, words }) => game.groups.includes(group) && words.some((w) => w.startsWith(word)),
  );
  if (named) return SEARCH_SCORES.category;
  if (word.length >= MIN_DESCRIPTION_WORD && game.text.some((w) => w.startsWith(word))) {
    return SEARCH_SCORES.description;
  }
  return 0;
}

function gameScore(game: IndexedGame, words: string[], phrase: string, index: SearchIndex) {
  let score = 0;
  for (const word of words) {
    const points = wordScore(game, word, index);
    if (points === 0) return 0;
    score += points;
  }
  if (game.titles.some((title) => title.folded === phrase)) score += SEARCH_SCORES.exactTitle;
  else if (game.titles.some((title) => title.folded.startsWith(phrase))) {
    score += SEARCH_SCORES.titleStart;
  }
  return score;
}

export type SearchHit = { slug: string; score: number };

/**
 * The games that match every word of the query, best first; ties keep the order of the sources
 * (the page passes them most popular first). An empty query matches nothing.
 */
export function searchGames(index: SearchIndex, query: string): SearchHit[] {
  const words = queryWords(query);
  if (words.length === 0) return [];
  const phrase = words.join(' ');
  return index.games
    .map((game, order) => ({
      slug: game.slug,
      score: gameScore(game, words, phrase, index),
      order,
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map(({ slug, score }) => ({ slug, score }));
}

// A category is offered from this many letters on ("puz", "bul"), so "a" does not list Arcade
// and Action.
const MIN_GROUP_QUERY = 3;

/**
 * Categories (and multiplayer) the query names: every query word starts a word of one of the
 * group's names ("puzzle", "bulmaca", "çok oyunculu", "card games").
 */
export function matchGroups(index: SearchIndex, query: string): SearchGroup[] {
  const words = queryWords(query);
  if (words.join('').length < MIN_GROUP_QUERY) return [];
  return index.groups
    .filter(({ words: nameWords }) =>
      words.every((word) => nameWords.some((nameWord) => nameWord.startsWith(word))),
    )
    .map(({ group }) => group);
}

/** Optimal string alignment distance (edits with swaps of neighbours), stopping above `max`. */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(rows[i - 1]![j]! + 1, row[j - 1]! + 1, rows[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, rows[i - 2]![j - 2]! + 1);
      }
      row.push(value);
      best = Math.min(best, value);
    }
    if (best > max) return max + 1;
    rows.push(row);
  }
  return rows[a.length]![b.length]!;
}

/**
 * "Did you mean …?" for a query without results: each word that finds nothing is replaced by the
 * closest word of a title (as written there, page language first), a tag or a category name, one
 * edit away for short words and two from six letters on. Returns null when nothing close enough
 * exists or the corrected query still finds no game.
 */
export function suggestSpelling(index: SearchIndex, query: string): string | null {
  const words = queryWords(query);
  if (words.length === 0) return null;
  // Every word a correction may use, folded, with the form to show (titles keep their letters).
  const vocabulary = new Map<string, string>();
  for (const game of index.games) {
    for (const title of game.titles) {
      for (const raw of title.raw.split(/[^\p{L}\p{N}]+/u)) {
        const folded = normalizeSearch(raw);
        if (folded.length >= 3 && !vocabulary.has(folded)) vocabulary.set(folded, raw);
      }
    }
  }
  for (const game of index.games) {
    for (const tag of game.tags)
      if (tag.length >= 3 && !vocabulary.has(tag)) vocabulary.set(tag, tag);
  }
  let changed = false;
  const corrected = words.map((word) => {
    if (index.games.some((game) => wordScore(game, word, index) > 0)) return word;
    const max = word.length >= 6 ? 2 : 1;
    let best: { distance: number; shown: string } | null = null;
    for (const [folded, shown] of vocabulary) {
      const distance = editDistance(word, folded, max);
      if (distance <= max && (!best || distance < best.distance)) best = { distance, shown };
    }
    if (!best || word.length < 3) return word;
    changed = true;
    return best.shown;
  });
  if (!changed) return null;
  const suggestion = corrected.join(' ');
  return searchGames(index, suggestion).length > 0 ? suggestion : null;
}

/**
 * Where the query's words are in a title, as [start, end) offsets of the original text, merged
 * and in order, for highlighting. A word is marked where it starts a word of the title, or else
 * at its first place inside the title.
 */
export function highlightRanges(text: string, query: string): [number, number][] {
  const words = queryWords(query);
  if (words.length === 0) return [];
  // The folded text, with each folded character's place in the original.
  let folded = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let offset = 0;
  for (const char of text) {
    for (const part of foldChar(char)) {
      folded += part;
      starts.push(offset);
      ends.push(offset + char.length);
    }
    offset += char.length;
  }
  const found: [number, number][] = [];
  const isWordStart = (at: number) => at === 0 || !/[\p{L}\p{N}]/u.test(folded[at - 1]!);
  for (const word of words) {
    const places: number[] = [];
    for (let at = folded.indexOf(word); at !== -1; at = folded.indexOf(word, at + 1)) {
      places.push(at);
    }
    const leading = places.filter(isWordStart);
    for (const at of leading.length > 0 ? leading : places.slice(0, 1)) {
      found.push([starts[at]!, ends[at + word.length - 1]!]);
    }
  }
  found.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const range of found) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);
  }
  return merged;
}

/** The title cut into plain and matched parts, for a `<mark>` around each match. */
export function highlightParts(text: string, query: string): { text: string; match: boolean }[] {
  const parts: { text: string; match: boolean }[] = [];
  let at = 0;
  for (const [start, end] of highlightRanges(text, query)) {
    if (start > at) parts.push({ text: text.slice(at, start), match: false });
    parts.push({ text: text.slice(start, end), match: true });
    at = end;
  }
  if (at < text.length) parts.push({ text: text.slice(at), match: false });
  return parts;
}
