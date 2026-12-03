import type { ReactNode } from 'react';
import { ListIntro } from './list-intro';
import styles from './list.module.css';

// Intros longer than this are clamped to two lines with "Read more"; shorter ones always fit.
const CLAMP_FROM = 120;

/**
 * The header of a list page (slice 5.47): the page's icon in a large tile, the title, the game
 * count as a chip and the intro on a soft accent backdrop. Hook-free, so the server list pages and
 * the favorites page share it.
 */
export function ListHero({
  title,
  icon,
  count,
  intro,
  readMore,
  readLess,
}: {
  title: string;
  icon: ReactNode;
  /** "38 games"; left out where the count is only known in the browser. */
  count?: string;
  intro?: string;
  readMore?: string;
  readLess?: string;
}) {
  return (
    <header className={styles.hero}>
      <span className={styles.heroIcon} aria-hidden="true">
        {icon}
      </span>
      <div className={styles.heroHead}>
        <h1 className={styles.heroTitle}>{title}</h1>
        {count ? <p className={styles.count}>{count}</p> : null}
      </div>
      {intro ? (
        intro.length > CLAMP_FROM && readMore && readLess ? (
          <ListIntro text={intro} more={readMore} less={readLess} />
        ) : (
          <div className={styles.intro}>
            <p className={styles.introText} data-open="">
              {intro}
            </p>
          </div>
        )
      ) : null}
    </header>
  );
}
