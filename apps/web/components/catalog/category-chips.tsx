import type { GameCategory } from '@ayvago/shared';
import { Link } from '@/i18n/navigation';
import { CategoryIcon } from '../category-icon';
import { UsersIcon } from '../icons';
import { DragScrollList } from './drag-scroll-list';
import { RevealCurrentChip } from './reveal-current-chip';
import styles from './catalog.module.css';

/**
 * Quick category pills near the top of the home page (slice 5.46): one per category with games,
 * then multiplayer. One scrolling row; CSS fades its edges where more pills follow (no script).
 * The list pages show the same row as a switcher with their own pill marked (slice 5.47).
 */
export function CategoryChips({
  label,
  categories,
  multiplayer,
  current,
}: {
  /** The nav's accessible name ("Categories"). */
  label: string;
  categories: { category: GameCategory; href: string; name: string }[];
  multiplayer?: { href: string; name: string };
  /** The pill of the page being shown (`aria-current="page"`). */
  current?: GameCategory | 'multiplayer';
}) {
  if (categories.length === 0) return null;
  return (
    <nav className={styles.chipsNav} aria-label={label}>
      <DragScrollList className={styles.chips}>
        {categories.map(({ category, href, name }) => (
          <li key={category}>
            <Link
              href={href}
              className={styles.chip}
              aria-current={current === category ? 'page' : undefined}
            >
              <span className={styles.chipIcon} aria-hidden="true">
                <CategoryIcon category={category} size={18} />
              </span>
              {name}
            </Link>
          </li>
        ))}
        {multiplayer ? (
          <li>
            <Link
              href={multiplayer.href}
              className={styles.chip}
              aria-current={current === 'multiplayer' ? 'page' : undefined}
            >
              <span className={styles.chipIcon} aria-hidden="true">
                <UsersIcon size={18} />
              </span>
              {multiplayer.name}
            </Link>
          </li>
        ) : null}
      </DragScrollList>
      {current ? <RevealCurrentChip /> : null}
    </nav>
  );
}
