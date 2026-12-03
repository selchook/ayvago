import {
  achievementContext,
  EMPTY_PROGRESS,
  readAchievementStats,
  type ProgressSummary,
} from '@ayvago/shared';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import { BadgeCard } from './badge-card';
import { ProgressBody } from './progress-section';

// The profile's badges and the new-badge card (slice 5.41), rendered with fixture data.

const NOW = Date.parse('2026-12-03T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const context = achievementContext([
  { id: 'orbsurge', categories: ['arcade'] },
  { id: 'tetrix', categories: ['puzzle'] },
  ...Array.from({ length: 6 }, (_, i) => ({ id: `action${i}`, categories: ['action'] })),
]);
const summary: ProgressSummary = {
  ...EMPTY_PROGRESS,
  xp: 640,
  level: 4,
  runs: 30,
  games: ['orbsurge'],
  categories: ['arcade'],
  playSeconds: 1500,
  achievements: { 'first-run': NOW - 20 * DAY, 'runs-25': NOW - DAY, 'master-arcade': NOW - DAY },
};
const stats = readAchievementStats({
  players: 400,
  counts: { 'first-run': 400, 'runs-25': 100, 'master-arcade': 16, 'runs-100': 2, champion: 0 },
});

function render(node: ReactNode, locale: 'en' | 'tr' = 'en') {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : tr} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

const body = (locale: 'en' | 'tr' = 'en', withStats = true) =>
  render(
    <ProgressBody summary={summary} context={context} stats={withStats ? stats : null} now={NOW} />,
    locale,
  );

describe('ProgressBody badges', () => {
  it('groups the badges under headings, earned first, recent ones marked', () => {
    const html = body();
    for (const heading of ['Games finished', 'Exploring', 'Category mastery', 'Levels']) {
      expect(html).toContain(heading);
    }
    expect(html).toContain('3 of 29 unlocked');
    // Earned badges lead their group, the most recent first.
    expect(html.indexOf('data-achievement="runs-25"')).toBeLessThan(
      html.indexOf('data-achievement="first-run"'),
    );
    expect(html.indexOf('data-achievement="first-run"')).toBeLessThan(
      html.indexOf('data-achievement="runs-100"'),
    );
    expect(html).toMatch(/data-recent="true" data-achievement="runs-25"/);
    expect(html).toMatch(/data-recent="false" data-achievement="first-run"/);
    // A mastery badge says how many games it takes.
    expect(html).toContain('Play a puzzle game.');
    expect(html).toContain('Play 5 different action games.');
  });

  it('shows each badge its rarity tier and share of players', () => {
    const html = body();
    expect(html).toContain('data-tier="common"');
    expect(html).toContain('4% of players');
    expect(html).toContain('Epic');
    expect(html).toContain('Under 1% of players');
    expect(html).toContain('No player yet');
  });

  it('writes the share in Turkish with the right suffix', () => {
    const html = body('tr');
    expect(html).toContain('Oyuncuların %4&#x27;ü');
    expect(html).toContain('Oyuncuların %25&#x27;i');
    expect(html).toContain('Oyuncuların %100&#x27;ü');
    expect(html).toContain('Destansı');
  });

  it('hides the rarity before the first stats', () => {
    const html = body('en', false);
    expect(html).not.toContain('data-tier=');
    expect(html).not.toContain('of players');
    expect(html).toContain('Category mastery');
  });
});

describe('BadgeCard', () => {
  it('shows the new badge with its icon, name and rarity', () => {
    const html = render(<BadgeCard id="master-arcade" stats={stats} />);
    expect(html).toContain('New badge!');
    expect(html).toContain('Arcade Ace');
    expect(html).toContain('data-tier="epic"');
    expect(html).toContain('4% of players');
    expect(html).toContain('<svg');
  });

  it('leaves the rarity out without stats', () => {
    const html = render(<BadgeCard id="level-10" stats={null} />, 'tr');
    expect(html).toContain('Yeni rozet!');
    expect(html).toContain('Yükselen Yıldız');
    expect(html).not.toContain('data-tier=');
  });
});

describe('ProgressBody folding (slice 5.45)', () => {
  it('shows earned badges and the next one per group, the rest behind "Show all"', () => {
    const html = body();
    // runs-100 is the next goal after runs-25; runs-500 waits behind the button.
    expect(html).toMatch(
      /<li class="[^"]+" data-unlocked="false" data-recent="false" data-achievement="runs-100"/,
    );
    expect(html).toMatch(/<li hidden="" [^>]*data-achievement="runs-500"/);
    expect(html).toContain('Show all 29 badges');
    expect(html).toContain('aria-controls="badge-groups"');
  });
});
