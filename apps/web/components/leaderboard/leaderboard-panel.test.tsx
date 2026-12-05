import { NextIntlClientProvider } from 'next-intl';
import type { ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import { boardChoices } from '@/lib/leaderboard/boards';
import { LeaderboardView } from './leaderboard-panel';

// Mode boards (slice 5.62): a game with boards gets one button per board above the period tabs.

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: { href: string } & Record<string, unknown>) => (
    <a href={href} {...props} />
  ),
}));

type Props = ComponentProps<typeof LeaderboardView>;

const BOARDS = [
  { id: 'campaign', title: { en: 'Campaign', tr: 'Sefer' } },
  { id: 'last-stand', title: { en: 'Last Stand', tr: 'Son Direniş' } },
];

const base: Props = {
  gameId: 'lastconvoy',
  slug: 'last-convoy',
  order: 'desc',
  scoreFormat: 'number',
  scoreLabel: 'Score',
  limit: 10,
  board: 'season',
  onBoard: () => undefined,
  view: {
    status: 'ready',
    top: [
      {
        uid: 'u1',
        username: 'Ayla',
        avatarId: null,
        isGuest: false,
        score: 4200,
        achievedAt: 1,
        continued: false,
      },
    ],
  },
  account: { status: 'disabled' },
  counted: null,
  left: null,
};

function render(props: Partial<Props> = {}, locale: 'en' | 'tr' = 'en') {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : tr} timeZone="UTC">
      <LeaderboardView {...base} {...props} />
    </NextIntlClientProvider>,
  );
}

describe('LeaderboardView mode boards', () => {
  it('shows no board switch for a game with one board', () => {
    expect(render()).not.toContain(en.leaderboard.modes);
    expect(render({ boards: boardChoices(BOARDS.slice(0, 1), 'en') })).not.toContain('Campaign');
  });

  it('shows one button per board, the default board first and pressed', () => {
    const html = render({ boards: boardChoices(BOARDS, 'en') });
    expect(html).toContain(`role="group" aria-label="${en.leaderboard.modes}"`);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Campaign<\/button>/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Last Stand<\/button>/);
    expect(html.indexOf('Campaign')).toBeLessThan(html.indexOf('Last Stand'));
    // The list is named after its board, the default board's too.
    expect(html).toContain('aria-label="Campaign: This week"');
    expect(render()).toContain(`aria-label="${en.leaderboard.weekly}"`);
  });

  it("names a mode board's list after the board, in the page language", () => {
    const html = render({ boards: boardChoices(BOARDS, 'tr'), mode: 'last-stand' }, 'tr');
    expect(html).toContain(`aria-label="${tr.leaderboard.modes}"`);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Son Direniş<\/button>/);
    expect(html).toContain('aria-label="Son Direniş: Bu hafta"');
    expect(html).toContain('data-mode="last-stand"');
  });
});
