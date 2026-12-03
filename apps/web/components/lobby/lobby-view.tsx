'use client';

import {
  DEFAULT_TABLE_SETTINGS,
  LOBBY_TABLE_TTL_MS,
  isDuelTable,
  type GameCategory,
  type Locale,
  type LobbyPresence,
  type LobbyTable,
  type TableSettings,
  type TableVisibility,
} from '@ayvago/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useRouter } from '@/i18n/navigation';
import { ensureGuest, useAccount } from '@/lib/account/store';
import { firebaseEnabled } from '@/lib/firebase/client';
import {
  botCount,
  canSit,
  freeSeatCount,
  lobbyPlayers,
  lobbyTables,
  mineFirst,
  minutesSince,
  newTables,
  playerCount,
  tableStatus,
  takenSeats,
} from '@/lib/lobby/lobby-data';
import {
  rememberTable,
  rememberedTable,
  serverNow,
  watchLobbyPlayers,
  watchLobbyTables,
} from '@/lib/lobby/lobby';
import { invitePlayer, useOutgoingInvites, type Outgoing } from '@/lib/lobby/outgoing';
import { useLobbyPresence } from '@/lib/lobby/use-presence';
import { seatOf, seatedUids } from '@/lib/netcode/table-data';
import { createTable, readTable, type Table } from '@/lib/netcode/tables';
import { CoverArt } from '../catalog/cover-art';
import { EmptyState } from '../catalog/empty-state';
import { ListHero } from '../catalog/list-hero';
import { ShelfHeader } from '../catalog/shelf-header';
import {
  BotIcon,
  CardIcon,
  ChevronLeftIcon,
  ClockIcon,
  InfoIcon,
  LockIcon,
  PlusIcon,
  UsersIcon,
} from '../icons';
import gameStyles from '../game/game.module.css';
import { TableSettingsFields, TableSettingsSummary } from '../game/table-settings';
import { OnlinePlayers } from './online-players';
import { PlayerFace } from './player-face';
import { QuickPlayButton } from './quick-play-button';
import { RecentPlayers } from './recent-players';
import styles from './lobby.module.css';

export type LobbyError = 'failed' | 'unavailable' | 'tableFailed';
export type LobbyNotice = 'inviteLimit' | 'inviteFailed' | null;

// A guest's generated name usually arrives with the profile within a moment (as on tables).
const NAME_WAIT_MS = 3000;
// Table ages are shown in minutes.
const CLOCK_MS = 30_000;

/** The game's art for the lobby hero: its card in the page's language, else its cover. */
export type LobbyArt = {
  id: string;
  category: GameCategory;
  card: string | null;
  card2x: string | null;
  cover: string | null;
};

export type LobbyViewProps = {
  gameId: string;
  slug: string;
  title: string;
  gamePath: string;
  /** Seats per table (the game's most players; two: a duel without bots, docs/adr/0026). */
  size: number;
  /** Every game's title by manifest id: what recent players play now (docs/adr/0021). */
  gameTitles: Record<string, string>;
  art: LobbyArt;
};

// Recent players shown in the lobby (the profile lists more).
const RECENT_IN_LOBBY = 6;

/**
 * The lobby of a table game (docs/adr/0019-table-lobby-presence-invites.md): the public tables
 * with their free seats, the players online in this game, the player's recent players with their
 * site presence (docs/adr/0021), and invites to this player's table. This component holds the
 * listeners and actions; `LobbyScreen` draws them (slice 5.51), so a fixture can too.
 */
export function LobbyView({
  gameId,
  slug,
  title,
  gamePath,
  size,
  gameTitles,
  art,
}: LobbyViewProps) {
  const t = useTranslations('lobby');
  const tOnline = useTranslations('online');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const account = useAccount();
  const outgoing = useOutgoingInvites();
  // A two-seat table (Tavla): no bots and no hands or turn settings (docs/adr/0026).
  const duel = isDuelTable(size);

  const [error, setError] = useState<LobbyError | null>(() =>
    firebaseEnabled() ? null : 'unavailable',
  );
  const [tables, setTables] = useState<LobbyTable[] | null>(null);
  const [players, setPlayers] = useState<LobbyPresence[] | null>(null);
  const [myTable, setMyTable] = useState<Table | null>(null);
  const [nameTimedOut, setNameTimedOut] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<LobbyNotice>(null);
  const [now, setNow] = useState(() => Date.now());
  // "Open a table": the settings form (docs/adr/0020).
  const [setup, setSetup] = useState(false);
  const [draft, setDraft] = useState<TableSettings>(DEFAULT_TABLE_SETTINGS);
  const [draftVisibility, setDraftVisibility] = useState<TableVisibility>('public');
  // New tables, announced politely (slice 5.51).
  const [announcement, setAnnouncement] = useState('');
  const seenRef = useRef<string[] | null>(null);
  const startedRef = useRef(false);

  const uid = account.status === 'signedIn' ? account.uid : null;
  const profile = account.status === 'signedIn' ? account.profile : null;
  const name = profile?.username ?? (nameTimedOut ? tOnline('defaultName') : null);
  const character = profile?.characterId ?? null;

  useLobbyPresence(gameId, name, error ? null : 'lobby');

  // Everyone in the lobby needs an identity; a guest account is made on the spot.
  useEffect(() => {
    if (startedRef.current || error) return;
    startedRef.current = true;
    ensureGuest(locale).catch(() => setError('failed'));
    const timer = window.setTimeout(() => setNameTimedOut(true), NAME_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [error, locale]);

  // The live table list and player list.
  useEffect(() => {
    if (!uid || error === 'unavailable') return;
    let cancelled = false;
    const stops: Array<() => void> = [];
    const keep = (stop: () => void) => (cancelled ? stop() : stops.push(stop));
    watchLobbyTables(gameId, (next) => !cancelled && setTables(next))
      .then(keep)
      .catch(() => setError('failed'));
    watchLobbyPlayers(gameId, (next) => !cancelled && setPlayers(next))
      .then(keep)
      .catch(() => setError('failed'));
    return () => {
      cancelled = true;
      stops.forEach((stop) => stop());
    };
  }, [uid, gameId, error]);

  // The table this player opened or joined here before, if they still sit at it.
  useEffect(() => {
    if (!uid) return;
    const code = rememberedTable(gameId);
    if (!code) return;
    let cancelled = false;
    readTable(code)
      .then((table) => {
        if (cancelled) return;
        const valid =
          table &&
          seatOf(table, uid) >= 0 &&
          table.status !== 'closed' &&
          serverNow() - table.createdAt < LOBBY_TABLE_TTL_MS;
        if (valid) setMyTable(table);
        else rememberTable(gameId, null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [uid, gameId]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => window.clearInterval(timer);
  }, []);

  const myCode = myTable?.code ?? null;
  const listed = useMemo(
    () => (tables ? lobbyTables(tables, serverNow(), myCode) : null),
    // `now` re-sorts and drops expired tables as time passes.
    [tables, myCode, now],
  );
  const sortedPlayers = useMemo(
    () => (players ? lobbyPlayers(players, uid) : null),
    [players, uid],
  );
  const seated = myTable ? seatedUids(myTable) : [];
  const myTableOpen = myTable?.status === 'open';

  // A table someone can sit at appeared: say so in the polite live region.
  useEffect(() => {
    if (!listed) return;
    const fresh = newTables(seenRef.current, listed, myCode);
    seenRef.current = listed.map((table) => table.code);
    if (fresh.length === 1) setAnnouncement(t('newTable', { name: fresh[0]!.hostName }));
    else if (fresh.length > 1) setAnnouncement(t('newTables', { count: fresh.length }));
  }, [listed, myCode, t]);

  async function openTable(
    settings: TableSettings = DEFAULT_TABLE_SETTINGS,
    visibility: TableVisibility = 'public',
  ): Promise<string | null> {
    if (!uid || !name) return null;
    try {
      const code = await createTable({
        uid,
        name,
        gameId,
        slug,
        size,
        character,
        visibility,
        settings,
      });
      rememberTable(gameId, code);
      return code;
    } catch (cause) {
      console.warn('[lobby] table failed', cause);
      setError('tableFailed');
      return null;
    }
  }

  async function onOpenTable() {
    setBusy('open');
    const code = await openTable(draft, draftVisibility);
    if (code) router.push(`${gamePath}/table/${code}`);
    else setBusy(null);
  }

  async function onInvite(to: string) {
    if (!uid || !name) return;
    setBusy(to);
    setNotice(null);
    // Without an open table, inviting opens a public one and takes the inviter there.
    const code = myTableOpen && myCode ? myCode : await openTable();
    if (!code) {
      setBusy(null);
      return;
    }
    const status = await invitePlayer({
      from: uid,
      fromName: name,
      fromCharacter: character,
      to,
      gameId,
      slug,
      tableCode: code,
    });
    if (status === 'limit') setNotice('inviteLimit');
    else if (status === 'failed') setNotice('inviteFailed');
    if (code !== myCode) {
      router.push(`${gamePath}/table/${code}`);
      return;
    }
    setBusy(null);
  }

  const loading = !error && (listed === null || sortedPlayers === null);
  const canInvite = !!name && (!myTable || myTableOpen);

  return (
    <LobbyScreen
      title={title}
      gamePath={gamePath}
      duel={duel}
      art={art}
      error={error}
      loading={loading}
      tables={listed ?? []}
      players={sortedPlayers ?? []}
      uid={uid}
      myTable={myTable ? { code: myTable.code, open: myTableOpen } : null}
      now={serverNow()}
      busy={busy}
      ready={!!name}
      notice={notice}
      canInvite={canInvite}
      seated={seated}
      outgoing={outgoing}
      onInvite={(player) => onInvite(player.uid)}
      setup={{
        open: setup,
        draft,
        visibility: draftVisibility,
        onDraft: setDraft,
        onVisibility: setDraftVisibility,
        onOpen: (visibility) => {
          setDraftVisibility(visibility);
          setSetup(true);
        },
        onClose: () => setSetup(false),
        onSubmit: onOpenTable,
      }}
      announcement={announcement}
      quickPlay={
        <QuickPlayButton
          gameId={gameId}
          slug={slug}
          gamePath={gamePath}
          size={size}
          className={gameStyles.friendButton}
          disabled={busy !== null || loading || error !== null}
        />
      }
      recent={
        <RecentPlayers
          uid={uid}
          show={RECENT_IN_LOBBY}
          titles={gameTitles}
          headingId="lobby-recent"
          icon={<ClockIcon />}
          className={styles.panel}
          canInvite={() => canInvite}
          seated={seated}
          outgoing={outgoing}
          busy={busy}
          onInvite={(player) => onInvite(player.uid)}
          hidden={profile?.hideOnline === true}
        />
      }
    />
  );
}

export type LobbySetup = {
  open: boolean;
  draft: TableSettings;
  visibility: TableVisibility;
  onDraft(settings: TableSettings): void;
  onVisibility(visibility: TableVisibility): void;
  /** Opens the form with a visibility chosen ("Open a table" or "Private table"). */
  onOpen(visibility: TableVisibility): void;
  onClose(): void;
  onSubmit(): void;
};

export type LobbyScreenProps = {
  title: string;
  gamePath: string;
  duel: boolean;
  art: LobbyArt;
  error: LobbyError | null;
  /** The lists have not arrived yet: skeletons. */
  loading: boolean;
  /** Already in lobby order (lobbyTables). */
  tables: LobbyTable[];
  /** Already sorted (lobbyPlayers). */
  players: LobbyPresence[];
  uid: string | null;
  myTable: { code: string; open: boolean } | null;
  now: number;
  busy: string | null;
  /** The player has a name, so tables can be opened. */
  ready: boolean;
  notice: LobbyNotice;
  canInvite: boolean;
  seated: string[];
  outgoing: Record<string, Outgoing>;
  onInvite(player: LobbyPresence): void;
  setup: LobbySetup;
  /** The polite live region's text (a new table). */
  announcement: string;
  /** The Quick play button (it holds its own state). */
  quickPlay: ReactNode;
  /** The recent players panel (it loads its own list). */
  recent: ReactNode;
};

/**
 * The lobby as drawn from its data (slice 5.51): a hero with the game's art, live chips and the
 * three ways to start; the tables as cards (the player's own first, with its waiting line); the
 * players online and recent players beside them on wide screens, under them on phones.
 */
export function LobbyScreen(props: LobbyScreenProps) {
  const { title, gamePath, duel, art, error, loading, tables, players, uid, myTable } = props;
  const { now, busy, ready, notice, canInvite, seated, outgoing, onInvite, setup } = props;
  const t = useTranslations('lobby');
  const tOnline = useTranslations('online');
  const setupRef = useRef<HTMLFormElement>(null);

  // The form takes the focus when it opens.
  useEffect(() => {
    if (setup.open) setupRef.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
  }, [setup.open, setup.visibility]);

  const live = !error && !loading;
  const myCode = myTable?.code ?? null;
  const cards = mineFirst(tables, myCode);
  const myListed = myCode !== null && tables.some((table) => table.code === myCode);
  const joinable = tables.filter(canSit).length;
  const others = players.some((player) => player.uid !== uid);
  const openDisabled = busy !== null || !ready || !live;

  return (
    <div
      className={styles.lobby}
      data-lobby-state={error ? 'error' : loading ? 'loading' : 'ready'}
    >
      <Link href={gamePath} className={styles.back}>
        <ChevronLeftIcon size={18} />
        {tOnline('backToGame', { title })}
      </Link>

      <ListHero
        title={t('title', { title })}
        art
        icon={
          <CoverArt
            id={art.id}
            title={title}
            category={art.category}
            image={art.cover}
            card={art.card}
            card2x={art.card2x}
            sizes="160px"
            loading="eager"
            plain
          />
        }
        intro={t('intro')}
      >
        {error ? null : (
          <>
            <ul
              className={styles.liveChips}
              aria-label={t('glance')}
              aria-busy={loading || undefined}
            >
              {loading ? (
                <>
                  <li className={styles.chipSkeleton} aria-hidden="true" />
                  <li className={styles.chipSkeleton} aria-hidden="true" />
                </>
              ) : (
                <>
                  <li data-chip="tables">
                    <CardIcon size={16} />
                    {t('liveTables', { count: joinable })}
                  </li>
                  <li data-chip="online">
                    <span className={styles.liveDot} aria-hidden="true" />
                    {t('liveOnline', { count: players.length })}
                  </li>
                </>
              )}
            </ul>
            <div className={styles.actions} role="group" aria-label={t('actionsLabel')}>
              {props.quickPlay}
              <button
                type="button"
                className={gameStyles.secondaryButton}
                onClick={() => setup.onOpen('public')}
                disabled={openDisabled}
                aria-expanded={setup.open && setup.visibility === 'public'}
                aria-controls="lobby-open-table"
              >
                <PlusIcon size={18} />
                {t('openTable')}
              </button>
              <button
                type="button"
                className={gameStyles.secondaryButton}
                onClick={() => setup.onOpen('private')}
                disabled={openDisabled}
                aria-expanded={setup.open && setup.visibility === 'private'}
                aria-controls="lobby-open-table"
              >
                <LockIcon size={18} />
                {t('privateShort')}
              </button>
            </div>
            <p className={styles.actionsHint}>
              {duel ? t('duel.quickPlayHint') : t('quickPlayHint')}
            </p>
          </>
        )}
      </ListHero>

      <p className="visually-hidden" role="status" aria-live="polite">
        {props.announcement}
      </p>

      {error ? (
        <div role="alert">
          <EmptyState
            icon={<InfoIcon size={30} />}
            title={t(`errorTitle.${error}`)}
            text={t(`error.${error}`)}
            action={{ href: gamePath, label: tOnline('backToGame', { title }) }}
          />
        </div>
      ) : (
        <div className={styles.columns}>
          <section
            className={styles.panel}
            aria-labelledby="lobby-tables"
            aria-busy={loading || undefined}
          >
            <ShelfHeader headingId="lobby-tables" title={t('tablesTitle')} icon={<CardIcon />} />

            {setup.open ? (
              <form
                id="lobby-open-table"
                ref={setupRef}
                className={styles.setup}
                aria-labelledby="lobby-open-table-title"
                onSubmit={(event) => {
                  event.preventDefault();
                  setup.onSubmit();
                }}
              >
                <h3 id="lobby-open-table-title">{t('openTableTitle')}</h3>
                <TableSettingsFields
                  id="lobby-table"
                  settings={setup.draft}
                  onChange={setup.onDraft}
                  visibility={setup.visibility}
                  onVisibility={setup.onVisibility}
                  disabled={busy !== null}
                  duel={duel}
                />
                <div className={styles.setupActions}>
                  <button
                    type="submit"
                    className={gameStyles.friendButton}
                    disabled={busy !== null || !ready}
                  >
                    {busy === 'open' ? t('opening') : t('openTableSubmit')}
                  </button>
                  <button
                    type="button"
                    className={gameStyles.secondaryButton}
                    onClick={setup.onClose}
                    disabled={busy !== null}
                  >
                    {t('cancel')}
                  </button>
                </div>
              </form>
            ) : null}

            {live && myTable && !myListed ? (
              <div className={styles.myTable} data-open={myTable.open || undefined}>
                <p>
                  {myTable.open ? <span className={styles.pulse} aria-hidden="true" /> : null}
                  <span>{t('myTableNotice', { code: myTable.code })}</span>
                </p>
                <Link
                  href={`${gamePath}/table/${myTable.code}`}
                  className={gameStyles.friendButton}
                >
                  {t('backToTable')}
                </Link>
              </div>
            ) : null}

            {loading ? (
              <>
                <p className={styles.loadingLine} role="status">
                  <span className={gameStyles.spinner} aria-hidden="true" />
                  {t('preparing')}
                </p>
                <ul className={styles.tables} aria-hidden="true">
                  {[0, 1, 2].map((index) => (
                    <li key={index} className={styles.skeletonCard}>
                      <span className={styles.skeletonFace} />
                      <span className={styles.skeletonLines}>
                        <span />
                        <span />
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : cards.length === 0 ? (
              <EmptyState
                icon={<CardIcon size={30} />}
                title={t('emptyTitle')}
                text={duel ? t('duel.emptyText') : t('emptyText')}
                action={{
                  onClick: () => setup.onOpen('public'),
                  label: t('openTable'),
                  icon: <PlusIcon size={18} />,
                  disabled: openDisabled,
                }}
              />
            ) : (
              <ul className={styles.tables}>
                {cards.map((table) => (
                  <TableCard
                    key={table.code}
                    table={table}
                    mine={table.code === myCode}
                    gamePath={gamePath}
                    now={now}
                    duel={duel}
                  />
                ))}
              </ul>
            )}
          </section>

          <div className={styles.side}>
            <section
              className={styles.panel}
              aria-labelledby="lobby-players"
              aria-busy={loading || undefined}
            >
              <div className={styles.panelHead}>
                <ShelfHeader
                  headingId="lobby-players"
                  title={t('onlineTitle')}
                  icon={<UsersIcon />}
                />
                {live ? (
                  <span className={styles.count}>
                    {t('onlineCount', { count: players.length })}
                  </span>
                ) : null}
              </div>
              {notice ? (
                <p className={styles.notice} role="alert">
                  {t(notice)}
                </p>
              ) : null}
              {loading ? (
                <ul className={styles.players} aria-hidden="true">
                  {[0, 1, 2].map((index) => (
                    <li key={index} className={styles.skeletonRow}>
                      <span className={styles.skeletonFace} />
                      <span className={styles.skeletonLines}>
                        <span />
                        <span />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <>
                  <OnlinePlayers
                    players={players}
                    me={uid}
                    seated={seated}
                    canInvite={canInvite}
                    outgoing={outgoing}
                    busy={busy}
                    onInvite={onInvite}
                  />
                  {!others ? (
                    <p className={styles.empty}>{duel ? t('duel.nobody') : t('nobody')}</p>
                  ) : !myTable?.open ? (
                    <p className={styles.hint}>
                      <InfoIcon size={16} />
                      <span>{t('inviteHint')}</span>
                    </p>
                  ) : null}
                </>
              )}
            </section>
            {live ? props.recent : null}
          </div>
        </div>
      )}
    </div>
  );
}

function TableCard({
  table,
  mine,
  gamePath,
  now,
  duel,
}: {
  table: LobbyTable;
  mine: boolean;
  gamePath: string;
  now: number;
  /** Two seats, no bots (docs/adr/0026). */
  duel: boolean;
}) {
  const t = useTranslations('lobby');
  const free = freeSeatCount(table);
  const status = tableStatus(table);
  const href = `${gamePath}/table/${table.code}`;
  return (
    <li className={styles.table} data-status={status} data-mine={mine || undefined}>
      <div className={styles.tableTop}>
        <PlayerFace
          uid={table.code}
          name={table.hostName}
          character={table.hostCharacter}
          size={48}
        />
        <div className={styles.tableText}>
          <span className={styles.nameRow}>
            <strong className={styles.playerName}>{table.hostName}</strong>
            {mine ? <span className={styles.mineTag}>{t('yourTable')}</span> : null}
          </span>
          <span className={styles.playerMeta}>
            <span>{t('host')}</span>
            <span aria-hidden="true">·</span>
            <span>{t('tableCode', { code: table.code })}</span>
            <span aria-hidden="true">·</span>
            <span>{t('age', { minutes: minutesSince(table.createdAt, now) })}</span>
          </span>
        </div>
        <span className={styles.statusTag} data-status={status}>
          {status === 'open' ? t('freeSeats', { count: free }) : t(`status.${status}`)}
        </span>
      </div>

      <div className={styles.seatRow}>
        <span className={styles.seatIcons} aria-hidden="true">
          {table.seats.map((seat, index) => (
            <span
              key={index}
              className={styles.seatIcon}
              data-kind={seat.kind}
              title={seat.kind === 'empty' ? t('emptySeat') : seat.name}
            >
              {seat.kind === 'player' ? (
                <PlayerFace
                  uid={`${table.code}-${index}`}
                  name={seat.name}
                  character={seat.character}
                  size={30}
                />
              ) : seat.kind === 'bot' ? (
                <BotIcon size={16} />
              ) : null}
            </span>
          ))}
        </span>
        <span className={styles.seatCount} aria-hidden="true">
          {t('seatsFilled', { taken: takenSeats(table), size: table.seats.length })}
        </span>
        <span className="visually-hidden">
          {duel
            ? t('duel.seatsSummary', { players: playerCount(table), free })
            : t('seatsSummary', {
                players: playerCount(table),
                bots: botCount(table),
                free,
              })}
        </span>
      </div>

      <div className={styles.tableFoot}>
        <span className={styles.tableSettings}>
          <TableSettingsSummary
            settings={table.settings}
            autoStart={table.autoStart && table.status === 'open'}
            duel={duel}
          />
        </span>
        {mine ? (
          <Link href={href} className={gameStyles.secondaryButton}>
            {t('backToTable')}
          </Link>
        ) : canSit(table) ? (
          <Link
            href={href}
            className={gameStyles.friendButton}
            aria-label={t('sitLabel', { code: table.code, name: table.hostName })}
          >
            {t('sit')}
          </Link>
        ) : null}
      </div>

      {mine && status === 'open' ? (
        <p className={styles.waiting}>
          <span className={styles.pulse} aria-hidden="true" />
          {duel ? t('duel.waiting') : t('waiting')}
        </p>
      ) : null}
    </li>
  );
}
