import { NEGATIVE_REASONS } from '@ayvago/shared';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AdminTab } from '@/lib/admin/panel';
import type { AppCheckStatus, GameNumbers, PlayerSummary, ScoreFlag } from '@/lib/admin/queries';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import { ConfirmDialog } from './admin-parts';
import { AdminScreen, NotAdmin, type AdminGame, type Overview } from './admin-view';
import { AppCheckCard } from './app-check-panel';
import { FeedbackView } from './feedback-panel';
import { FlagList } from './flags-panel';
import { GamesTable } from './games-panel';
import { PlayerResults } from './players-panel';

// The admin panel as drawn from its data (slice 5.55): the hero's overview, the tab list, review
// cards, the games table and its filter, player rows, the App Check card, feedback and the
// not-admin state. The loads and callables live in the panels' hooks and are not exercised here.

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: { href: string } & Record<string, unknown>) => (
    <a href={href} {...props} />
  ),
}));

function render(node: ReactNode, locale: 'en' | 'tr' = 'en') {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : tr} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const game = (gameId: string, title: string): AdminGame => ({
  gameId,
  title,
  scoreFormat: 'number',
  art: { category: 'arcade', card: null, card2x: null, cover: null },
});
const GAMES = [
  game('asteroidstorm', 'Asteroid Storm'),
  game('merge2048', 'Merge 2048'),
  game('snake', 'Retro Snake'),
];

const flag = (sessionId: string, changes: Partial<ScoreFlag> = {}): ScoreFlag => ({
  sessionId,
  uid: `u-${sessionId}`,
  username: 'kral_oyuncu',
  isGuest: false,
  gameId: 'asteroidstorm',
  score: 9_840_000,
  durationMs: 41_000,
  serverDurationMs: 43_200,
  continued: false,
  reasons: ['too-fast', 'outlier'],
  achievedAt: Date.parse('2026-12-03T13:20:00Z'),
  ...changes,
});

const noop = () => undefined;

function screen(overview: Partial<Overview> = {}, tab: AdminTab = 'flags') {
  return render(
    <AdminScreen
      tab={tab}
      opened={new Set(['flags', 'games'])}
      overview={{ flags: 4, games: 110, plays7d: null, appCheck: null, adsOn: null, ...overview }}
      onSelect={noop}
      panels={{
        flags: <p>FLAGS PANEL</p>,
        games: <p>GAMES PANEL</p>,
        report: <p>REPORT PANEL</p>,
        feedback: <p>FEEDBACK PANEL</p>,
        players: <p>PLAYERS PANEL</p>,
        appCheck: <p>APPCHECK PANEL</p>,
        ads: <p>ADS PANEL</p>,
      }}
    />,
  );
}

describe('admin screen', () => {
  it('has the hero with its h1 and the overview of what is known', () => {
    const html = screen();
    expect(html).toMatch(/<h1[^>]*>Admin panel<\/h1>/);
    const overview = html.split('data-testid="admin-overview"')[1]!.split('</ul>')[0]!;
    expect(text(`<x ${overview}`)).toContain('4 Flagged scores 110 Live games');
    expect(overview).not.toContain('Plays (7 days)');
    expect(overview).not.toContain('App Check');
  });

  it('adds the overview cards of the tabs that have loaded', () => {
    const html = screen({ flags: 0, plays7d: 12_345, appCheck: 'enforce', adsOn: false });
    const overview = text(
      `<x ${html.split('data-testid="admin-overview"')[1]!.split('</ul>')[0]!}`,
    );
    expect(overview).toContain('0 Flagged scores');
    expect(overview).toContain('12,345 Plays (7 days)');
    expect(overview).toContain('Enforcing App Check');
    expect(overview).toContain('OFF Ads');
  });

  it('draws an accessible tab list with one tab stop and the count badge', () => {
    const html = screen({}, 'games');
    expect(html).toContain('role="tablist" aria-label="Admin sections"');
    expect(html.match(/role="tab"/g)).toHaveLength(7);
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(html).toMatch(/id="admin-tab-games"[^>]*aria-selected="true"[^>]*tabindex="0"/);
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html).toContain('aria-controls="admin-panel-flags"');
    expect(html).toMatch(
      /data-testid="flags-badge">4<span class="visually-hidden">4 scores to review/,
    );
  });

  it('renders the opened panels only, the others hidden', () => {
    const html = screen({}, 'games');
    expect(html).toMatch(/role="tabpanel" id="admin-panel-flags"[^>]*hidden=""/);
    expect(html).toMatch(
      /role="tabpanel" id="admin-panel-games" aria-labelledby="admin-tab-games"/,
    );
    expect(html).not.toMatch(/id="admin-panel-games"[^>]*hidden/);
    expect(html).toContain('GAMES PANEL');
    expect(html).not.toContain('ADS PANEL');
  });

  it('shows no badge without flags to review', () => {
    expect(screen({ flags: 0 })).not.toContain('flags-badge');
    expect(screen({ flags: null })).not.toContain('flags-badge');
  });

  it('speaks Turkish', () => {
    const html = render(
      <AdminScreen
        tab="flags"
        opened={new Set(['flags'])}
        overview={{ flags: 2, games: 5, plays7d: null, appCheck: 'monitor', adsOn: true }}
        onSelect={noop}
        panels={{
          flags: null,
          games: null,
          report: null,
          feedback: null,
          players: null,
          appCheck: null,
          ads: null,
        }}
      />,
      'tr',
    );
    expect(html).toContain('Yönetim paneli');
    expect(html).toContain('aria-label="Yönetim bölümleri"');
    expect(text(html)).toContain('İzleme App Check');
    expect(text(html)).toContain('AÇIK Reklamlar');
    expect(html).toContain('incelenecek 2 skor');
  });
});

describe('flag review cards', () => {
  it('shows the game, score, player, run lengths and reasons with the three actions', () => {
    const html = render(
      <FlagList
        games={GAMES}
        flags={[
          flag('s1'),
          flag('s2', {
            isGuest: true,
            username: 'Misafir 4821',
            continued: true,
            reasons: ['new-check'],
          }),
        ]}
        busy={null}
        onAct={noop}
        onReload={noop}
      />,
    );
    expect(html.match(/data-testid="flag-card"/g)).toHaveLength(2);
    expect(html).toMatch(/<h3 id="flag-s1"[^>]*>Asteroid Storm<\/h3>/);
    expect(html).toContain('data-testid="flag-score">9,840,000<');
    expect(text(html)).toContain('kral_oyuncu Dec 3, 2026, 1:20 PM');
    expect(text(html)).toContain(
      'Run length: 43 s by the server clock, 41 s reported by the browser',
    );
    expect(html).toContain('aria-label="Why it was flagged"');
    expect(text(html)).toContain('Too many points per second');
    expect(text(html)).toContain('Far above the record');
    // an unknown reason is shown as it came
    expect(text(html)).toContain('new-check');
    expect(text(html)).toContain('Misafir 4821 Guest');
    expect(text(html)).toContain('used a continue');
    expect(html.match(/>Approve</g)).toHaveLength(2);
    expect(html.match(/>Reject</g)).toHaveLength(2);
    expect(html.match(/>Ban player</g)).toHaveLength(2);
  });

  it('disables every action while a review runs', () => {
    const html = render(
      <FlagList
        games={GAMES}
        flags={[flag('s1'), flag('s2')]}
        busy="s1"
        onAct={noop}
        onReload={noop}
      />,
    );
    expect(html.match(/<button[^>]*disabled=""/g)).toHaveLength(6);
    expect(html).toMatch(/aria-labelledby="flag-s1" aria-busy="true"/);
  });

  it('names a game that left the catalog by its id', () => {
    const html = render(
      <FlagList
        games={GAMES}
        flags={[flag('s1', { gameId: 'oldgame' })]}
        busy={null}
        onAct={noop}
        onReload={noop}
      />,
    );
    expect(html).toMatch(/<h3 id="flag-s1"[^>]*>oldgame<\/h3>/);
  });

  it('has a friendly empty state with a way to check again', () => {
    const html = render(
      <FlagList games={GAMES} flags={[]} busy={null} onAct={noop} onReload={noop} />,
    );
    expect(text(html)).toContain('Nothing to review');
    expect(text(html)).toContain('Every recent score passed the automatic checks.');
    expect(html).toMatch(/<button type="button"[^>]*>.*Check again<\/button>/);
    expect(html).not.toContain('flag-card');
  });

  it('asks before a ban in a danger dialog', () => {
    const html = render(
      <ConfirmDialog
        open={false}
        busy={false}
        danger
        testId="ban-confirm"
        title="Ban kral_oyuncu?"
        body="Gone."
        confirmLabel="Ban player"
        cancelLabel="Cancel"
        onConfirm={noop}
        onCancel={noop}
      />,
    );
    expect(html).toMatch(/<dialog[^>]*data-testid="ban-confirm" data-danger=""/);
    expect(html).toContain('Ban kral_oyuncu?');
    expect(html.indexOf('>Cancel<')).toBeLessThan(html.indexOf('>Ban player<'));
  });
});

const numbers = (plays7d: number, likes: number, dislikes: number): GameNumbers => ({
  plays7d,
  likes,
  dislikes,
  qualityScore: 0.5,
  trendScore: null,
});
const DATA = {
  asteroidstorm: numbers(1200, 80, 20),
  merge2048: numbers(30, 0, 0),
  snake: undefined,
};

describe('games table', () => {
  it('lists every game with right-aligned numbers, vote icons and sortable headings', () => {
    const html = render(<GamesTable games={GAMES} data={DATA} />);
    expect(html).toContain('data-testid="games-shown">3 games<');
    expect(html.match(/<tbody>[\s\S]*<\/tbody>/)![0].match(/<tr>/g)).toHaveLength(3);
    expect(html).toContain('aria-label="Sort by Plays (7 days), descending"');
    expect(html).toMatch(/<td class="[^"]*num[^"]*">1,200<\/td>/);
    expect(text(html)).toContain('Likes 80');
    expect(text(html)).toContain('Dislikes 20');
    expect(text(html)).toContain('80% liked');
    // no emoji in the cells any more
    expect(html).not.toMatch(/\u{1F44D}|\u{1F44E}/u);
  });

  it('narrows the rows by name or id and says how many are shown', () => {
    const html = render(<GamesTable games={GAMES} data={DATA} initialQuery="snake" />);
    expect(html).toContain('data-testid="games-shown">1 of 3 games<');
    expect(text(html)).toContain('Retro Snake');
    expect(text(html)).not.toContain('Asteroid Storm');
    expect(html).toContain('aria-label="Clear the filter"');
  });

  it('says when nothing matches', () => {
    const html = render(<GamesTable games={GAMES} data={DATA} initialQuery="zzz" />);
    expect(text(html)).toContain('No game matches “zzz”.');
  });

  it('speaks Turkish', () => {
    const html = render(<GamesTable games={GAMES} data={DATA} initialQuery="yilan" />, 'tr');
    expect(html).toContain('placeholder="Ada veya kimliğe göre filtrele"');
    expect(text(html)).toContain('“yilan” ile eşleşen oyun yok.');
  });
});

const PLAYERS: PlayerSummary[] = [
  {
    uid: 'Kx81fPq2LmT0aZ9yWv3n',
    username: 'Deniz',
    isGuest: false,
    banned: false,
    createdAt: Date.parse('2026-09-14T10:00:00Z'),
  },
  {
    uid: 'Gq7Hs2Rk4Mn8Pv1Lx5Tz',
    username: 'deniz_44',
    isGuest: true,
    banned: true,
    createdAt: null,
  },
];

describe('player search results', () => {
  it('draws nothing before a search', () => {
    expect(
      render(
        <PlayerResults results={null} busy={false} onBan={noop} onUnban={noop} onClear={noop} />,
      ),
    ).toBe('');
  });

  it('shows each player with chips, uid, joined date and the right action', () => {
    const html = render(
      <PlayerResults results={PLAYERS} busy={false} onBan={noop} onUnban={noop} onClear={noop} />,
    );
    const [first, second] = html.split('</li>');
    expect(text(first!)).toContain('Deniz Kx81fPq2LmT0aZ9yWv3n joined Sep 14, 2026 Ban');
    expect(first).not.toContain('data-banned');
    expect(text(second!)).toContain('deniz_44 Guest Banned Gq7Hs2Rk4Mn8Pv1Lx5Tz Lift ban');
    expect(second).toContain('data-banned="true"');
  });

  it('has an empty state that clears the search', () => {
    const html = render(
      <PlayerResults results={[]} busy={false} onBan={noop} onUnban={noop} onClear={noop} />,
    );
    expect(text(html)).toContain('No player found.');
    expect(text(html)).toContain('Check the spelling');
    expect(html).toMatch(/<button[^>]*>Clear search<\/button>/);
  });
});

const status = (changes: Partial<AppCheckStatus> = {}): AppCheckStatus => ({
  mode: 'monitor',
  sessions: 412,
  verified: 368,
  ready: false,
  ...changes,
});

describe('App Check card', () => {
  it('keeps enforcement disabled until ready and offers "Enforce anyway"', () => {
    const html = render(
      <AppCheckCard
        data={status()}
        busy={false}
        onEnforce={noop}
        onForce={noop}
        onMonitor={noop}
      />,
    );
    expect(html).toMatch(
      /<button type="button" class="[^"]*" disabled=""[^>]*>Turn on enforcement<\/button>/,
    );
    expect(html).toContain('>Enforce anyway<');
    expect(html).toContain(
      'data-testid="appcheck-share">Last 24 hours: 368 of 412 game sessions verified (89.3%).',
    );
    expect(text(html)).toContain('368 of 412 sessions');
    expect(text(html)).toContain('Not ready yet');
    expect(html).toContain('--share:0.8932');
    expect(html).toContain('--mark:0.95');
  });

  it('enforces when ready and goes back to monitoring when enforcing', () => {
    const ready = render(
      <AppCheckCard
        data={status({ ready: true, verified: 400 })}
        busy={false}
        onEnforce={noop}
        onForce={noop}
        onMonitor={noop}
      />,
    );
    expect(ready).not.toContain('Enforce anyway');
    expect(ready).toMatch(
      /<button type="button" class="[^"]*" aria-busy="false">Turn on enforcement<\/button>/,
    );
    expect(ready).toContain('data-ready="true"');
    const enforcing = render(
      <AppCheckCard
        data={status({ mode: 'enforce', ready: true })}
        busy={false}
        onEnforce={noop}
        onForce={noop}
        onMonitor={noop}
      />,
    );
    expect(enforcing).toContain('>Back to monitoring<');
    expect(text(enforcing)).toContain('Mode: enforcing (unverified calls refused)');
  });

  it('speaks Turkish', () => {
    const html = render(
      <AppCheckCard
        data={status()}
        busy={false}
        onEnforce={noop}
        onForce={noop}
        onMonitor={noop}
      />,
      'tr',
    );
    expect(text(html)).toContain('Doğrulanmış oturumlar');
    expect(text(html)).toContain('412 oturumun 368 tanesi');
    expect(html).toContain('>Yine de zorunlu yap<');
  });
});

describe('feedback', () => {
  const reasons = Object.fromEntries(NEGATIVE_REASONS.map((r, i) => [r, i === 0 ? 6 : 1])) as never;

  it('draws a bar per reason and the comments as cards', () => {
    const html = render(
      <FeedbackView
        data={{
          count: 9,
          reasons,
          comments: [{ text: 'Too hard', at: Date.parse('2026-12-01T10:00:00Z') }],
        }}
      />,
    );
    expect(html.match(/style="width:100%"/g)).toHaveLength(1);
    expect(text(html)).toContain('9 feedback forms');
    expect(html).toContain('<q>Too hard</q>');
    expect(text(html)).toContain('Dec 1, 2026');
  });

  it('says when there is no feedback', () => {
    const html = render(<FeedbackView data={{ count: 0, reasons, comments: [] }} />);
    expect(text(html)).toContain('No negative feedback in the last 14 days.');
    expect(text(html)).toContain('No comments yet.');
    expect(html).not.toContain('style="width');
  });
});

describe('not an admin', () => {
  it('offers "Refresh access" to a signed-in account', () => {
    const html = render(
      <NotAdmin canRefresh signedOut={false} checking={false} onRefresh={noop} />,
    );
    expect(html).toMatch(/<h1 class="visually-hidden">Admin panel<\/h1>/);
    expect(text(html)).toContain('Admins only');
    expect(html).toMatch(/<button type="button"[^>]*>Refresh access<\/button>/);
  });

  it('sends a guest or a signed-out visitor to sign in, and others home', () => {
    const guest = render(
      <NotAdmin canRefresh={false} signedOut checking={false} onRefresh={noop} />,
    );
    expect(guest).toMatch(/<a href="\/profile"[^>]*>Sign in<\/a>/);
    const off = render(
      <NotAdmin canRefresh={false} signedOut={false} checking={false} onRefresh={noop} />,
      'tr',
    );
    expect(off).toMatch(/<a href="\/"[^>]*>Ana sayfaya git<\/a>/);
    expect(text(off)).toContain('Yalnızca yöneticiler');
  });
});
