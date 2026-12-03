import type { ComponentProps } from 'react';
import { CategoryChips } from '@/components/catalog/category-chips';
import { PlayIcon, ThumbUpIcon, UsersIcon } from '@/components/icons';
import styles from './game.module.css';

type ChipsProps = ComponentProps<typeof CategoryChips>;

/**
 * The details header under the game toolbar (slice 5.48): the page's `h1`, the game's categories
 * (and Multiplayer) as the home page's chips, and a row of facts: players, the share of likes and
 * the plays, each only when the catalog or the hourly rankings know it. Hook-free and given
 * localized text, so it renders anywhere.
 *
 * When the art above the player carries the game's logo, the heading stays for screen readers and
 * search only (owner request, slice 5.24); games without art show it.
 */
export function GameHeader({
  title,
  titleHidden,
  chipsLabel,
  categories,
  multiplayer,
  factsLabel,
  players,
  liked,
  plays,
}: {
  title: string;
  titleHidden: boolean;
  chipsLabel: string;
  categories: ChipsProps['categories'];
  multiplayer?: ChipsProps['multiplayer'];
  factsLabel: string;
  /** "2 players". */
  players: string;
  /** "92% liked"; null hides it. */
  liked: string | null;
  /** "1.2K plays"; null hides it. */
  plays: string | null;
}) {
  return (
    <header className={styles.gameHeader} data-testid="game-header">
      <h1 className={titleHidden ? 'visually-hidden' : styles.gameTitle}>{title}</h1>
      <div className={styles.headerRow}>
        <CategoryChips label={chipsLabel} categories={categories} multiplayer={multiplayer} />
        <ul className={styles.facts} aria-label={factsLabel}>
          <li>
            <UsersIcon size={16} />
            {players}
          </li>
          {liked ? (
            <li data-fact="liked">
              <ThumbUpIcon size={16} />
              {liked}
            </li>
          ) : null}
          {plays ? (
            <li data-fact="plays">
              <PlayIcon size={14} />
              {plays}
            </li>
          ) : null}
        </ul>
      </div>
    </header>
  );
}
