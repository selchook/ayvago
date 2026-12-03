import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BEST_EPOCH,
  attachLibraryWriter,
  insertFavorite,
  readLibrary,
  removeFavorite,
  resetBestsForEpoch,
  restoreFavorite,
  type BestStore,
} from './library';

// A Storage stand-in over a Map, in insertion order like the browser's.
function fakeStore(
  entries: Record<string, string>,
): BestStore & { dump(): Record<string, string> } {
  const map = new Map(Object.entries(entries));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
    key: (index) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
    dump: () => Object.fromEntries(map),
  };
}

const favorites = JSON.stringify(['tetrix']);
const recent = JSON.stringify([{ slug: 'tetrix', playedAt: 1 }]);
const best = JSON.stringify({ tetrix: { score: 9000, order: 'desc' } });

describe('resetBestsForEpoch', () => {
  it('clears old best scores once and keeps favorites and recently played', () => {
    const store = fakeStore({
      'ayvago:favorites': favorites,
      'ayvago:recent': recent,
      'ayvago:best': best,
      'ayvago:best:snake': '120',
    });
    expect(resetBestsForEpoch(store)).toBe(true);
    expect(store.dump()).toEqual({
      'ayvago:favorites': favorites,
      'ayvago:recent': recent,
      'ayvago:best': '{}',
      'ayvago:best-epoch': BEST_EPOCH,
    });
  });

  it('leaves bests made after the reset alone', () => {
    const store = fakeStore({ 'ayvago:best': best, 'ayvago:best-epoch': BEST_EPOCH });
    expect(resetBestsForEpoch(store)).toBe(false);
    expect(store.getItem('ayvago:best')).toBe(best);
  });

  it('resets again for a later epoch', () => {
    const store = fakeStore({ 'ayvago:best': best, 'ayvago:best-epoch': BEST_EPOCH });
    expect(resetBestsForEpoch(store, '2027-01-01')).toBe(true);
    expect(store.getItem('ayvago:best')).toBe('{}');
    expect(store.getItem('ayvago:best-epoch')).toBe('2027-01-01');
  });

  it('marks a fresh browser without touching anything else', () => {
    const store = fakeStore({});
    expect(resetBestsForEpoch(store)).toBe(true);
    expect(store.dump()).toEqual({ 'ayvago:best': '{}', 'ayvago:best-epoch': BEST_EPOCH });
  });
});

describe('insertFavorite', () => {
  it('puts a game back at its index, clamped to the list', () => {
    expect(insertFavorite(['a', 'c'], 'b', 1)).toEqual(['a', 'b', 'c']);
    expect(insertFavorite(['a', 'c'], 'b', 0)).toEqual(['b', 'a', 'c']);
    expect(insertFavorite(['a', 'c'], 'b', 9)).toEqual(['a', 'c', 'b']);
    expect(insertFavorite(['a', 'c'], 'b', -3)).toEqual(['b', 'a', 'c']);
    expect(insertFavorite([], 'b', Number.NaN)).toEqual(['b']);
  });

  it('never adds a game twice', () => {
    expect(insertFavorite(['a', 'b'], 'b', 0)).toEqual(['a', 'b']);
  });
});

// Remove and undo on the favorites page (slice 5.49), over a stand-in for the browser's storage.
describe('removeFavorite and restoreFavorite', () => {
  function stubBrowser(favoritesList: string[]) {
    const store = fakeStore({
      'ayvago:favorites': JSON.stringify(favoritesList),
      'ayvago:best-epoch': BEST_EPOCH,
      'ayvago:best': best,
    });
    const events: string[] = [];
    vi.stubGlobal('window', {
      localStorage: store,
      dispatchEvent: (event: Event) => events.push(event.type),
    });
    return events;
  }

  afterEach(() => {
    attachLibraryWriter(null);
    vi.unstubAllGlobals();
  });

  it('removes a favorite, tells the page, and puts it back in its place', () => {
    const events = stubBrowser(['okey', 'tetrix', 'snake']);
    expect(removeFavorite('tetrix')).toBe(1);
    expect(readLibrary().favorites).toEqual(['okey', 'snake']);
    expect(events).toContain('ayvago:library-change');
    restoreFavorite('tetrix', 1);
    expect(readLibrary().favorites).toEqual(['okey', 'tetrix', 'snake']);
    // Best scores are left alone.
    expect(readLibrary().best).toEqual({ tetrix: { score: 9000, order: 'desc' } });
  });

  it('returns -1 for a game that is not a favorite and changes nothing', () => {
    const events = stubBrowser(['okey']);
    expect(removeFavorite('tetrix')).toBe(-1);
    expect(readLibrary().favorites).toEqual(['okey']);
    expect(events).toEqual([]);
  });

  it("writes both changes to the signed-in account's library", () => {
    stubBrowser(['okey', 'tetrix']);
    const written: string[][] = [];
    attachLibraryWriter((state) => written.push(state.favorites));
    removeFavorite('okey');
    restoreFavorite('okey', 0);
    expect(written).toEqual([['tetrix'], ['okey', 'tetrix']]);
  });
});
