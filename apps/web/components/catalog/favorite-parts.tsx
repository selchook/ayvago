'use client';

import type { GameCategory } from '@ayvago/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import type { FavoriteSort, FavoritesState } from '@/lib/catalog/favorites-view';
import { CategoryIcon } from '../category-icon';
import { CheckIcon, CloseIcon, HeartIcon, InfoIcon, PlayIcon, TrophyIcon } from '../icons';
import { GameTile, type TileData, type TileLabels } from './game-tile';
import { DragScrollList } from './drag-scroll-list';
import { RevealCurrentChip } from './reveal-current-chip';
import catalog from './catalog.module.css';
import styles from './favorites.module.css';
import list from './list.module.css';

// The favorites page's parts (slice 5.49): the toolbar, a favorite's card with its remove
// button and best score, the undo bar, the empty state's three steps and the sync note. They
// only render what they are given; `LibraryList` keeps the state.

// "A–Z" is the list pages' own label; the other two are the favorites page's.
const SORT_LABEL: Record<Exclude<FavoriteSort, 'az'>, 'sortAdded' | 'sortPlayed'> = {
  added: 'sortAdded',
  played: 'sortPlayed',
};

/** How long the undo bar stays (while the pointer or focus is not on it). */
export const UNDO_MS = 6000;

/**
 * The order as the list pages' segmented control, and the categories of the player's favorites
 * as the home page's chips, toggled with `aria-pressed`. Either hides when it has nothing to
 * choose from.
 */
export function FavoritesToolbar({
  sorts,
  state,
  categories,
  shown,
  onChange,
}: {
  sorts: FavoriteSort[];
  state: FavoritesState;
  /** The favorites' categories with localized names; none or one hides the filter. */
  categories: { category: GameCategory; name: string }[];
  /** Games shown while a category is chosen (announced in the status line). */
  shown: number;
  onChange: (next: FavoritesState) => void;
}) {
  const t = useTranslations('library');
  const tList = useTranslations('list');
  const sortId = useId();
  const categoryId = useId();
  if (sorts.length < 2 && categories.length < 2) return null;
  return (
    <div className={styles.toolbar}>
      {sorts.length > 1 ? (
        <div className={list.sort}>
          <span id={sortId} className={list.toolbarLabel}>
            {tList('sortLabel')}
          </span>
          <div role="group" aria-labelledby={sortId} className={list.segmented}>
            {sorts.map((sort) => (
              <button
                key={sort}
                type="button"
                className={`${list.segment} ${styles.segment}`}
                aria-pressed={state.sort === sort}
                onClick={() => onChange({ ...state, sort })}
              >
                {sort === 'az' ? tList('sortAz') : t(SORT_LABEL[sort])}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {categories.length > 1 ? (
        <div role="group" aria-labelledby={categoryId} className={styles.categories}>
          <span id={categoryId} className="visually-hidden">
            {t('categoryLabel')}
          </span>
          <DragScrollList className={`${catalog.chips} ${styles.chips}`}>
            <li>
              <button
                type="button"
                className={catalog.chip}
                aria-pressed={state.category === null}
                onClick={() => onChange({ ...state, category: null })}
              >
                <span className={catalog.chipIcon} aria-hidden="true">
                  <HeartIcon size={18} filled />
                </span>
                {t('filterAll')}
              </button>
            </li>
            {categories.map(({ category, name }) => (
              <li key={category}>
                <button
                  type="button"
                  className={catalog.chip}
                  aria-pressed={state.category === category}
                  onClick={() => onChange({ ...state, category })}
                >
                  <span className={catalog.chipIcon} aria-hidden="true">
                    <CategoryIcon category={category} size={18} />
                  </span>
                  {name}
                </button>
              </li>
            ))}
          </DragScrollList>
          <RevealCurrentChip selector='[aria-pressed="true"]' watch={state.category} />
        </div>
      ) : null}
      {/* Announces the new count when a category narrows the list. */}
      <p className={list.shown} role="status">
        {state.category ? tList('shown', { count: shown }) : null}
      </p>
    </div>
  );
}

/**
 * One favorite: the game's tile with the player's best score over its art, and a remove button
 * (a filled heart) over its top end corner. The button sits beside the tile's link, never in it.
 */
export function FavoriteCard({
  tile,
  labels,
  best,
  onRemove,
}: {
  tile: TileData;
  labels: TileLabels;
  /** The player's best, already formatted for the game; left out when there is none. */
  best?: string;
  /** `keyboard`: the button was pressed with a key (the undo bar then takes the focus). */
  onRemove: (tile: TileData, keyboard: boolean) => void;
}) {
  const t = useTranslations('library');
  const label = t('remove', { title: tile.title });
  return (
    <li className={styles.item}>
      <GameTile
        tile={tile}
        labels={labels}
        overlay={
          best ? (
            <span className={styles.best}>
              <TrophyIcon size={14} />
              <span className="visually-hidden">{t('best')}: </span>
              {best}
            </span>
          ) : undefined
        }
      />
      <button
        type="button"
        className={styles.remove}
        data-remove={tile.slug}
        aria-label={label}
        title={label}
        // A click from a key press (Enter or Space) has no pointer position: detail is 0.
        onClick={(event: MouseEvent<HTMLButtonElement>) => onRemove(tile, event.detail === 0)}
      >
        <HeartIcon size={20} filled />
      </button>
    </li>
  );
}

/**
 * "Removed from favorites" with Undo, at the bottom of the screen for `UNDO_MS`. The timer waits
 * while the pointer or the focus is on the bar; Escape closes it. The message itself is announced
 * by `UndoStatus`, which stays in the page so screen readers hear every change.
 */
export function UndoBar({
  title,
  autoFocus,
  onUndo,
  onDismiss,
}: {
  title: string;
  /** Moves the focus to Undo (the remove button was pressed with a key and is gone). */
  autoFocus?: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  const t = useTranslations('library');
  const undoRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    if (autoFocus) undoRef.current?.focus();
  }, [autoFocus]);

  // One timer per bar; it stops while the bar is hovered or holds the focus and starts over after.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const start = () => {
      stop();
      timer = setTimeout(() => dismissRef.current(), UNDO_MS);
    };
    const stop = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const resume = () => {
      if (!bar.matches(':hover') && !bar.contains(document.activeElement)) start();
    };
    // The focus has not moved on yet while focusout runs.
    const resumeLater = () => setTimeout(resume, 0);
    bar.addEventListener('pointerenter', stop);
    bar.addEventListener('focusin', stop);
    bar.addEventListener('pointerleave', resume);
    bar.addEventListener('focusout', resumeLater);
    if (bar.contains(document.activeElement)) stop();
    else start();
    return () => {
      stop();
      bar.removeEventListener('pointerenter', stop);
      bar.removeEventListener('focusin', stop);
      bar.removeEventListener('pointerleave', resume);
      bar.removeEventListener('focusout', resumeLater);
    };
  }, [title]);

  return (
    <div
      ref={barRef}
      className={styles.undo}
      data-testid="undo-bar"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onDismiss();
      }}
    >
      <span className={styles.undoIcon} aria-hidden="true">
        <HeartIcon size={18} />
      </span>
      <p className={styles.undoText}>{t('removed', { title })}</p>
      <button ref={undoRef} type="button" className={styles.undoAction} onClick={onUndo}>
        {t('undo')}
      </button>
      <button
        type="button"
        className={styles.undoClose}
        aria-label={t('dismiss')}
        title={t('dismiss')}
        onClick={onDismiss}
      >
        <CloseIcon size={18} />
      </button>
    </div>
  );
}

/** The live region that announces a removal; it stays in the page between removals. */
export function UndoStatus({ title }: { title: string | null }) {
  const t = useTranslations('library');
  return (
    <p className="visually-hidden" role="status">
      {title ? t('removed', { title }) : null}
    </p>
  );
}

/** The empty state's three steps: open a game, tap the heart, find it here. */
export function FavoritesHowTo() {
  const t = useTranslations('library');
  const steps: { icon: ReactNode; text: string }[] = [
    { icon: <PlayIcon size={16} />, text: t('howToOpen') },
    { icon: <HeartIcon size={16} filled />, text: t('howToHeart') },
    { icon: <CheckIcon size={16} />, text: t('howToFind') },
  ];
  return (
    <ol className={styles.steps} aria-label={t('howToLabel')}>
      {steps.map(({ icon, text }, index) => (
        <li key={text} className={styles.step} data-step={index + 1}>
          <span className={styles.stepIcon} aria-hidden="true">
            {icon}
          </span>
          {text}
        </li>
      ))}
    </ol>
  );
}

/** Where the favorites live: this browser, a guest account on this device, or the account. */
export type SyncKind = 'local' | 'guest' | 'account';

/**
 * The sync note as an info card. Local and guest favorites get a link to sign in (the profile
 * page holds the sign-in buttons); `signIn` is left out where signing in is not possible.
 */
export function SyncNote({ kind, signIn = true }: { kind: SyncKind; signIn?: boolean }) {
  const t = useTranslations('library');
  const text =
    kind === 'account' ? t('syncAccount') : kind === 'guest' ? t('syncGuest') : t('syncLocal');
  return (
    <div className={styles.sync} data-kind={kind} data-testid="sync-note">
      <span className={styles.syncIcon} aria-hidden="true">
        <InfoIcon size={18} />
      </span>
      <p className={styles.syncText}>
        {text}
        {kind !== 'account' && signIn ? (
          <>
            {' '}
            <Link
              href={kind === 'guest' ? '/profile#account' : '/profile'}
              className={styles.syncLink}
            >
              {t('syncSignIn')}
            </Link>
          </>
        ) : null}
      </p>
    </div>
  );
}
