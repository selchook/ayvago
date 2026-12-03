import type { ComponentProps, ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import styles from './list.module.css';

type Href = ComponentProps<typeof Link>['href'];

/**
 * A friendly empty list (slice 5.47): an icon tile, a short title, one line of help and a call
 * to action. Hook-free, so client lists (favorites, your most played) render it.
 */
export function EmptyState({
  icon,
  title,
  text,
  action,
  children,
}: {
  icon: ReactNode;
  /** Left out where the line of help says it all. */
  title?: string;
  text: string;
  action: { href: Href; label: string };
  /** Extra help between the text and the action (the favorites page's three steps). */
  children?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon} aria-hidden="true">
        {icon}
      </span>
      {title ? <p className={styles.emptyTitle}>{title}</p> : null}
      <p className={styles.emptyText}>{text}</p>
      {children}
      <Link href={action.href} className={styles.emptyAction}>
        {action.label}
      </Link>
    </div>
  );
}
