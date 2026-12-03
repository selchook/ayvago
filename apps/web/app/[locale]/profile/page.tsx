import type { Locale } from '@ayvago/shared';
import { achievementContext, gameCategories, pickLocalized } from '@ayvago/shared';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ProfileView, type ProfileGame } from '@/components/account/profile-view';
import { gameCardArt, gameTitle, getAllGames, isTableGame, tableSize } from '@/lib/catalog';

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'profile' });
  // Personal page: useful to the player, not to search engines.
  return { title: t('title'), robots: { index: false } };
}

export default async function ProfilePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  // The profile itself is loaded in the browser; the page only supplies catalog details for
  // the personal bests (titles, score formats, art) and recent players.
  const games: ProfileGame[] = getAllGames().map((game) => ({
    slug: game.slug,
    gameId: game.manifest.id,
    title: gameTitle(game, locale),
    category: game.manifest.category,
    scoreFormat: game.manifest.scoring.format,
    scoreLabel: pickLocalized(game.manifest.scoring.label, locale),
    // Recent players are invited to live table games only (docs/adr/0021).
    tableSize:
      game.multiplayer && isTableGame(game) && game.status === 'live' ? tableSize(game) : null,
    // The personal bests show each game's card art (in the page's language), else its cover.
    ...gameCardArt(game, locale),
    cover: game.coverUrl,
  }));
  // Achievements are measured against the live catalog (all-rounder, category mastery), the
  // same games the functions award them from.
  const achievements = achievementContext(
    getAllGames()
      .filter((game) => game.status === 'live')
      .map((game) => ({ id: game.manifest.id, categories: gameCategories(game.manifest) })),
  );
  return <ProfileView games={games} achievements={achievements} />;
}
