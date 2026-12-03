import { GAME_CATEGORIES, type GameCategory, type Locale } from '@ayvago/shared';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import {
  categoryPath,
  getGamesByCategory,
  getMultiplayerGames,
  type CatalogGame,
} from '@/lib/catalog';
import type { ListSort } from '@/lib/catalog/list-view';
import { getTileLabels, toTiles } from '@/lib/catalog/tiles';
import { CategoryCards, type CategoryCard } from './category-cards';
import { CategoryChips } from './category-chips';
import { ListBrowser } from './list-browser';
import { ListHero } from './list-hero';

/**
 * Shared layout for "all games of a kind" pages (new, category, multiplayer; slice 5.47): the
 * category switcher, a hero (icon, title, count, intro), sort and filter over the grid, and
 * "More categories" under it. The grid's server order is the page's own (`games` as given).
 */
export async function ListPage({
  title,
  intro,
  icon,
  games,
  locale,
  current,
  sorts,
  ranked = false,
}: {
  title: string;
  intro: string;
  /** The hero's icon (the category's own, sparkle for new, users for multiplayer). */
  icon: ReactNode;
  games: CatalogGame[];
  locale: Locale;
  /** The switcher pill to mark; also left out of "More categories". */
  current?: GameCategory | 'multiplayer';
  /** The orders the page offers, `games`' own order first. */
  sorts?: ListSort[];
  /** `games` is in a real ranking order: rank chips on the top three while sorted by it. */
  ranked?: boolean;
}) {
  const [t, tHome, tNav, tCategories, tiles, labels] = await Promise.all([
    getTranslations('list'),
    getTranslations('home'),
    getTranslations('nav'),
    getTranslations('categories'),
    toTiles(games, locale),
    getTileLabels(),
  ]);
  const categories = GAME_CATEGORIES.map((category) => ({
    category,
    name: tCategories(category),
    href: categoryPath(category),
    total: getGamesByCategory(category).length,
  })).filter(({ total }) => total > 0);
  const multiplayerTotal = getMultiplayerGames().length;
  const multiplayer =
    multiplayerTotal > 0 ? { href: '/multiplayer', name: tNav('multiplayer') } : undefined;
  const cards: CategoryCard[] = [
    ...categories.map(({ category, name, href, total }) => ({
      category,
      name,
      href,
      count: t('count', { count: total }),
    })),
    ...(multiplayer
      ? [
          {
            category: 'multiplayer' as const,
            ...multiplayer,
            count: t('count', { count: multiplayerTotal }),
          },
        ]
      : []),
  ].filter(({ category }) => category !== current);
  const isCategory = current !== undefined && current !== 'multiplayer';

  return (
    <>
      <CategoryChips
        label={tHome('categoriesLabel')}
        categories={categories}
        multiplayer={multiplayer}
        current={current}
      />
      <ListHero
        title={title}
        icon={icon}
        count={t('count', { count: games.length })}
        intro={intro}
        readMore={t('readMore')}
        readLess={t('readLess')}
      />
      <ListBrowser tiles={tiles} labels={labels} sorts={sorts} ranked={ranked} />
      <CategoryCards
        headingId="more-categories"
        title={isCategory ? t('moreCategories') : t('browseCategories')}
        cards={cards}
      />
    </>
  );
}
