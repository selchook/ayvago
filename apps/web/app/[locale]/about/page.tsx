import type { Locale } from '@ayvago/shared';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  AboutCategories,
  AboutContact,
  AboutFeatures,
  AboutHero,
  AboutStats,
} from '@/components/about/about-sections';
import styles from '@/components/about/about.module.css';
import { Shelf } from '@/components/catalog/shelf';
import { DiceIcon } from '@/components/icons';
import { aboutCategories, aboutStats, pickFavourites, pickHeroArt } from '@/lib/about/about';
import { getAllGames, getLiveGameCount, getMultiplayerGames } from '@/lib/catalog';
import { localizedAlternates } from '@/lib/seo';

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'about' });
  return {
    title: t('title'),
    description: t('description'),
    alternates: localizedAlternates(locale, '/about'),
  };
}

/**
 * About Ayvago (slice 3.5, polished in slice 5.58): a hero with card art, the catalog's own
 * numbers, what players get as cards, the categories, the Turkish classics and a contact card.
 */
export default async function AboutPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('about');
  const games = getAllGames();
  const favourites = pickFavourites(games);
  const art = pickHeroArt(games, locale, { exclude: favourites.map((game) => game.slug) });
  return (
    <div className={styles.about}>
      <AboutHero count={getLiveGameCount()} art={art} />
      <AboutStats stats={aboutStats(games)} />
      <AboutFeatures />
      <AboutCategories
        categories={aboutCategories(games)}
        multiplayer={getMultiplayerGames().length > 0}
      />
      <Shelf
        id="favourites"
        title={t('favourites.title')}
        icon={<DiceIcon />}
        games={favourites}
        locale={locale}
      />
      <AboutContact />
    </div>
  );
}
