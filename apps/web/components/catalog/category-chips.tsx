import type { GameCategory } from '@ayvago/shared';
import { Link } from '@/i18n/navigation';
import { CategoryIcon } from '../category-icon';
import { UsersIcon } from '../icons';
import styles from './catalog.module.css';

/**
 * Quick category pills near the top of the home page (slice 5.46): one per category with games,
 * then multiplayer. One scrolling row; CSS fades its edges where more pills follow (no script).
 */
export function CategoryChips({
  label,
  categories,
  multiplayer,
}: {
  /** The nav's accessible name ("Categories"). */
  label: string;
  categories: { category: GameCategory; href: string; name: string }[];
  multiplayer?: { href: string; name: string };
}) {
  if (categories.length === 0) return null;
  return (
    <nav className={styles.chipsNav} aria-label={label}>
      <ul className={styles.chips}>
        {categories.map(({ category, href, name }) => (
          <li key={category}>
            <Link href={href} className={styles.chip}>
              <span className={styles.chipIcon} aria-hidden="true">
                <CategoryIcon category={category} size={18} />
              </span>
              {name}
            </Link>
          </li>
        ))}
        {multiplayer ? (
          <li>
            <Link href={multiplayer.href} className={styles.chip}>
              <span className={styles.chipIcon} aria-hidden="true">
                <UsersIcon size={18} />
              </span>
              {multiplayer.name}
            </Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
