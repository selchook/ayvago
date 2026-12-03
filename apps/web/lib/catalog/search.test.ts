import { GAME_CATEGORIES } from '@ayvago/shared';
import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import { getAllGames } from './index';
import {
  buildSearchIndex,
  editDistance,
  highlightParts,
  highlightRanges,
  matchGroups,
  normalizeSearch,
  queryWords,
  searchGames,
  suggestSpelling,
  SEARCH_SCORES,
  type GroupNames,
  type SearchSource,
} from './search';
import { searchSources } from './search-sources';

const NAMES: GroupNames = {
  ...Object.fromEntries(
    GAME_CATEGORIES.map((category) => [
      category,
      [...new Set([en.categories[category], tr.categories[category]])],
    ]),
  ),
  multiplayer: [en.nav.multiplayer, tr.nav.multiplayer],
};

const source = (
  slug: string,
  titles: string[],
  extra: Partial<SearchSource> = {},
): SearchSource => ({
  slug,
  titles,
  tags: [],
  categories: ['arcade'],
  multiplayer: false,
  ...extra,
});

const FIXTURE = [
  source('snake-pit', ['Snake Pit', 'Yılan Çukuru'], { description: 'A pit of snakes.' }),
  source('retro-snake', ['Retro Snake', 'Retro Yılan'], { tags: ['retro', 'snake'] }),
  source('snake', ['Snake', 'Yılan']),
  source('pinball', ['Pinball', 'Tilt'], { tags: ['pinball'] }),
  source('ball-run', ['Ball Run', 'Top Koşusu'], { categories: ['casual'] }),
  source('word-hunt', ['Word Hunt', 'Kelime Avı'], { categories: ['word', 'puzzle'] }),
  source('mangala', ['Mangala'], {
    categories: ['strategy'],
    multiplayer: true,
    tags: ['multiplayer', 'mangala'],
    description: 'Traditional Turkish stone game.',
  }),
  source('cekic', ['Çekiç Ustası', 'Hammer Master'], { categories: ['casual'] }),
];
const INDEX = buildSearchIndex(FIXTURE, NAMES);
const slugs = (query: string, index = INDEX) => searchGames(index, query).map((hit) => hit.slug);

describe('normalizeSearch', () => {
  it('folds case, accents and the Turkish letters', () => {
    expect(normalizeSearch('  Yılan   OYUNU ')).toBe('yilan oyunu');
    expect(normalizeSearch('Çekiç Ğ Ş Ö Ü İ')).toBe('cekic g s o u i');
    expect(normalizeSearch('IŞIK ışık Işık')).toBe('isik isik isik');
    expect(normalizeSearch('Pokémon Café')).toBe('pokemon cafe');
  });

  it('keeps the query words without filler words, unless nothing else is left', () => {
    expect(queryWords('Snake game')).toEqual(['snake']);
    expect(queryWords('yılan oyunu')).toEqual(['yilan']);
    expect(queryWords("Tito's Tank")).toEqual(['tito', 's', 'tank']);
    expect(queryWords('games')).toEqual(['games']);
    expect(queryWords('   ')).toEqual([]);
  });
});

describe('searchGames', () => {
  it('ranks the exact title first, then titles starting with the query, then title words', () => {
    expect(slugs('snake')).toEqual(['snake', 'snake-pit', 'retro-snake']);
    const [exact, start, word] = searchGames(INDEX, 'snake');
    expect(exact!.score).toBe(SEARCH_SCORES.titleWord + SEARCH_SCORES.exactTitle);
    expect(start!.score).toBe(SEARCH_SCORES.titleWord + SEARCH_SCORES.titleStart);
    expect(word!.score).toBe(SEARCH_SCORES.titleWord);
  });

  it('matches either language, without accents or Turkish letters', () => {
    expect(slugs('yılan')).toEqual(['snake', 'snake-pit', 'retro-snake']);
    expect(slugs('YILAN')).toEqual(slugs('yilan'));
    expect(slugs('cekic')).toEqual(['cekic']);
    expect(slugs('ÇEKİÇ')).toEqual(['cekic']);
    expect(slugs('hammer')).toEqual(['cekic']);
    expect(slugs('kelime avi')).toEqual(['word-hunt']);
  });

  it('puts a word inside a title after a word that starts one', () => {
    expect(slugs('ball')).toEqual(['ball-run', 'pinball']);
  });

  it('matches tags, category names in both languages and descriptions, below titles', () => {
    expect(slugs('bulmaca')).toEqual(['word-hunt']);
    expect(slugs('puzzle')).toEqual(['word-hunt']);
    expect(slugs('strategy')).toEqual(['mangala']);
    expect(slugs('çok oyunculu')).toEqual(['mangala']);
    expect(slugs('turkish')).toEqual(['mangala']);
    expect(searchGames(INDEX, 'turkish')[0]!.score).toBe(SEARCH_SCORES.description);
    // "snakes" is only in a description; "snake" in a title wins over it.
    expect(slugs('snakes')).toEqual(['snake-pit']);
  });

  it('needs every word of the query and ignores filler words', () => {
    expect(slugs('retro yılan')).toEqual(['retro-snake']);
    expect(slugs('snake golf')).toEqual([]);
    expect(slugs('snake game')).toEqual(slugs('snake'));
  });

  it('keeps the given order for equal scores and finds nothing for an empty query', () => {
    expect(slugs('casual')).toEqual(['ball-run', 'cekic']);
    expect(slugs('   ')).toEqual([]);
  });

  it('leaves out description words shorter than three letters', () => {
    // "of" is only in Snake Pit's description ("A pit of snakes.").
    expect(slugs('of')).toEqual([]);
    expect(slugs('pit')).toEqual(['snake-pit']);
  });

  it('matches titles written without spaces or punctuation', () => {
    const index = buildSearchIndex([source('tito', ["Tito's Tank"])], NAMES);
    expect(slugs('titos', index)).toEqual(['tito']);
    expect(slugs('tanktito', index)).toEqual([]);
    // Not from the middle of a word: "sta" is not in "Tito's Tank".
    expect(slugs('sta', index)).toEqual([]);
  });
});

describe('matchGroups', () => {
  it('finds the categories (and multiplayer) a query names, in either language', () => {
    expect(matchGroups(INDEX, 'puzzle')).toEqual(['puzzle']);
    expect(matchGroups(INDEX, 'Bulm')).toEqual(['puzzle']);
    expect(matchGroups(INDEX, 'card games')).toEqual(['card']);
    expect(matchGroups(INDEX, 'çok oyunculu')).toEqual(['multiplayer']);
    expect(matchGroups(INDEX, 'multi')).toEqual(['multiplayer']);
  });

  it('needs three letters and every word', () => {
    expect(matchGroups(INDEX, 'a')).toEqual([]);
    expect(matchGroups(INDEX, 'ac')).toEqual([]);
    expect(matchGroups(INDEX, 'act')).toEqual(['action']);
    expect(matchGroups(INDEX, 'puzzle snake')).toEqual([]);
  });
});

describe('suggestSpelling', () => {
  it('counts edits, a swap of neighbours as one', () => {
    expect(editDistance('snake', 'snake')).toBe(0);
    expect(editDistance('snkae', 'snake')).toBe(1);
    expect(editDistance('bulmca', 'bulmaca')).toBe(1);
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('a', 'abcdef', 2)).toBe(3);
  });

  it('suggests the closest title word as written there', () => {
    expect(suggestSpelling(INDEX, 'snkae')).toBe('Snake');
    expect(suggestSpelling(INDEX, 'pinbal')).toBeNull(); // "pinbal" already matches Pinball
    expect(suggestSpelling(INDEX, 'pimball')).toBe('Pinball');
    expect(suggestSpelling(INDEX, 'retro snkae')).toBe('retro Snake');
  });

  it('gives up when nothing is close enough', () => {
    expect(suggestSpelling(INDEX, 'zzqx')).toBeNull();
    expect(suggestSpelling(INDEX, '')).toBeNull();
    expect(suggestSpelling(INDEX, 'xy')).toBeNull();
  });
});

describe('highlightRanges', () => {
  it('marks query words where they start a word of the title', () => {
    expect(highlightRanges('Retro Snake', 'snake')).toEqual([[6, 11]]);
    expect(highlightRanges('Snake Pit', 'pit sna')).toEqual([
      [0, 3],
      [6, 9],
    ]);
  });

  it('marks the first place inside a word when no word starts with it', () => {
    expect(highlightRanges('Pinball Ball', 'all')).toEqual([[4, 7]]);
    expect(highlightRanges('Pinball', 'ball')).toEqual([[3, 7]]);
  });

  it('maps folded letters back to the original text', () => {
    expect(highlightRanges('Retro Yılan', 'yilan')).toEqual([[6, 11]]);
    expect(highlightRanges('İstanbul Vapuru', 'istan')).toEqual([[0, 5]]);
    expect(highlightRanges('Çekiç Ustası', 'CEKIC')).toEqual([[0, 5]]);
  });

  it('merges overlapping matches and cuts the title into parts', () => {
    expect(highlightRanges('Snake', 'sna nak')).toEqual([[0, 4]]);
    expect(highlightParts('Retro Snake', 'snake')).toEqual([
      { text: 'Retro ', match: false },
      { text: 'Snake', match: true },
    ]);
    expect(highlightParts('Pinball', '')).toEqual([{ text: 'Pinball', match: false }]);
  });
});

describe('the live catalog', () => {
  const games = getAllGames();
  const english = buildSearchIndex(searchSources(games, 'en', { descriptions: true }), NAMES);
  const turkish = buildSearchIndex(searchSources(games, 'tr', { descriptions: true }), NAMES);

  it('finds every popular search in both languages', () => {
    for (const term of en.search.popularTerms)
      expect(slugs(term, english).length).toBeGreaterThan(0);
    for (const term of tr.search.popularTerms)
      expect(slugs(term, turkish).length).toBeGreaterThan(0);
  });

  it('puts the obvious game first', () => {
    expect(slugs('snake', english)[0]).toBe('retro-snake');
    expect(slugs('yılan', turkish)[0]).toBe('retro-snake');
    expect(slugs('yilan', english)[0]).toBe('retro-snake');
    expect(slugs('tavla', turkish)[0]).toBe('backgammon');
    expect(slugs('2048', english)[0]).toBe('merge-2048');
    expect(slugs('pinball', english)[0]).toBe('pinball');
  });

  it('lists a whole category for its name in either language', () => {
    const puzzles = games.filter((game) =>
      (game.manifest.categories ?? [game.manifest.category]).includes('puzzle'),
    );
    expect(slugs('bulmaca', turkish)).toHaveLength(puzzles.length);
    expect(slugs('puzzle', english).length).toBeGreaterThanOrEqual(puzzles.length);
    expect(matchGroups(turkish, 'bulmaca')).toEqual(['puzzle']);
  });
});
