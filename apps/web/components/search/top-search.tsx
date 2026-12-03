'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';
import {
  buildSearchIndex,
  highlightParts,
  searchGames,
  type GroupNames,
  type SearchSource,
} from '@/lib/catalog/search';
import { SearchIcon } from '../icons';
import styles from './search.module.css';

/** A game the top bar can suggest: what the search matches, and the line under its title. */
export type SearchEntry = SearchSource & { meta: string };

const MAX_SUGGESTIONS = 6;

// Top-bar search (tablet and desktop; phones use the search icon in the top bar). An ARIA
// combobox (slice 5.50): while the player types, a listbox suggests the best matching games with
// the query marked, and "See all results" last. Arrow keys move through the options while the
// focus stays in the field; Enter opens the chosen game, or the search page with every result;
// Escape closes the list, then clears the field. Works without JS as a plain GET form.
export function TopSearch({ games, names }: { games: SearchEntry[]; names: GroupNames }) {
  const t = useTranslations('search');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLFormElement>(null);
  const listId = useId();
  const optionId = (index: number) => `${listId}-${index}`;

  const index = useMemo(() => buildSearchIndex(games, names), [games, names]);
  const bySlug = useMemo(() => new Map(games.map((game) => [game.slug, game])), [games]);
  const trimmed = query.trim();
  const hits = useMemo(() => (trimmed ? searchGames(index, trimmed) : []), [index, trimmed]);
  const suggestions = hits.slice(0, MAX_SUGGESTIONS).flatMap(({ slug }) => {
    const game = bySlug.get(slug);
    return game ? [game] : [];
  });
  // The games, then "See all results".
  const optionCount = suggestions.length + 1;
  const expanded = open && trimmed.length > 0;

  // Closes the suggestions on a click or tap outside, and after navigating.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);
  useEffect(() => {
    setOpen(false);
    setQuery('');
    setActive(-1);
  }, [pathname]);

  // The search page has its own, larger field.
  if (pathname === '/search') return null;

  function searchAll() {
    setOpen(false);
    router.push({ pathname: '/search', query: trimmed ? { q: trimmed } : {} });
  }

  function choose(option: number) {
    const game = suggestions[option];
    if (game) {
      setOpen(false);
      router.push(`/games/${game.slug}`);
    } else searchAll();
  }

  return (
    <form
      ref={root}
      role="search"
      action={`/${locale}/search`}
      className={styles.top}
      onSubmit={(event) => {
        event.preventDefault();
        if (expanded && active >= 0) choose(active);
        else searchAll();
      }}
    >
      <SearchIcon size={18} />
      <input
        type="search"
        name="q"
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
        className={styles.topInput}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setActive(-1)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if (!trimmed) return;
            event.preventDefault();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            setOpen(true);
            // From the field, down goes to the first option and up to the last; both wrap.
            setActive((current) =>
              !expanded || current < 0
                ? step > 0
                  ? 0
                  : optionCount - 1
                : (current + step + optionCount) % optionCount,
            );
          } else if (event.key === 'Escape') {
            event.preventDefault();
            if (expanded) setOpen(false);
            else setQuery('');
            setActive(-1);
          } else if (event.key === 'Tab') {
            setOpen(false);
          }
        }}
        placeholder={t('placeholder')}
        aria-label={t('label')}
        autoComplete="off"
        enterKeyHint="search"
        maxLength={100}
      />
      <div className={styles.suggestions} hidden={!expanded}>
        {expanded && suggestions.length === 0 ? (
          <p className={styles.none}>{t('empty', { query: trimmed })}</p>
        ) : null}
        <ul id={listId} role="listbox" aria-label={t('suggestions')}>
          {expanded
            ? suggestions.map((game, option) => (
                <li
                  key={game.slug}
                  id={optionId(option)}
                  role="option"
                  aria-selected={active === option}
                  className={styles.option}
                  // Keeps the focus in the field, so the list does not close before the click.
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => choose(option)}
                >
                  <strong>
                    {highlightParts(game.titles[0] ?? game.slug, trimmed).map((part, i) =>
                      part.match ? (
                        <mark key={i} className={styles.match}>
                          {part.text}
                        </mark>
                      ) : (
                        part.text
                      ),
                    )}
                  </strong>
                  <span>{game.meta}</span>
                </li>
              ))
            : null}
          {expanded ? (
            <li
              id={optionId(suggestions.length)}
              role="option"
              aria-selected={active === suggestions.length}
              className={`${styles.option} ${styles.all}`}
              onPointerDown={(event) => event.preventDefault()}
              onClick={searchAll}
            >
              {t('seeAll', { count: hits.length })}
            </li>
          ) : null}
        </ul>
      </div>
      <p className="visually-hidden" role="status">
        {expanded ? t('suggestionCount', { count: suggestions.length }) : ''}
      </p>
    </form>
  );
}
