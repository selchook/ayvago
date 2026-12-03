'use client';

import { CoverArt } from '../catalog/cover-art';
import type { AdminGame } from './admin-view';
import styles from './admin.module.css';

/**
 * A small 16:9 picture of a game (slice 5.55): its card art, else its cover, else the generated
 * gradient with the category icon; a game that left the catalog gets the gradient of its id.
 * Decorative: the game's name is always written next to it.
 */
export function GameThumb({
  game,
  id,
  size = 'md',
}: {
  game: AdminGame | undefined;
  id: string;
  size?: 'sm' | 'md';
}) {
  return (
    <span className={styles.thumb} data-size={size} aria-hidden="true">
      <CoverArt
        id={id}
        title={game?.title ?? id}
        category={game?.art.category ?? 'arcade'}
        image={game?.art.cover ?? null}
        card={game?.art.card ?? null}
        card2x={game?.art.card2x ?? null}
        sizes={size === 'sm' ? '64px' : '128px'}
        plain
      />
    </span>
  );
}
