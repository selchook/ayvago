'use client';

import { useFavorites } from '@/lib/library';
import { HeartIcon } from '../icons';
import { EmptyState } from './empty-state';
import { GameGrid } from './game-grid';
import type { TileData, TileLabels } from './game-tile';

// Renders the player's favorite games from this browser's library (synced with the account).
export function LibraryList({
  tiles,
  labels,
  emptyTitle,
  emptyText,
  browseLabel,
}: {
  tiles: TileData[];
  labels: TileLabels;
  emptyTitle: string;
  emptyText: string;
  browseLabel: string;
}) {
  const slugs = useFavorites();
  const bySlug = new Map(tiles.map((tile) => [tile.slug, tile]));
  const selected = slugs.flatMap((slug) => bySlug.get(slug) ?? []);

  if (selected.length === 0) {
    return (
      <EmptyState
        icon={<HeartIcon size={30} />}
        title={emptyTitle}
        text={emptyText}
        action={{ href: '/', label: browseLabel }}
      />
    );
  }
  return <GameGrid tiles={selected} labels={labels} />;
}
