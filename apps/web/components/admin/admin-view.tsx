'use client';

import type { GameCategory } from '@ayvago/shared';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { refreshClaims, useAccount } from '@/lib/account/store';
import {
  ADMIN_TABS,
  DEFAULT_TAB,
  parseTab,
  tabKeyTarget,
  withTab,
  type AdminTab,
} from '@/lib/admin/panel';
import { pendingFlags, type AppCheckStatus } from '@/lib/admin/queries';
import type { ScoreFormat } from '@/lib/format';
import { EmptyState } from '../catalog/empty-state';
import { ListHero } from '../catalog/list-hero';
import { JoystickIcon, LockIcon, UsersIcon } from '../icons';
import { AdsPanel } from './ads-panel';
import { AppCheckPanel } from './app-check-panel';
import { ChartIcon, FlagIcon, MegaphoneIcon, MessageIcon, ShieldIcon } from './admin-icons';
import { Skeleton, useLoad } from './admin-parts';
import styles from './admin.module.css';
import { FeedbackPanel } from './feedback-panel';
import { FlagsPanel } from './flags-panel';
import { GamesPanel } from './games-panel';
import { PlayReportPanel } from './play-report';
import { PlayersPanel } from './players-panel';

export type AdminGame = {
  gameId: string;
  title: string;
  scoreFormat: ScoreFormat;
  /** Card art in the page's language and the cover (slice 5.55 thumbnails). */
  art: { category: GameCategory; card: string | null; card2x: string | null; cover: string | null };
};

const TAB_ICONS: Record<AdminTab, ReactNode> = {
  flags: <FlagIcon size={18} />,
  games: <JoystickIcon size={18} />,
  report: <ChartIcon size={18} />,
  feedback: <MessageIcon size={18} />,
  players: <UsersIcon size={18} />,
  appCheck: <ShieldIcon size={18} />,
  ads: <MegaphoneIcon size={18} />,
};

/** What the overview knows: each value only once its tab has loaded it (no extra reads). */
export type Overview = {
  flags: number | null;
  games: number;
  plays7d: number | null;
  appCheck: AppCheckStatus['mode'] | null;
  adsOn: boolean | null;
};

/**
 * Admin panel (docs/plan/phase-2.md §2.3; polished in slice 5.55). Visible only with the `admin`
 * claim. The flagged scores load with the page (the default tab, and the tab's count badge); every
 * other tab loads when first opened and keeps its data while the admin switches tabs.
 */
export function AdminView({
  games,
  titles,
}: {
  games: AdminGame[];
  /** Titles of every catalog game by id, live or not (the play report covers retired games too). */
  titles: Record<string, string>;
}) {
  const account = useAccount();
  const [checking, setChecking] = useState(false);
  const admin = account.status === 'signedIn' && account.isAdmin;

  if (account.status === 'loading') return <AdminLoading />;
  if (!admin) {
    return (
      <NotAdmin
        canRefresh={account.status === 'signedIn' && !account.isGuest}
        signedOut={
          account.status === 'signedOut' || (account.status === 'signedIn' && account.isGuest)
        }
        checking={checking}
        onRefresh={async () => {
          setChecking(true);
          await refreshClaims().catch(() => undefined);
          setChecking(false);
        }}
      />
    );
  }
  return <AdminPanel games={games} titles={titles} />;
}

function AdminPanel({ games, titles }: { games: AdminGame[]; titles: Record<string, string> }) {
  const [tab, setTab] = useState<AdminTab>(DEFAULT_TAB);
  // Tabs opened so far stay mounted (hidden), so their data and state survive a tab switch.
  const [opened, setOpened] = useState<Set<AdminTab>>(() => new Set([DEFAULT_TAB]));
  const flags = useLoad(pendingFlags);
  const [plays7d, setPlays7d] = useState<number | null>(null);
  const [appCheck, setAppCheck] = useState<AppCheckStatus['mode'] | null>(null);
  const [adsOn, setAdsOn] = useState<boolean | null>(null);

  const select = useCallback((next: AdminTab) => {
    setTab(next);
    setOpened((current) => (current.has(next) ? current : new Set(current).add(next)));
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${withTab(window.location.search, next)}${window.location.hash}`,
    );
  }, []);

  // The address's tab, read after hydration (the server renders the default tab).
  useEffect(() => {
    const fromAddress = parseTab(window.location.search);
    if (fromAddress !== DEFAULT_TAB) {
      setTab(fromAddress);
      setOpened((current) => new Set(current).add(fromAddress));
    }
  }, []);

  return (
    <AdminScreen
      tab={tab}
      opened={opened}
      overview={{
        flags: flags.data?.length ?? null,
        games: games.length,
        plays7d,
        appCheck,
        adsOn,
      }}
      onSelect={select}
      panels={{
        flags: (
          <FlagsPanel
            games={games}
            flags={flags.data}
            error={flags.error}
            onReload={flags.reload}
            onReviewed={(next) => flags.setData((current) => next(current ?? []))}
          />
        ),
        games: <GamesPanel games={games} onPlays={setPlays7d} />,
        report: <PlayReportPanel titles={titles} />,
        feedback: <FeedbackPanel games={games} />,
        players: <PlayersPanel />,
        appCheck: <AppCheckPanel onMode={setAppCheck} />,
        ads: <AdsPanel onEnabled={setAdsOn} />,
      }}
    />
  );
}

/**
 * The panel's drawing (exported for the component test): the hero with the overview, the tab
 * list and the tab panels opened so far.
 */
export function AdminScreen({
  tab,
  opened,
  overview,
  onSelect,
  panels,
}: {
  tab: AdminTab;
  opened: ReadonlySet<AdminTab>;
  overview: Overview;
  onSelect: (tab: AdminTab) => void;
  panels: Record<AdminTab, ReactNode>;
}) {
  const t = useTranslations('admin');
  return (
    <div className={styles.layout}>
      <ListHero title={t('title')} icon={<ShieldIcon size={36} />} intro={t('intro')}>
        <OverviewCards overview={overview} onSelect={onSelect} />
      </ListHero>
      <AdminTabs tab={tab} flags={overview.flags} onSelect={onSelect} />
      {ADMIN_TABS.map((key) =>
        opened.has(key) ? (
          <div
            key={key}
            role="tabpanel"
            id={`admin-panel-${key}`}
            aria-labelledby={`admin-tab-${key}`}
            hidden={tab !== key}
            className={styles.tabPanel}
          >
            {panels[key]}
          </div>
        ) : null,
      )}
    </div>
  );
}

/** The overview row: a card per number the panel already has; each opens its tab. */
function OverviewCards({
  overview,
  onSelect,
}: {
  overview: Overview;
  onSelect: (tab: AdminTab) => void;
}) {
  const t = useTranslations('admin.overview');
  const ta = useTranslations('admin');
  const format = useFormatter();
  const cards: { tab: AdminTab; label: string; value: string; tone?: string }[] = [];
  if (overview.flags !== null) {
    cards.push({
      tab: 'flags',
      label: t('flags'),
      value: format.number(overview.flags),
      tone: overview.flags > 0 ? 'warning' : 'success',
    });
  }
  cards.push({ tab: 'games', label: t('games'), value: format.number(overview.games) });
  if (overview.plays7d !== null) {
    cards.push({ tab: 'games', label: t('plays'), value: format.number(overview.plays7d) });
  }
  if (overview.appCheck !== null) {
    cards.push({
      tab: 'appCheck',
      label: t('appCheck'),
      value:
        overview.appCheck === 'enforce'
          ? ta('appCheck.statusEnforce')
          : ta('appCheck.statusMonitor'),
      tone: overview.appCheck === 'enforce' ? 'success' : 'warning',
    });
  }
  if (overview.adsOn !== null) {
    cards.push({
      tab: 'ads',
      label: t('ads'),
      value: overview.adsOn ? ta('ads.on') : ta('ads.off'),
      tone: overview.adsOn ? 'success' : undefined,
    });
  }
  return (
    <ul className={styles.overview} aria-label={t('label')} data-testid="admin-overview">
      {cards.map((card) => (
        <li key={card.label}>
          <button
            type="button"
            className={styles.stat}
            data-tone={card.tone}
            onClick={() => onSelect(card.tab)}
          >
            <span className={styles.statValue}>{card.value}</span>
            <span className={styles.statLabel}>{card.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * The tab list: icons, the count of flags to review, the arrow keys, Home and End (automatic
 * activation); one tab stop. Sticky under the top bar on wide screens, a sideways scroll on phones.
 */
function AdminTabs({
  tab,
  flags,
  onSelect,
}: {
  tab: AdminTab;
  flags: number | null;
  onSelect: (tab: AdminTab) => void;
}) {
  const t = useTranslations('admin');
  const list = useRef<HTMLDivElement>(null);
  const focus = (key: AdminTab) => {
    const button = list.current?.querySelector<HTMLButtonElement>(`#admin-tab-${key}`);
    button?.focus();
    button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  return (
    <div className={styles.tabBar}>
      <div
        ref={list}
        className={styles.tabs}
        role="tablist"
        aria-label={t('tabsLabel')}
        onKeyDown={(event) => {
          const index = ADMIN_TABS.indexOf(tab);
          const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
          const target = tabKeyTarget(index, event.key, ADMIN_TABS.length, rtl);
          if (target === null) return;
          event.preventDefault();
          const next = ADMIN_TABS[target]!;
          onSelect(next);
          focus(next);
        }}
      >
        {ADMIN_TABS.map((key) => {
          const selected = tab === key;
          return (
            <button
              key={key}
              id={`admin-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`admin-panel-${key}`}
              tabIndex={selected ? 0 : -1}
              className={styles.tab}
              onClick={() => onSelect(key)}
            >
              {TAB_ICONS[key]}
              <span>{t(`tabs.${key}`)}</span>
              {key === 'flags' && flags ? (
                <span className={styles.badge} data-testid="flags-badge">
                  {flags}
                  <span className="visually-hidden">{t('tabCount', { count: flags })}</span>
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** While the account loads: the hero's place and a skeleton. */
function AdminLoading() {
  const t = useTranslations('admin');
  return (
    <div className={styles.layout} aria-busy="true">
      <h1 className="visually-hidden">{t('title')}</h1>
      <Skeleton kind="cards" count={2} />
    </div>
  );
}

/** Not an admin (or not signed in): one tidy card with the way forward. */
export function NotAdmin({
  canRefresh,
  signedOut,
  checking,
  onRefresh,
}: {
  /** Signed in with an account: the role may have just been granted. */
  canRefresh: boolean;
  /** Signed out or a guest: signing in comes first. */
  signedOut: boolean;
  checking: boolean;
  onRefresh: () => void;
}) {
  const t = useTranslations('admin');
  return (
    <div className={styles.layout} data-testid="admin-denied">
      <h1 className="visually-hidden">{t('title')}</h1>
      <EmptyState
        icon={<LockIcon size={30} />}
        title={t('notAdminTitle')}
        text={t('notAdmin')}
        action={
          canRefresh
            ? { onClick: onRefresh, label: t('refreshAccess'), disabled: checking }
            : signedOut
              ? { href: '/profile', label: t('signIn') }
              : { href: '/', label: t('home') }
        }
      />
    </div>
  );
}
