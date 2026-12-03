import { GAME_CATEGORIES, categoryFromSlug, categorySlug, type Locale } from '@ayvago/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ListPage } from '@/components/catalog/list-page';
import { CategoryIcon } from '@/components/category-icon';
import { categoryPath, getGamesByCategory } from '@/lib/catalog';
import { getRankings, hasRankScores, rankGames } from '@/lib/catalog/rankings';
import { localizedAlternates } from '@/lib/seo';

type Props = { params: Promise<{ locale: Locale; category: string }> };

export function generateStaticParams() {
  return GAME_CATEGORIES.map((category) => ({ category: categorySlug(category) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, category: slug } = await params;
  const category = categoryFromSlug(slug);
  if (!category) return {};
  const t = await getTranslations({ locale });
  const label = t(`categories.${category}`);
  return {
    title: label,
    // The hand-written intro (slice 3.5) doubles as the page's description.
    description: t(`categoryIntro.${category}`),
    alternates: localizedAlternates(locale, categoryPath(category)),
  };
}

export default async function CategoryPage({ params }: Props) {
  const { locale, category: slug } = await params;
  setRequestLocale(locale);
  const category = categoryFromSlug(slug);
  if (!category) notFound();
  const [t, rankings] = await Promise.all([getTranslations(), getRankings()]);
  const label = t(`categories.${category}`);
  const games = getGamesByCategory(category);
  // Best rated first (the server order search engines read); Popular is the first sort, so
  // the page renders the same HTML whatever the visitor picks later (slice 5.47).
  return (
    <ListPage
      title={label}
      intro={t(`categoryIntro.${category}`)}
      icon={<CategoryIcon category={category} size={34} />}
      games={rankGames(games, rankings, 'qualityScore')}
      locale={locale}
      current={category}
      sorts={['popular', 'new', 'az']}
      ranked={hasRankScores(games, rankings, 'qualityScore')}
    />
  );
}
