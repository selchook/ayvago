'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import {
  buildSearchIndex,
  highlightRanges,
  matchGroups,
  searchGames,
  suggestSpelling,
  type GroupNames,
  type SearchSource,
} from '@/lib/catalog/search';
import {
  activeResultCategory,
  canFilterResults,
  resultCategories,
  searchQuery,
  viewResults,
  SEARCH_SORTS,
  type SearchSort,
  type SearchState,
} from '@/lib/catalog/search-view';
import { CategoryIcon } from '../category-icon';
import { CategoryCards, type CategoryCard } from '../catalog/category-cards';
import { EmptyState } from '../catalog/empty-state';
import { GameTile, type TileData, type TileLabels } from '../catalog/game-tile';
import { RevealCurrentChip } from '../catalog/reveal-current-chip';
import { ShelfHeader } from '../catalog/shelf-header';
import { CloseIcon, SearchIcon, UsersIcon } from '../icons';
import catalog from '../catalog/catalog.module.css';
import list from '../catalog/list.module.css';
import styles from './search.module.css';

// Fewer results than this leave room for the "Popular this week" shelf under them.
const FEW_RESULTS = 10;

/**
 * The search page (slice 5.50): a hero with the query as its title, the result count and a large
 * field; matching categories, a category filter and four orders over the results, all kept in the
 * address (`?q=&cat=&sort=`). With no query it offers popular searches, `after` (the "Popular
 * this week" shelf) and every category; with no results a friendly empty state with a spelling
 * suggestion, the categories and `after`, so the page is never a dead end. The results update
 * while the player types; the server renders the same state from the address.
 */
export function SearchView({
  initial,
  tiles,
  sources,
  names,
  labels,
  categories,
  after,
}: {
  initial: SearchState;
  /** Every game, most popular first (the "Popular" order and the tie-break of relevance). */
  tiles: TileData[];
  /** What the search matches, one per tile, in the same order. */
  sources: SearchSource[];
  names: GroupNames;
  labels: TileLabels;
  /** A card per category with games, and multiplayer, with their game counts. */
  categories: CategoryCard[];
  after?: ReactNode;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [state, setState] = useState<SearchState>(initial);
  const index = useMemo(() => buildSearchIndex(sources, names), [sources, names]);
  const bySlug = useMemo(() => new Map(tiles.map((tile) => [tile.slug, tile])), [tiles]);
  const popularity = useMemo(() => tiles.map((tile) => tile.slug), [tiles]);

  const query = state.query.trim();
  const results = useMemo(
    () =>
      searchGames(index, query).flatMap(({ slug }) => {
        const tile = bySlug.get(slug);
        return tile ? [tile] : [];
      }),
    [index, query, bySlug],
  );
  const shown = useMemo(
    () => viewResults(results, state, popularity, locale),
    [results, state, popularity, locale],
  );
  const groups = useMemo(() => new Set(matchGroups(index, query)), [index, query]);
  const matching = categories.filter(({ category }) => groups.has(category));
  const suggestion = useMemo(
    () => (query && results.length === 0 ? suggestSpelling(index, query) : null),
    [index, query, results.length],
  );

  // A navigation to this page (a popular search, "Did you mean", "Clear search", the top bar's
  // search icon) brings a new state from the server; typing never does.
  useEffect(() => setState(initial), [initial]);

  // Every change is written to the address without a navigation, so results can be shared.
  useEffect(() => {
    const url = new URL(window.location.href);
    url.search = searchQuery(url.search, state);
    if (url.href !== window.location.href) {
      window.history.replaceState(window.history.state, '', url);
    }
  }, [state]);

  const update = (next: Partial<SearchState>) => setState((current) => ({ ...current, ...next }));

  return (
    <>
      <SearchHero
        query={query}
        // The empty state says it when nothing is found.
        count={results.length > 0 ? t('list.count', { count: results.length }) : undefined}
        value={state.query}
        onChange={(value) => update({ query: value })}
      />
      {!query ? (
        <>
          <PopularSearches terms={t.raw('search.popularTerms') as string[]} />
          {after}
          <CategoryCards
            headingId="search-categories"
            title={t('list.browseCategories')}
            cards={categories}
          />
        </>
      ) : results.length === 0 ? (
        <>
          <EmptyState
            icon={<SearchIcon size={30} />}
            title={t('search.noResultsTitle', { query })}
            text={t('search.noResultsText')}
            action={{ href: '/search', label: t('search.clear') }}
          >
            {suggestion ? (
              <p className={styles.suggestion}>
                {t.rich('search.didYouMean', {
                  suggestion,
                  link: (chunks) => (
                    <Link href={{ pathname: '/search', query: { q: suggestion } }}>{chunks}</Link>
                  ),
                })}
              </p>
            ) : null}
            <ul className={`${catalog.chips} ${styles.emptyChips}`}>
              {categories.map(({ category, href, name }) => (
                <li key={category}>
                  <Link href={href} className={catalog.chip}>
                    <span className={catalog.chipIcon} aria-hidden="true">
                      <GroupIcon group={category} />
                    </span>
                    {name}
                  </Link>
                </li>
              ))}
            </ul>
          </EmptyState>
          {after ? <div className={styles.after}>{after}</div> : null}
        </>
      ) : (
        <>
          {matching.length > 0 ? (
            <div className={styles.matching}>
              <CategoryCards
                headingId="search-matching"
                title={t('search.matchingCategories')}
                cards={matching}
              />
            </div>
          ) : null}
          <ResultsToolbar
            results={results}
            state={state}
            shown={shown.length}
            onChange={(next) => update(next)}
          />
          <ResultGrid tiles={shown} labels={labels} query={query} />
          {after && results.length < FEW_RESULTS ? (
            <div className={styles.after}>{after}</div>
          ) : null}
        </>
      )}
      <ResultStatus query={query} count={results.length} />
    </>
  );
}

function GroupIcon({ group }: { group: CategoryCard['category'] }) {
  return group === 'multiplayer' ? (
    <UsersIcon size={18} />
  ) : (
    <CategoryIcon category={group} size={18} />
  );
}

/** The hero: the search icon, the title (the query once there is one), the count and the field. */
export function SearchHero({
  query,
  count,
  value,
  onChange,
}: {
  query: string;
  /** "3 games"; left out before the player searches. */
  count?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations('search');
  const locale = useLocale();
  const input = useRef<HTMLInputElement>(null);
  return (
    <header className={`${list.hero} ${styles.hero}`}>
      <span className={list.heroIcon} aria-hidden="true">
        <SearchIcon size={34} />
      </span>
      <div className={list.heroHead}>
        <h1 className={`${list.heroTitle} ${styles.heroTitle}`}>
          {query ? t('resultsFor', { query }) : t('title')}
        </h1>
        {count ? <p className={list.count}>{count}</p> : null}
      </div>
      {query ? null : <p className={styles.intro}>{t('intro')}</p>}
      {/* A plain GET form without JavaScript; with it, results follow the typing. */}
      <form
        role="search"
        action={`/${locale}/search`}
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          // Closes a phone's keyboard so the results can be seen.
          input.current?.blur();
        }}
      >
        <div className={styles.field}>
          <SearchIcon size={22} />
          <input
            ref={input}
            type="search"
            name="q"
            className={styles.input}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && value) {
                event.preventDefault();
                onChange('');
              }
            }}
            placeholder={t('placeholder')}
            aria-label={t('label')}
            autoComplete="off"
            enterKeyHint="search"
            maxLength={100}
            // Only an empty page takes the focus: on a results page a phone's keyboard would
            // cover the results.
            autoFocus={!query}
          />
          {value ? (
            <button
              type="button"
              className={styles.clear}
              aria-label={t('clear')}
              title={t('clear')}
              onClick={() => {
                onChange('');
                input.current?.focus();
              }}
            >
              <CloseIcon size={18} />
            </button>
          ) : null}
        </div>
        <button type="submit" className={styles.submit}>
          {t('submit')}
        </button>
      </form>
    </header>
  );
}

/** "Popular searches": a pill per suggested query, linking to its results. */
export function PopularSearches({ terms }: { terms: string[] }) {
  const t = useTranslations('search');
  return (
    <section className={styles.popular} aria-labelledby="search-popular">
      <ShelfHeader headingId="search-popular" title={t('popularSearches')} icon={<SearchIcon />} />
      <ul className={`${catalog.chips} ${styles.terms}`}>
        {terms.map((term) => (
          <li key={term}>
            <Link
              href={{ pathname: '/search', query: { q: term } }}
              className={`${catalog.chip} ${styles.term}`}
            >
              <span className={catalog.chipIcon} aria-hidden="true">
                <SearchIcon size={16} />
              </span>
              {term}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The orders as the list pages' segmented control, and the results' categories as the home
 * page's chips with their counts, toggled with `aria-pressed`. Each hides with nothing to choose.
 */
export function ResultsToolbar({
  results,
  state,
  shown,
  onChange,
}: {
  results: TileData[];
  state: SearchState;
  /** Results shown while a category is chosen (announced in the status line). */
  shown: number;
  onChange: (next: Partial<SearchState>) => void;
}) {
  const t = useTranslations();
  const sortId = useId();
  const filterId = useId();
  const groups = resultCategories(results);
  const active = activeResultCategory(results, state.category);
  const sortable = results.length > 1;
  const sortLabels: Record<SearchSort, string> = {
    relevance: t('search.sortRelevance'),
    popular: t('list.sortPopular'),
    new: t('list.sortNew'),
    az: t('list.sortAz'),
  };
  const filterable = canFilterResults(results);
  if (!sortable && !filterable) return null;
  return (
    <div className={styles.toolbar}>
      {sortable ? (
        <div className={list.sort}>
          <span id={sortId} className={`${list.toolbarLabel} ${styles.sortLabel}`}>
            {t('list.sortLabel')}
          </span>
          <div role="group" aria-labelledby={sortId} className={list.segmented}>
            {SEARCH_SORTS.map((sort) => (
              <button
                key={sort}
                type="button"
                className={`${list.segment} ${styles.segment}`}
                aria-pressed={state.sort === sort}
                onClick={() => onChange({ sort })}
              >
                {sortLabels[sort]}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {filterable ? (
        <div role="group" aria-labelledby={filterId} className={styles.categories}>
          <span id={filterId} className="visually-hidden">
            {t('search.filterLabel')}
          </span>
          <ul className={`${catalog.chips} ${styles.chips}`}>
            <li>
              <FilterChip
                pressed={active === null}
                name={t('search.filterAll')}
                count={results.length}
                icon={<SearchIcon size={16} />}
                onClick={() => onChange({ category: null })}
              />
            </li>
            {groups.map(({ category, count }) => (
              <li key={category}>
                <FilterChip
                  pressed={active === category}
                  name={t(`categories.${category}`)}
                  count={count}
                  icon={<CategoryIcon category={category} size={18} />}
                  onClick={() => onChange({ category })}
                />
              </li>
            ))}
          </ul>
          <RevealCurrentChip selector='[aria-pressed="true"]' watch={active} />
        </div>
      ) : null}
      {/* Announces the new count when a category narrows the results. */}
      <p className={list.shown} role="status">
        {active ? t('list.shown', { count: shown }) : null}
      </p>
    </div>
  );
}

function FilterChip({
  pressed,
  name,
  count,
  icon,
  onClick,
}: {
  pressed: boolean;
  name: string;
  count: number;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" className={catalog.chip} aria-pressed={pressed} onClick={onClick}>
      <span className={catalog.chipIcon} aria-hidden="true">
        {icon}
      </span>
      {name}
      <span className={styles.chipCount}>{count}</span>
    </button>
  );
}

/**
 * The results as the list pages' grid. The query is marked in the titles with the CSS Custom
 * Highlight API, so the shared tile stays as it is; browsers without it show plain titles.
 */
export function ResultGrid({
  tiles,
  labels,
  query,
}: {
  tiles: TileData[];
  labels: TileLabels;
  query: string;
}) {
  const grid = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const registry = typeof CSS !== 'undefined' ? CSS.highlights : undefined;
    // The highlight's name as CSS Modules renamed it (the same as the .match class).
    const name = styles.match;
    if (!registry || typeof Highlight === 'undefined' || !name || !grid.current) return;
    const ranges: Range[] = [];
    for (const title of grid.current.querySelectorAll(`.${catalog.tileTitle}`)) {
      const text = title.firstChild;
      if (!text || text.nodeType !== Node.TEXT_NODE) continue;
      for (const [start, end] of highlightRanges(text.textContent ?? '', query)) {
        const range = new Range();
        range.setStart(text, start);
        range.setEnd(text, end);
        ranges.push(range);
      }
    }
    registry.set(name, new Highlight(...ranges));
    return () => {
      registry.delete(name);
    };
  }, [tiles, query]);
  return (
    <ul ref={grid} className={`${catalog.grid} ${list.grid} ${styles.grid}`}>
      {tiles.map((tile) => (
        <li key={tile.slug}>
          <GameTile tile={tile} labels={labels} />
        </li>
      ))}
    </ul>
  );
}

// How long the typing must pause before the new count is read out.
const ANNOUNCE_MS = 600;

/** Reads out the number of results once the typing pauses (not on every key). */
function ResultStatus({ query, count }: { query: string; count: number }) {
  const t = useTranslations('search');
  const [text, setText] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setText(query ? t('results', { count }) : ''), ANNOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, count, t]);
  return (
    <p className="visually-hidden" role="status">
      {text}
    </p>
  );
}
