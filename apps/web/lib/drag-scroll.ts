'use client';

import { useEffect, useRef, type RefObject } from 'react';

// Mouse drag-to-scroll for the horizontal rows (slice 5.53, owner request): shelves, the home
// spotlight and the category chip rows. Touch screens and trackpads already scroll these rows
// natively; a mouse could only use the arrow buttons or shift+wheel. Now a mouse can grab a row
// and drag it sideways, and it glides on a little after release, settling on a snap point when the
// row snaps.
//
// - Only a mouse's main button starts a drag (touch and pen keep their native scrolling); it
//   becomes a drag after DRAG_THRESHOLD px, so a plain click on a tile still opens it.
// - While dragging the row has `data-dragging`: CSS turns snapping off and shows the grabbing
//   cursor. The click that ends a drag is swallowed, so dropping on a tile does not open it.
// - Native drag-and-drop of links and images is turned off inside the row (it would steal the
//   pointer).

/** Movement in px before a press becomes a drag. */
export const DRAG_THRESHOLD = 6;
/** How far ahead (ms) the release speed carries the row. */
const GLIDE_MS = 220;
/** Fastest release speed (px/ms) the glide follows, so a flick does not fling a row to its end. */
const MAX_SPEED = 2.5;
/** Longest wait for the glide to end before snapping is turned back on. */
const SETTLE_MS = 700;

export type DragScrollOptions = {
  /**
   * Move at most one snap point per drag, like a slideshow (the spotlight). A drag past
   * `pageThreshold` of the row's width moves to the neighbour in that direction.
   */
  paged?: boolean;
  /** Called when a drag starts (the spotlight holds its auto-advance). */
  onDragStart?: () => void;
};

/** Where the row should settle: the snap point nearest the projected position. */
export function nearestSnap(points: number[], projected: number): number {
  let best = projected;
  let bestDistance = Infinity;
  for (const point of points) {
    const distance = Math.abs(point - projected);
    if (distance < bestDistance) {
      best = point;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Where a paged row should settle: the snap point the drag started from, or its neighbour in the
 * drag's direction once the drag (plus glide) passed a sixth of the row's width.
 */
export function pagedSnap(
  points: number[],
  start: number,
  projected: number,
  width: number,
): number {
  if (points.length === 0) return projected;
  const sorted = [...points].sort((a, b) => a - b);
  const from = sorted.indexOf(nearestSnap(sorted, start));
  const moved = projected - start;
  if (Math.abs(moved) < width / 6) return sorted[from]!;
  const to = Math.max(0, Math.min(sorted.length - 1, from + Math.sign(moved)));
  return sorted[to]!;
}

/** Keeps a scroll position inside the row. */
export function clampScroll(value: number, max: number): number {
  return Math.max(0, Math.min(max, value));
}

function snapPoints(el: HTMLElement): number[] {
  const box = el.getBoundingClientRect();
  const padding = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
  const max = el.scrollWidth - el.clientWidth;
  return Array.from(el.children, (child) => {
    const left = (child as HTMLElement).getBoundingClientRect().left - box.left;
    return clampScroll(el.scrollLeft + left - padding, max);
  });
}

export function useDragScroll(
  ref: RefObject<HTMLElement | null>,
  { paged = false, onDragStart }: DragScrollOptions = {},
) {
  // The latest callback, without re-binding the listeners when a parent passes a new function.
  const dragStartRef = useRef(onDragStart);
  useEffect(() => {
    dragStartRef.current = onDragStart;
  }, [onDragStart]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Marks the row for the grab cursor and the dragging styles in app/globals.css.
    el.dataset.dragScroll = '';

    let pointer: number | null = null;
    let startX = 0;
    let startScroll = 0;
    let dragging = false;
    let snaps = false;
    let samples: { x: number; t: number }[] = [];
    let settleTimer = 0;

    const settle = () => {
      window.clearTimeout(settleTimer);
      el.removeEventListener('scrollend', settle);
      delete el.dataset.dragging;
      delete el.dataset.gliding;
    };

    const swallowClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      if ((event.target as Element).closest('input, textarea, select, [contenteditable]')) return;
      if (el.scrollWidth <= el.clientWidth) return;
      settle();
      pointer = event.pointerId;
      startX = event.clientX;
      startScroll = el.scrollLeft;
      dragging = false;
      samples = [{ x: event.clientX, t: event.timeStamp }];
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      const dx = event.clientX - startX;
      if (!dragging) {
        if (Math.abs(dx) < DRAG_THRESHOLD) return;
        dragging = true;
        snaps = getComputedStyle(el).scrollSnapType !== 'none';
        el.dataset.dragging = '';
        el.setPointerCapture(event.pointerId);
        dragStartRef.current?.();
      }
      event.preventDefault();
      el.scrollLeft = startScroll - dx;
      samples.push({ x: event.clientX, t: event.timeStamp });
      // The release speed comes from the last ~100 ms of movement.
      while (samples.length > 2 && event.timeStamp - samples[0]!.t > 100) samples.shift();
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      pointer = null;
      if (!dragging) return;
      dragging = false;
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
      // The click that follows this release lands on whatever is under the pointer: swallow it.
      el.addEventListener('click', swallowClick, { capture: true, once: true });
      window.setTimeout(() => el.removeEventListener('click', swallowClick, { capture: true }), 0);

      const first = samples[0]!;
      const last = samples[samples.length - 1]!;
      const elapsed = Math.max(1, last.t - first.t);
      const raw = event.type === 'pointercancel' ? 0 : (last.x - first.x) / elapsed;
      const speed = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, raw));
      const max = el.scrollWidth - el.clientWidth;
      const projected = clampScroll(el.scrollLeft - speed * GLIDE_MS, max);
      const target = !snaps
        ? projected
        : paged
          ? pagedSnap(snapPoints(el), startScroll, projected, el.clientWidth)
          : nearestSnap(snapPoints(el), projected);

      // Snapping stays off until the glide ends, so the browser does not jump to a snap point
      // halfway; the glide ends on one anyway.
      el.dataset.gliding = '';
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollTo({ left: target, behavior: reduced ? 'auto' : 'smooth' });
      if (Math.abs(el.scrollLeft - target) < 1) {
        settle();
        return;
      }
      el.addEventListener('scrollend', settle);
      settleTimer = window.setTimeout(settle, SETTLE_MS);
    };

    const onDragStartNative = (event: DragEvent) => event.preventDefault();

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('dragstart', onDragStartNative);
    return () => {
      settle();
      delete el.dataset.dragScroll;
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('dragstart', onDragStartNative);
      el.removeEventListener('click', swallowClick, { capture: true });
    };
  }, [ref, paged]);
}
