'use client';

// A client component on purpose, although it has no state (like `CoverArt`): a server component
// puts a preload hint for every eager image into its RSC payload, and the footer's About link is
// on every page, so Next's viewport prefetch would download this art all over the site. Rendered
// here, the images only load on a real visit to the About page.
import type { HeroArt } from '@/lib/about/about';
import styles from './about.module.css';

// Rendered width of a collage card: about a third of a phone, at most ~260 px elsewhere.
const HERO_ART_SIZES = '(max-width: 639px) 36vw, 260px';

/** Card art of a few games, fanned out. Decorative: the games are named further down the page. */
export function HeroCollage({ art }: { art: HeroArt[] }) {
  return (
    <div className={styles.collage} aria-hidden="true">
      {art.map((item, index) => (
        <span key={item.slug} className={styles.collageCard}>
          <img
            src={item.card}
            srcSet={item.card2x ? `${item.card} 640w, ${item.card2x} 1280w` : undefined}
            sizes={HERO_ART_SIZES}
            width={640}
            height={360}
            alt=""
            // The hero is the only eager art; phones hide the fourth card, so it stays lazy.
            loading={index < 3 ? 'eager' : 'lazy'}
            decoding="async"
          />
        </span>
      ))}
    </div>
  );
}
