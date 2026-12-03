'use client';

import { useEffect, useRef } from 'react';

/**
 * Scrolls the chip row so the current page's pill is in view (slice 5.47): on a phone the row
 * scrolls sideways and "Word" would otherwise sit off screen. Only the row moves, never the page.
 * The favorites page's category filter (slice 5.49) reveals its pressed pill the same way, again
 * whenever `watch` changes. It looks for the row next to it, in the same parent.
 */
export function RevealCurrentChip({
  selector = '[aria-current="page"]',
  watch,
}: {
  selector?: string;
  watch?: unknown;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const row = ref.current?.parentElement?.querySelector('ul');
    const chip = row?.querySelector<HTMLElement>(selector);
    if (!row || !chip) return;
    const rowBox = row.getBoundingClientRect();
    const chipBox = chip.getBoundingClientRect();
    if (chipBox.left >= rowBox.left && chipBox.right <= rowBox.right) return;
    row.scrollLeft += chipBox.left - rowBox.left - (rowBox.width - chipBox.width) / 2;
  }, [selector, watch]);
  return <span ref={ref} hidden />;
}
