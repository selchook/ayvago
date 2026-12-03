'use client';

import { likePercent } from '@ayvago/shared';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { filterRows } from '@/lib/admin/panel';
import { gameNumbers, type GameNumbers } from '@/lib/admin/queries';
import { ShelfHeader } from '../catalog/shelf-header';
import { CloseIcon, JoystickIcon, SearchIcon, ThumbDownIcon, ThumbUpIcon } from '../icons';
import { LoadError, Skeleton, useLoad } from './admin-parts';
import type { AdminGame } from './admin-view';
import styles from './admin.module.css';
import { GameThumb } from './game-thumb';
import { SortableTh } from './sortable-th';
import { useTableSort } from './use-table-sort';

/** The live games and their numbers (slice 2.3; a filter, thumbnails and a sticky header since 5.55). */
export function GamesPanel({
  games,
  onPlays,
}: {
  games: AdminGame[];
  /** The plays of the last 7 days over every game, for the overview, once loaded. */
  onPlays: (plays: number) => void;
}) {
  const t = useTranslations('admin');
  const load = useCallback(() => gameNumbers(games.map((g) => g.gameId)), [games]);
  const { data, error, reload } = useLoad(load);
  useEffect(() => {
    if (data) onPlays(Object.values(data).reduce((sum, n) => sum + (n?.plays7d ?? 0), 0));
  }, [data, onPlays]);
  return (
    <section className={styles.card} aria-labelledby="games-heading" data-testid="games-panel">
      <ShelfHeader headingId="games-heading" title={t('games.title')} icon={<JoystickIcon />} />
      <p className={styles.note}>{t('games.intro')}</p>
      {error ? (
        <LoadError onRetry={reload} />
      ) : !data ? (
        <Skeleton kind="rows" count={6} />
      ) : (
        <GamesTable games={games} data={data} />
      )}
    </section>
  );
}

type GameRow = { game: AdminGame; numbers: GameNumbers | undefined };

/**
 * The games and their numbers, in catalog order until a column heading is clicked (slice 5.25),
 * narrowed by a filter on the name or id (slice 5.55). Exported for the component test.
 */
export function GamesTable({
  games,
  data,
  initialQuery = '',
}: {
  games: AdminGame[];
  data: Record<string, GameNumbers | undefined>;
  /** The filter's first text (the component test renders a filtered table). */
  initialQuery?: string;
}) {
  const t = useTranslations('admin');
  const format = useFormatter();
  const [query, setQuery] = useState(initialQuery);
  const rows = useMemo<GameRow[]>(
    () => games.map((game) => ({ game, numbers: data[game.gameId] })),
    [games, data],
  );
  const sort = useTableSort('games', rows, {
    game: { kind: 'text', value: (r) => r.game.title },
    plays7d: { kind: 'number', value: (r) => r.numbers?.plays7d ?? 0 },
    // all votes cast, likes and dislikes together
    votes: {
      kind: 'number',
      value: (r) => (r.numbers?.likes ?? 0) + (r.numbers?.dislikes ?? 0),
    },
    quality: { kind: 'number', value: (r) => r.numbers?.qualityScore ?? null },
    trend: { kind: 'number', value: (r) => r.numbers?.trendScore ?? null },
  });
  const shown = useMemo(
    () => filterRows(sort.rows, query, (r) => [r.game.title, r.game.gameId]),
    [sort.rows, query],
  );
  const score = (value: number | null) =>
    value === null ? '–' : format.number(value, { maximumFractionDigits: 3 });
  const filtered = query.trim() !== '';

  return (
    <div className={styles.tableBlock}>
      <div className={styles.tableTools}>
        <label className={styles.searchField}>
          <SearchIcon size={18} />
          <span className="visually-hidden">{t('games.filter')}</span>
          <input
            type="search"
            value={query}
            placeholder={t('games.filterPlaceholder')}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && query) {
                event.preventDefault();
                setQuery('');
              }
            }}
          />
          {query ? (
            <button
              type="button"
              className={styles.clearButton}
              aria-label={t('games.clearFilter')}
              onClick={() => setQuery('')}
            >
              <CloseIcon size={16} />
            </button>
          ) : null}
        </label>
        <p className={styles.shown} role="status" data-testid="games-shown">
          {filtered
            ? t('games.shown', { shown: shown.length, total: rows.length })
            : t('games.count', { count: rows.length })}
        </p>
      </div>
      <div className={styles.tableWrap} data-scroll="">
        <table className={styles.table}>
          <thead>
            <tr>
              <SortableTh label={t('games.game')} {...sort.heading('game')} />
              <SortableTh
                label={t('games.plays7d')}
                className={styles.num}
                {...sort.heading('plays7d')}
              />
              <SortableTh
                label={t('games.votes')}
                className={styles.num}
                {...sort.heading('votes')}
              />
              <SortableTh
                label={t('games.quality')}
                className={styles.num}
                {...sort.heading('quality')}
              />
              <SortableTh
                label={t('games.trend')}
                className={styles.num}
                {...sort.heading('trend')}
              />
            </tr>
          </thead>
          <tbody>
            {shown.map(({ game: g, numbers: n }) => {
              const percent = n ? likePercent(n.likes, n.dislikes) : null;
              return (
                <tr key={g.gameId}>
                  <th scope="row">
                    <span className={styles.gameCell}>
                      <GameThumb game={g} id={g.gameId} size="sm" />
                      <span className={styles.gameName}>
                        <span>{g.title}</span>
                        <span className={styles.tag}>{g.gameId}</span>
                      </span>
                    </span>
                  </th>
                  <td className={styles.num}>{format.number(n?.plays7d ?? 0)}</td>
                  <td className={styles.num}>
                    <span className={styles.votes}>
                      <span className={styles.vote} data-kind="up">
                        <ThumbUpIcon size={15} />
                        <span className="visually-hidden">{t('games.likes')}</span>
                        {format.number(n?.likes ?? 0)}
                      </span>
                      <span className={styles.vote} data-kind="down">
                        <ThumbDownIcon size={15} />
                        <span className="visually-hidden">{t('games.dislikes')}</span>
                        {format.number(n?.dislikes ?? 0)}
                      </span>
                      <span className={styles.liked}>
                        {percent !== null ? t('games.liked', { percent }) : '–'}
                      </span>
                    </span>
                  </td>
                  <td className={styles.num}>{score(n?.qualityScore ?? null)}</td>
                  <td className={styles.num}>{score(n?.trendScore ?? null)}</td>
                </tr>
              );
            })}
            {shown.length === 0 ? (
              <tr>
                <td colSpan={5} className={styles.noMatch}>
                  {t('games.noMatch', { query: query.trim() })}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
