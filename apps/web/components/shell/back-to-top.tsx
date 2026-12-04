'use client';

import { ArrowUpIcon } from '../icons';
import { MAIN_CONTENT_ID } from './main-id';
import styles from './shell.module.css';

/**
 * Scrolls back to the top (smoothly unless the player asked for reduced motion) and moves focus
 * to the main content, as the skip link does, so a keyboard or screen reader user continues
 * from the top of the page instead of from the footer.
 */
export function scrollToTop(win: Window = window) {
  const reduced = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  win.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  const main = win.document.getElementById(MAIN_CONTENT_ID);
  if (!main) return;
  // Focusable only for this move: a lasting tabindex would let every click on blank page space
  // focus the whole main landmark.
  if (!main.hasAttribute('tabindex')) {
    main.setAttribute('tabindex', '-1');
    main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
  }
  main.focus({ preventScroll: true });
}

/** The footer's "Back to top" button (slice 5.57). */
export function BackToTop({ label }: { label: string }) {
  return (
    <button
      type="button"
      className={styles.backToTop}
      onClick={() => scrollToTop()}
      data-testid="back-to-top"
    >
      <ArrowUpIcon size={16} strokeWidth={2.5} />
      <span>{label}</span>
    </button>
  );
}
