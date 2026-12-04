'use client';

import { useEffect, useState } from 'react';
import styles from './legal-page.module.css';

export type TocItem = { id: string; label: string };

/**
 * The legal pages' "On this page" column on desktops (slice 5.61): a sticky list of the sections
 * that marks the one being read (`aria-current="true"`). An IntersectionObserver watches a band
 * under the top bar; the first section inside it is the current one, and at the very end of the
 * page the last section is, however short it is. Phones get the server-rendered `<details>` list
 * instead (`LegalTocDetails`), so this part never ships behaviour the page depends on.
 */
export function LegalToc({ items, label }: { items: readonly TocItem[]; label: string }) {
  const [current, setCurrent] = useState<string>(items[0]?.id ?? '');

  useEffect(() => {
    const sections = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);
    if (sections.length === 0) return;
    const fromHash = decodeURIComponent(window.location.hash.slice(1));
    if (items.some((item) => item.id === fromHash)) setCurrent(fromHash);

    const inBand = new Set<string>();
    const atEnd = () =>
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    const pick = () => {
      if (atEnd()) {
        setCurrent(sections[sections.length - 1]!.id);
        return;
      }
      const first = sections.find((el) => inBand.has(el.id));
      if (first) setCurrent(first.id);
    };
    const top = document.querySelector('header')?.getBoundingClientRect().bottom ?? 60;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) inBand.add(entry.target.id);
          else inBand.delete(entry.target.id);
        }
        pick();
      },
      // The band: from just under the top bar down to 40% of the screen.
      { rootMargin: `-${Math.round(top) + 8}px 0px -60% 0px`, threshold: 0 },
    );
    for (const el of sections) observer.observe(el);
    const onScroll = () => {
      if (atEnd()) pick();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, [items]);

  return (
    <nav className={styles.toc} aria-label={label} data-testid="legal-toc">
      <p className={styles.tocLabel} aria-hidden="true">
        {label}
      </p>
      <ol className={styles.tocList}>
        {items.map((item) => (
          <li key={item.id}>
            <a
              className={styles.tocLink}
              href={`#${item.id}`}
              aria-current={current === item.id ? 'true' : undefined}
              onClick={() => setCurrent(item.id)}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
