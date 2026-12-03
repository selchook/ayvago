import type { ComponentProps, ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { ChevronRightIcon } from '../icons';
import styles from './catalog.module.css';

type Href = ComponentProps<typeof Link>['href'];

/**
 * A home page section heading (slice 5.46): a small icon tile, the title and, when the section
 * has a page of its own, a "See all" pill. Hook-free, so server shelves and the client "Continue
 * playing" shelf share it.
 */
export function ShelfHeader({
  headingId,
  title,
  icon,
  seeAll,
}: {
  headingId: string;
  title: string;
  icon: ReactNode;
  /** `name` is the link's accessible name: the visible "See all" plus the section title. */
  seeAll?: { href: Href; label: string; name: string };
}) {
  return (
    <div className={styles.shelfHeader}>
      <h2 id={headingId} className={styles.shelfTitle}>
        <span className={styles.shelfIcon} aria-hidden="true">
          {icon}
        </span>
        <span>{title}</span>
      </h2>
      {seeAll ? (
        <Link href={seeAll.href} className={styles.seeAll} aria-label={seeAll.name}>
          <span>{seeAll.label}</span>
          <ChevronRightIcon size={16} />
        </Link>
      ) : null}
    </div>
  );
}
