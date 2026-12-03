'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useState } from 'react';
import { medal } from '@/lib/catalog/most-played';
import {
  canFilterMultiplayer,
  listQuery,
  parseListQuery,
  viewTiles,
  type ListSort,
  type ListState,
} from '@/lib/catalog/list-view';
import { UsersIcon } from '../icons';
import { GameTile, type TileData, type TileLabels } from './game-tile';
import catalog from './catalog.module.css';
import styles from './list.module.css';

const SORT_LABEL: Record<ListSort, 'sortPopular' | 'sortNew' | 'sortAz'> = {
  popular: 'sortPopular',
  new: 'sortNew',
  az: 'sortAz',
};

/**
 * The grid of a list page with its sort and filter (slice 5.47). The server renders the page's
 * own order (the first of `sorts`); after hydration the address (`?sort=`, `?mp=1`) may ask for
 * another, and every change is written back to it without a navigation.
 */
export function ListBrowser({
  tiles,
  labels,
  sorts = [],
  ranked = false,
}: {
  tiles: TileData[];
  labels: TileLabels;
  /** The orders the page offers, its own (server) order first; none or one hides the control. */
  sorts?: ListSort[];
  /** Rank chips with medals on the top three while the "popular" order is shown. */
  ranked?: boolean;
}) {
  const t = useTranslations('list');
  const tRank = useTranslations('mostPlayed');
  const locale = useLocale();
  const labelId = useId();
  const filterable = sorts.length > 0 && canFilterMultiplayer(tiles);
  const [state, setState] = useState<ListState>({
    sort: sorts[0] ?? 'popular',
    multiplayerOnly: false,
  });

  // The address is read after hydration, so the server HTML and the first render always match.
  useEffect(() => {
    if (sorts.length === 0) return;
    setState(parseListQuery(window.location.search, sorts, filterable));
  }, [sorts, filterable]);

  function update(next: ListState) {
    setState(next);
    const url = new URL(window.location.href);
    url.search = listQuery(url.search, next, sorts);
    window.history.replaceState(window.history.state, '', url);
  }

  const shown = useMemo(
    () => viewTiles(tiles, state, sorts, locale),
    [tiles, state, sorts, locale],
  );
  const showRanks = ranked && state.sort === 'popular';

  return (
    <>
      {sorts.length > 1 || filterable ? (
        <div className={styles.toolbar}>
          {sorts.length > 1 ? (
            <div className={styles.sort}>
              <span id={labelId} className={styles.toolbarLabel}>
                {t('sortLabel')}
              </span>
              <div role="group" aria-labelledby={labelId} className={styles.segmented}>
                {sorts.map((sort) => (
                  <button
                    key={sort}
                    type="button"
                    className={styles.segment}
                    aria-pressed={state.sort === sort}
                    onClick={() => update({ ...state, sort })}
                  >
                    {t(SORT_LABEL[sort])}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {filterable ? (
            <button
              type="button"
              className={styles.filter}
              aria-pressed={state.multiplayerOnly}
              onClick={() => update({ ...state, multiplayerOnly: !state.multiplayerOnly })}
            >
              <span className={styles.filterIcon} aria-hidden="true">
                <UsersIcon size={16} />
              </span>
              {t('multiplayerOnly')}
            </button>
          ) : null}
          {/* Announces the new count when the filter changes the list. */}
          <p className={styles.shown} role="status">
            {state.multiplayerOnly ? t('shown', { count: shown.length }) : null}
          </p>
        </div>
      ) : null}
      <ul className={`${catalog.grid} ${styles.grid}`}>
        {shown.map((tile, index) => {
          const rank = index + 1;
          const chip = showRanks && rank <= 3;
          return (
            <li
              key={tile.slug}
              className={chip ? catalog.rankedItem : undefined}
              data-medal={chip ? medal(rank) : undefined}
            >
              <GameTile tile={tile} labels={labels} />
              {chip ? (
                <span className={catalog.rank}>
                  <span className="visually-hidden">{tRank('rank', { rank })}</span>
                  <span aria-hidden="true">{rank}</span>
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
