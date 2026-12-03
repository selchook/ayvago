import type { GameCategory } from '@ayvago/shared';
import { Link } from '@/i18n/navigation';
import { CategoryIcon } from '../category-icon';
import { ChevronRightIcon, UsersIcon } from '../icons';
import styles from './list.module.css';

export type CategoryCard = {
  category: GameCategory | 'multiplayer';
  href: string;
  name: string;
  /** "38 games". */
  count: string;
};

/**
 * "More categories" under a list page's grid (slice 5.47): a card per other category with its
 * icon, name and game count, so a player who reached the end of the list can go on browsing.
 */
export function CategoryCards({
  headingId,
  title,
  cards,
}: {
  headingId: string;
  title: string;
  cards: CategoryCard[];
}) {
  if (cards.length === 0) return null;
  return (
    <section className={styles.more} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.moreTitle}>
        {title}
      </h2>
      <ul className={styles.cards}>
        {cards.map(({ category, href, name, count }) => (
          <li key={category}>
            <Link href={href} className={styles.card}>
              <span className={styles.cardIcon} aria-hidden="true">
                {category === 'multiplayer' ? (
                  <UsersIcon size={22} />
                ) : (
                  <CategoryIcon category={category} size={22} />
                )}
              </span>
              <span className={styles.cardText}>
                <span className={styles.cardName}>{name}</span>
                <span className={styles.cardCount}>{count}</span>
              </span>
              <span className={styles.cardArrow} aria-hidden="true">
                <ChevronRightIcon size={18} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
