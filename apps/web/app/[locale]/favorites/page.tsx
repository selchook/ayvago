import type { Locale } from '@ayvago/shared';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ContinueShelf } from '@/components/catalog/continue-shelf';
import { FavoritesSyncNote } from '@/components/catalog/favorites-sync-note';
import { LibraryList } from '@/components/catalog/library-list';
import { Shelf } from '@/components/catalog/shelf';
import { FlameIcon, SparkleIcon } from '@/components/icons';
import { getAllGames, getNewestGames } from '@/lib/catalog';
import { popularThisWeek } from '@/lib/catalog/most-played';
import { getRankings } from '@/lib/catalog/rankings';
import { getTileLabels, toTiles } from '@/lib/catalog/tiles';
import type { ScoreFormat } from '@/lib/format';

type Props = { params: Promise<{ locale: Locale }> };

// How many suggestions the empty page shows under "Popular this week".
const SUGGESTIONS = 12;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'library' });
  // Personal pages: useful to the player, not to search engines.
  return { title: t('favoritesTitle'), robots: { index: false } };
}

export default async function FavoritesPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const games = getAllGames();
  const [tHome, tiles, labels, rankings] = await Promise.all([
    getTranslations('home'),
    toTiles(games, locale),
    getTileLabels(),
    // The hourly rankings document the other pages read too (cached; no extra Firestore read).
    getRankings(),
  ]);
  // Plays of all time for the "Most played" order, and which games keep times as scores.
  const plays: Record<string, number> = {};
  const scoreFormats: Record<string, ScoreFormat> = {};
  for (const game of games) {
    const total = rankings?.games[game.manifest.id]?.playsTotal ?? 0;
    if (game.status === 'live' && total > 0) plays[game.slug] = total;
    if (game.manifest.scoring.format !== 'number') {
      scoreFormats[game.slug] = game.manifest.scoring.format;
    }
  }
  // With nothing saved the page suggests this week's popular games, or the newest while the
  // ranking job has counted no plays, so it is never a dead end.
  const popular = popularThisWeek(games, rankings, SUGGESTIONS);
  const continueTitle = tHome('continueShelf');

  return (
    <>
      <LibraryList
        tiles={tiles}
        labels={labels}
        plays={plays}
        scoreFormats={scoreFormats}
        after={
          <ContinueShelf
            title={continueTitle}
            seeAllLabel={tHome('seeAll')}
            seeAllName={tHome('seeAllNamed', { title: continueTitle })}
            tiles={tiles}
            labels={labels}
          />
        }
        suggestions={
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
          )
        }
      />
      <FavoritesSyncNote />
    </>
  );
}
