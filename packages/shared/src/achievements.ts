import { GAME_CATEGORIES, type GameCategory } from './categories';
import { gameCategories, type GameManifestInput } from './manifest';
import type { ProgressSummary } from './progress';

// Platform achievements (docs/adr/0016-achievements-and-xp.md, more badges and rarity in
// docs/adr/0030-badge-rarity-and-backfill.md). Each one is a target over the progress summary
// that finishSession keeps; the server unlocks them, the profile page shows them. Names and
// descriptions live in the web app's messages under achievements.<id>.name and
// achievements.<id>.desc (the description may use {target}). Unlocked achievements are permanent.

export const ACHIEVEMENT_IDS = [
  'first-run',
  'runs-25',
  'runs-100',
  'runs-500',
  'runs-1000',
  'explorer-5',
  'explorer-20',
  'explorer-50',
  'all-rounder',
  'master-arcade',
  'master-action',
  'master-casual',
  'master-puzzle',
  'master-retro',
  'master-sports',
  'master-strategy',
  'master-card',
  'master-word',
  'best-10',
  'best-25',
  'best-50',
  'top-10',
  'champion',
  'level-10',
  'level-25',
  'level-50',
  'marathon',
  'hours-5',
  'hours-24',
] as const;

export type AchievementId = (typeof ACHIEVEMENT_IDS)[number];

/** Icon keys the web app maps to its SVG icons. */
export type AchievementIcon =
  | 'play'
  | 'joystick'
  | 'globe'
  | 'sparkle'
  | 'bolt'
  | 'trophy'
  | 'crown'
  | 'clock'
  | 'flame'
  | 'star'
  | 'hourglass'
  | 'medal'
  | 'smile'
  | 'puzzle'
  | 'pixel'
  | 'ball'
  | 'card'
  | 'letter';

/** Groups, in the order the profile shows them. */
export const ACHIEVEMENT_GROUPS = [
  'runs',
  'explore',
  'mastery',
  'compete',
  'level',
  'time',
] as const;

export type AchievementGroup = (typeof ACHIEVEMENT_GROUPS)[number];

/**
 * What achievements are measured against besides the summary: the live catalog. Build it with
 * `achievementContext` so the server and the profile page agree.
 */
export type AchievementContext = {
  /** The categories the live catalog uses (all-rounder). */
  categories: readonly string[];
  /** Live game id → every category it is listed under (category mastery). */
  gameCategories: Readonly<Record<string, readonly string[]>>;
};

export type Achievement = {
  id: AchievementId;
  icon: AchievementIcon;
  group: AchievementGroup;
  /** How far the player must get, in the unit of `value`. */
  target: (context: AchievementContext) => number;
  /** Where the player stands now. */
  value: (summary: ProgressSummary, context: AchievementContext) => number;
};

/** Category mastery asks for this many different games of the category (fewer if it has fewer). */
export const MASTERY_GAMES = 5;

const fixed = (n: number) => () => n;
const flag = (on: boolean) => (on ? 1 : 0);

const runs = (id: AchievementId, n: number, icon: AchievementIcon = 'joystick'): Achievement => ({
  id,
  icon,
  group: 'runs',
  target: fixed(n),
  value: (s) => s.runs,
});

const explorer = (id: AchievementId, n: number): Achievement => ({
  id,
  icon: 'globe',
  group: 'explore',
  target: fixed(n),
  value: (s) => s.games.length,
});

const bests = (id: AchievementId, n: number): Achievement => ({
  id,
  icon: 'bolt',
  group: 'compete',
  target: fixed(n),
  value: (s) => s.bests,
});

const level = (id: AchievementId, n: number): Achievement => ({
  id,
  icon: 'star',
  group: 'level',
  target: fixed(n),
  value: (s) => s.level,
});

/** Live games listed under `category`. */
function catalogGames(context: AchievementContext, category: GameCategory): number {
  return Object.values(context.gameCategories).filter((list) => list.includes(category)).length;
}

/** The icon of each category's mastery badge: the category's own icon in the menu. */
const MASTERY_ICONS: Record<GameCategory, AchievementIcon> = {
  arcade: 'joystick',
  action: 'bolt',
  casual: 'smile',
  puzzle: 'puzzle',
  retro: 'pixel',
  sports: 'ball',
  strategy: 'crown',
  card: 'card',
  word: 'letter',
};

const mastery = (category: GameCategory): Achievement => ({
  id: `master-${category}` as AchievementId,
  icon: MASTERY_ICONS[category],
  group: 'mastery',
  // Never more games than the catalog has in the category, never fewer than one (an empty
  // category unlocks nothing).
  target: (c) => Math.max(1, Math.min(MASTERY_GAMES, catalogGames(c, category))),
  // Played games the live catalog lists under the category (retired games no longer count).
  value: (s, c) => s.games.filter((id) => c.gameCategories[id]?.includes(category)).length,
});

export const ACHIEVEMENTS: readonly Achievement[] = [
  runs('first-run', 1, 'play'),
  runs('runs-25', 25),
  runs('runs-100', 100),
  runs('runs-500', 500),
  runs('runs-1000', 1000, 'flame'),
  explorer('explorer-5', 5),
  explorer('explorer-20', 20),
  explorer('explorer-50', 50),
  {
    id: 'all-rounder',
    icon: 'sparkle',
    group: 'explore',
    // Every category the catalog uses; never fewer than one, so an empty catalog unlocks nothing.
    target: (c) => Math.max(c.categories.length, 1),
    value: (s, c) => c.categories.filter((category) => s.categories.includes(category)).length,
  },
  ...GAME_CATEGORIES.map(mastery),
  bests('best-10', 10),
  { ...bests('best-25', 25), icon: 'medal' },
  { ...bests('best-50', 50), icon: 'medal' },
  { id: 'top-10', icon: 'trophy', group: 'compete', target: fixed(1), value: (s) => flag(s.top10) },
  {
    id: 'champion',
    icon: 'crown',
    group: 'compete',
    target: fixed(1),
    value: (s) => flag(s.champion),
  },
  level('level-10', 10),
  level('level-25', 25),
  level('level-50', 50),
  {
    id: 'marathon',
    icon: 'clock',
    group: 'time',
    // In minutes, so the profile can show "12/60".
    target: fixed(60),
    value: (s) => Math.floor(s.playSeconds / 60),
  },
  // In hours, so the profile can show "3/5".
  {
    id: 'hours-5',
    icon: 'hourglass',
    group: 'time',
    target: fixed(5),
    value: (s) => Math.floor(s.playSeconds / 3600),
  },
  {
    id: 'hours-24',
    icon: 'hourglass',
    group: 'time',
    target: fixed(24),
    value: (s) => Math.floor(s.playSeconds / 3600),
  },
];

export function isAchievementId(value: unknown): value is AchievementId {
  return typeof value === 'string' && (ACHIEVEMENT_IDS as readonly string[]).includes(value);
}

/** The achievement behind an id, if this build knows it. */
export function findAchievement(id: string): Achievement | undefined {
  return ACHIEVEMENTS.find((achievement) => achievement.id === id);
}

/** The predicate: the summary reaches the achievement's target. */
export function meetsAchievement(
  achievement: Achievement,
  summary: ProgressSummary,
  context: AchievementContext,
): boolean {
  return achievement.value(summary, context) >= achievement.target(context);
}

/** Progress towards an achievement, the value capped at the target ("12/20"). */
export function achievementProgress(
  achievement: Achievement,
  summary: ProgressSummary,
  context: AchievementContext,
): { value: number; target: number; unlockedAt: number | null } {
  const target = achievement.target(context);
  return {
    value: Math.min(achievement.value(summary, context), target),
    target,
    unlockedAt: summary.achievements[achievement.id] ?? null,
  };
}

/** Achievements the summary meets that are not unlocked yet, in catalog order. */
export function newlyUnlocked(
  summary: ProgressSummary,
  context: AchievementContext,
): AchievementId[] {
  return ACHIEVEMENTS.filter(
    (achievement) =>
      !(achievement.id in summary.achievements) && meetsAchievement(achievement, summary, context),
  ).map((achievement) => achievement.id);
}

/** The categories a catalog uses, in GAME_CATEGORIES order (for all-rounder). */
export function catalogCategories(
  manifests: readonly Pick<GameManifestInput, 'category' | 'categories'>[],
): GameCategory[] {
  const used = new Set(manifests.flatMap((manifest) => gameCategories(manifest)));
  return GAME_CATEGORIES.filter((category) => used.has(category));
}

/**
 * The context of a live catalog: its categories (all-rounder) and each game's categories
 * (category mastery). The functions build it from the score-session games, the profile page from
 * the catalog; both list the live games only.
 */
export function achievementContext(
  games: readonly { id: string; categories: readonly string[] }[],
): AchievementContext {
  const used = new Set(games.flatMap((game) => game.categories));
  return {
    categories: GAME_CATEGORIES.filter((category) => used.has(category)),
    gameCategories: Object.fromEntries(games.map((game) => [game.id, [...game.categories]])),
  };
}
