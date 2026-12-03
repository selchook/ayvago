import type { GameCategory } from '@ayvago/shared';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { PlayIcon, ThumbUpIcon } from '../icons';
import { CoverArt } from './cover-art';
import styles from './catalog.module.css';

// Everything a tile needs, already localized, so the same component renders in server
// components (shelves, grids) and client components (recent, favorites).
export type TileData = {
  slug: string;
  id: string;
  title: string;
  category: GameCategory;
  /** Every category of the game, primary first (the favorites page filters by them). */
  categories: GameCategory[];
  /** Localized category names, primary first (at most three). */
  categoryLabels: string[];
  comingSoon: boolean;
  isNew: boolean;
  /** When the game joined the catalog (ISO date); the list pages' "New" sort reads it. */
  addedAt: string;
  multiplayer: boolean;
  cover: string | null;
  /** In-game screenshot; the pixel themes show it instead of the cover. */
  screenshot: string | null;
  /** Card art (640×360 and 1280×720); the Minimal and Cartoon themes show it instead of the cover. */
  card: string | null;
  card2x: string | null;
  landscape: boolean;
  /** Shown from 20 votes (docs/specs/voting.md §2). */
  likePercent: number | null;
  /** Normalized text the game search matches against. */
  search: string;
};

/** `likes` is an ICU message with a {percent} placeholder, already formatted by the caller. */
export type TileLabels = { comingSoon: string; new: string; multiplayer: string; likes: string };

/**
 * The Minimal and Cartoon themes show the game's card art (falling back to the cover) with a play
 * button on hover and focus. The Arcade theme shows the game's screenshot in its own orientation
 * instead, like the Ayvago Arcade games portal.
 */
export function GameTile({
  tile,
  labels,
  overlay,
}: {
  tile: TileData;
  labels: TileLabels;
  /** Extra content inside the tile, positioned by the caller (the favorites page's best score). */
  overlay?: ReactNode;
}) {
  const shot = tile.screenshot;
  return (
    <Link
      href={`/games/${tile.slug}`}
      className={styles.tile}
      data-shot={shot ? (tile.landscape ? 'landscape' : 'portrait') : undefined}
    >
      <CoverArt
        id={tile.id}
        title={tile.title}
        category={tile.category}
        image={tile.cover}
        card={tile.card}
        card2x={tile.card2x}
      >
        {/* Decorative: the whole tile is the link, named by the title. */}
        {tile.comingSoon ? null : (
          <span className={styles.play}>
            <PlayIcon size={26} />
          </span>
        )}
      </CoverArt>
      {shot ? (
        <span
          className={styles.shot}
          // Landscape cards fill the 9:12 frame with a blurred copy of the screenshot.
          style={{ '--shot': `url("${shot}")` } as React.CSSProperties}
        >
          {/* Hidden (and so never loaded) outside the pixel themes. */}
          <img src={shot} alt="" loading="lazy" decoding="async" />
        </span>
      ) : null}
      <span className={styles.badges}>
        {tile.comingSoon ? (
          <span className={styles.badge} data-kind="soon">
            {labels.comingSoon}
          </span>
        ) : tile.isNew ? (
          <span className={styles.badge} data-kind="new">
            {labels.new}
          </span>
        ) : null}
      </span>
      <span className={styles.tileMeta}>
        <span className={styles.tileTitle}>{tile.title}</span>
        <span className={styles.tileCategory}>
          <span className={styles.tags}>
            {/* First, so the two-row tag area never cuts it off. */}
            {tile.multiplayer ? (
              <span className={styles.tag} data-kind="mp">
                {labels.multiplayer}
              </span>
            ) : null}
            {tile.categoryLabels.map((label, index) => (
              <span key={label} className={styles.tag} data-tone={index}>
                {label}
              </span>
            ))}
          </span>
          {tile.likePercent !== null ? (
            <span className={styles.tileLikes}>
              <ThumbUpIcon size={13} />
              {labels.likes.replace('{percent}', String(tile.likePercent))}
            </span>
          ) : null}
        </span>
      </span>
      {overlay}
    </Link>
  );
}
