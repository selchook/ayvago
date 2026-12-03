'use client';

import { useRecent } from '@/lib/library';
import { ClockIcon } from '../icons';
import { GameTile, type TileData, type TileLabels } from './game-tile';
import { ShelfHeader } from './shelf-header';
import { ShelfScroller } from './shelf-scroller';
import styles from './catalog.module.css';

/**
 * "Continue playing": the player's recently played games, first on the home page when any. A
 * first visit has none, and the section is left out rather than shown empty.
 */
export function ContinueShelf({
  title,
  seeAllLabel,
  seeAllName,
  tiles,
  labels,
}: {
  title: string;
  seeAllLabel: string;
  /** The "See all" link's accessible name (the label plus the title). */
  seeAllName: string;
  tiles: TileData[];
  labels: TileLabels;
}) {
  const recent = useRecent();
  const bySlug = new Map(tiles.map((tile) => [tile.slug, tile]));
  const selected = recent.flatMap((entry) => bySlug.get(entry.slug) ?? []);
  if (selected.length === 0) return null;
  return (
    <section className={styles.shelf} aria-labelledby="shelf-continue">
      {/* "See all": the player's own games, most played first (slice 5.27 replaced "Recently
          played"). */}
      <ShelfHeader
        headingId="shelf-continue"
        title={title}
        icon={<ClockIcon />}
        seeAll={{
          href: { pathname: '/most-played', query: { tab: 'mine' } },
          label: seeAllLabel,
          name: seeAllName,
        }}
      />
      <ShelfScroller>
        {selected.map((tile) => (
          <li key={tile.slug}>
            <GameTile tile={tile} labels={labels} />
          </li>
        ))}
      </ShelfScroller>
    </section>
  );
}
