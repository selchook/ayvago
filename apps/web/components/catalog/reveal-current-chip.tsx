'use client';

import { useEffect, useRef } from 'react';

/**
 * Scrolls the chip row so the current page's pill is in view (slice 5.47): on a phone the row
 * scrolls sideways and "Word" would otherwise sit off screen. Only the row moves, never the page.
 */
export function RevealCurrentChip() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const row = ref.current?.closest('nav')?.querySelector('ul');
    const chip = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !chip) return;
    const rowBox = row.getBoundingClientRect();
    const chipBox = chip.getBoundingClientRect();
    if (chipBox.left >= rowBox.left && chipBox.right <= rowBox.right) return;
    row.scrollLeft += chipBox.left - rowBox.left - (rowBox.width - chipBox.width) / 2;
  }, []);
  return <span ref={ref} hidden />;
}
