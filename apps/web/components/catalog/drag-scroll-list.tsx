'use client';

import { useRef } from 'react';
import { useDragScroll } from '@/lib/drag-scroll';

/**
 * A horizontally scrolling `<ul>` a mouse can grab and drag sideways (slice 5.53), for rows
 * rendered by server components such as the category chips.
 */
export function DragScrollList({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLUListElement>(null);
  useDragScroll(ref);
  return (
    <ul ref={ref} className={className}>
      {children}
    </ul>
  );
}
