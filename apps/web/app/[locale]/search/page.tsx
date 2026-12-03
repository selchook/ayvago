import { GAME_CATEGORIES, type Locale } from '@ayvago/shared';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { CategoryCard } from '@/components/catalog/category-cards';
import { Shelf } from '@/components/catalog/shelf';
import { FlameIcon, SparkleIcon } from '@/components/icons';
import { SearchView } from '@/components/search/search-view';
import {
  categoryPath,
  getAllGames,
  getGamesByCategory,
  getMultiplayerGames,
  getNewestGames,
} from '@/lib/catalog';
import { popularThisWeek } from '@/lib/catalog/most-played';
import { getRankings, rankGames } from '@/lib/catalog/rankings';
import { searchGroupNames, searchSources } from '@/lib/catalog/search-sources';
import { parseSearchParams } from '@/lib/catalog/search-view';
import { getTileLabels, toTiles } from '@/lib/catalog/tiles';
import { localizedAlternates } from '@/lib/seo';

type Params = { q?: string | string[]; cat?: string | string[]; sort?: string | string[] };
type Props = { params: Promise<{ locale: Locale }>; searchParams: Promise<Params> };

// How many games the "Popular this week" shelf under an empty or fruitless search shows.
const SUGGESTIONS = 12;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  const { query } = parseSearchParams(await searchParams);
  const t = await getTranslations({ locale, namespace: 'search' });
  return {
    title: query.trim() ? t('metaTitle', { query: query.trim() }) : t('title'),
    alternates: localizedAlternates(locale, '/search'),
    // Result pages are endless query variations; the catalog pages are what search engines need.
    robots: { index: false, follow: true },
  };
}

export default async function SearchPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const initial = parseSearchParams(await searchParams);
  const games = getAllGames();
  const [tHome, tList, tNav, tCategories, labels, names, rankings] = await Promise.all([
    getTranslations('home'),
    getTranslations('list'),
    getTranslations('nav'),
    getTranslations('categories'),
    getTileLabels(),
    searchGroupNames(),
    // The hourly rankings document every catalog page reads (cached; no extra Firestore read).
    getRankings(),
  ]);
  // Best rated first: the "Popular" order, and the tie-break between equally good matches.
  const ordered = rankGames(games, rankings, 'qualityScore');
  const tiles = await toTiles(ordered, locale);
  const sources = searchSources(ordered, locale, { descriptions: true });

  const categories: CategoryCard[] = GAME_CATEGORIES.map((category) => ({
    category,
    total: getGamesByCategory(category).length,
  }))
    .filter(({ total }) => total > 0)
    .map(({ category, total }) => ({
      category,
      name: tCategories(category),
      href: categoryPath(category),
      count: tList('count', { count: total }),
    }));
  const multiplayer = getMultiplayerGames().length;
  if (multiplayer > 0) {
    categories.push({
      category: 'multiplayer',
      name: tNav('multiplayer'),
      href: '/multiplayer',
      count: tList('count', { count: multiplayer }),
    });
  }

  // Under an empty or fruitless search: this week's popular games, or the newest while the
  // ranking job has counted no plays.
  const popular = popularThisWeek(games, rankings, SUGGESTIONS);
  const after =
    popular.length > 0 ? (
      <Shelf
        id="popular"
        title={tHome('popularShelf')}
        icon={<FlameIcon />}
        games={popular}
        locale={locale}
        seeAllHref="/most-played"
        ranked
      />
    ) : (
      <Shelf
        id="new"
        title={tHome('newShelf')}
        icon={<SparkleIcon />}
        games={getNewestGames().slice(0, SUGGESTIONS)}
        locale={locale}
        seeAllHref="/new"
      />
    );

  return (
    <SearchView
      initial={initial}
      tiles={tiles}
      sources={sources}
      names={names}
      labels={labels}
      categories={categories}
      after={after}
    />
  );
}
