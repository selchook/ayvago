import type { ComponentProps, ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import styles from './list.module.css';

type Href = ComponentProps<typeof Link>['href'];

/** A link to another page, or (in client components) a button that acts on this one. */
type EmptyAction =
  | { href: Href; label: string }
  | { onClick: () => void; label: string; icon?: ReactNode; disabled?: boolean };

/**
 * A friendly empty list (slice 5.47): an icon tile, a short title, one line of help and a call
 * to action. Hook-free, so client lists (favorites, your most played) render it. The game lobby
 * (slice 5.51) uses a button action ("Open a table") and the same card for its error states.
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
  action: EmptyAction;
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
      {'href' in action ? (
        <Link href={action.href} className={styles.emptyAction}>
          {action.label}
        </Link>
      ) : (
        <button
          type="button"
          className={styles.emptyAction}
          onClick={action.onClick}
          disabled={action.disabled}
        >
          {action.icon}
          {action.label}
        </button>
      )}
    </div>
  );
}
