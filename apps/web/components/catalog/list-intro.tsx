'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ChevronRightIcon } from '../icons';
import styles from './list.module.css';

/**
 * A list page's intro (slice 5.47). The whole text is in the server HTML (search engines and
 * screen readers read all of it); on screen CSS clamps it to two lines and "Read more" opens it.
 * The button hides itself when the text fits in two lines anyway (a wide screen, a short intro).
 */
export function ListIntro({
  text,
  more,
  less,
}: {
  text: string;
  /** "Read more" / "Show less". */
  more: string;
  less: string;
}) {
  const id = useId();
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [fits, setFits] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || open) return;
    const measure = () => setFits(element.scrollHeight <= element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [open]);

  return (
    <div className={styles.intro}>
      <p ref={ref} id={id} className={styles.introText} data-open={open ? '' : undefined}>
        {text}
      </p>
      {fits && !open ? null : (
        <button
          type="button"
          className={styles.readMore}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((value) => !value)}
        >
          <span>{open ? less : more}</span>
          <ChevronRightIcon size={16} />
        </button>
      )}
    </div>
  );
}
