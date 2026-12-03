import type { ReactNode } from 'react';
import { ListIntro } from './list-intro';
import styles from './list.module.css';

// Intros longer than this are clamped to two lines with "Read more"; shorter ones always fit.
const CLAMP_FROM = 120;

/**
 * The header of a list page (slice 5.47): the page's icon in a large tile, the title, the game
 * count as a chip and the intro on a soft accent backdrop. Hook-free, so the server list pages and
 * the favorites page share it. The game lobby (slice 5.51) shows the game's card art in the tile
 * (`art`) and its live chips and actions under the intro (`children`).
 */
export function ListHero({
  title,
  icon,
  count,
  intro,
  readMore,
  readLess,
  art = false,
  children,
}: {
  title: string;
  icon: ReactNode;
  /** The tile holds 16:9 art (a game's card) rather than an icon. */
  art?: boolean;
  /** A row under the intro: chips, actions. */
  children?: ReactNode;
  /** "38 games"; left out where the count is only known in the browser. */
  count?: string;
  intro?: string;
  readMore?: string;
  readLess?: string;
}) {
  return (
    <header className={styles.hero} data-extra={children ? '' : undefined}>
      <span className={styles.heroIcon} data-art={art ? '' : undefined} aria-hidden="true">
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
      {children ? <div className={styles.heroExtra}>{children}</div> : null}
    </header>
  );
}
