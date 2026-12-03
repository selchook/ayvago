'use client';

import type { LobbyPresence, TableSettings, TableVisibility } from '@ayvago/shared';
import { useTranslations } from 'next-intl';
import type { CSSProperties, ReactNode, Ref } from 'react';
import type { Outgoing } from '@/lib/lobby/outgoing';
import {
  seatCount,
  tableErrorActions,
  tableStep,
  type TableErrorReason,
} from '@/lib/netcode/room-ui';
import { canStart, seatedUids } from '@/lib/netcode/table-data';
import type { Table } from '@/lib/netcode/tables';
import { ShelfHeader } from '../catalog/shelf-header';
import {
  BellIcon,
  ChevronLeftIcon,
  ClockIcon,
  CloseIcon,
  DiceIcon,
  ExitIcon,
  GlobeIcon,
  HourglassIcon,
  InfoIcon,
  PlayIcon,
  SearchIcon,
  ShareIcon,
  UsersIcon,
} from '../icons';
import { OnlinePlayers } from '../lobby/online-players';
import lobbyStyles from '../lobby/lobby.module.css';
import gameStyles from './game.module.css';
import { LeaveTableDialog, type LeaveMode } from './leave-table-dialog';
import {
  Chip,
  LoadingCard,
  MatchPlayers,
  PillLink,
  RoomHeader,
  RoomProblem,
  SeatCard,
  SharePanel,
  StepList,
  Versus,
  WaitingLine,
  type Copied,
  type SeatView,
} from './room-parts';
import { TableSettingsFields, TableSettingsSummary } from './table-settings';
import styles from './room.module.css';

export type TableError = TableErrorReason;

export type TableScreenView =
  | { kind: 'loading' }
  | { kind: 'error'; reason: TableError }
  /** "Open a table": the player picks the settings first (docs/adr/0020). */
  | { kind: 'setup' }
  | { kind: 'table' };

/** Shown when another player took over as host. */
export type HostNotice = { kind: 'you' } | { kind: 'other'; name: string } | null;

/** Everything the table page draws, from TableView's state (slice 5.52). */
export type TableScreenProps = {
  view: TableScreenView;
  table: Table | null;
  title: string;
  gamePath: string;
  /** The game's card art for the header. */
  thumb: ReactNode;
  /** Number of seats. */
  size: number;
  tableCode: string | null;
  uid: string | null;
  /** This player's avatar and level, for their own card. */
  myAvatar: string | null;
  myLevel: number | null;
  isHost: boolean;
  mySeat: number;
  playing: boolean;
  duel: boolean;
  busy: boolean;
  hostNotice: HostNotice;
  hostIndex: number;
  hostName: string;
  autoStart: boolean;
  /** Seconds left on the auto-start countdown; null when it is off. */
  left: number | null;
  ready: boolean;
  /** Seats whose player left during the game (after the grace period). */
  away: number[];
  seatedHere: boolean;
  waitingHere: boolean;
  leaving: boolean;
  departed: boolean;
  leaveMode: LeaveMode;
  confirmLeave: boolean;
  leaveFailed: boolean;
  leaveButtonRef?: Ref<HTMLButtonElement>;
  inviteUrl: string;
  copied: Copied;
  canShare: boolean;
  draft: TableSettings;
  draftVisibility: TableVisibility;
  creating: boolean;
  /** The player has an identity and a name: they can open a table or invite. */
  canCreate: boolean;
  canInvite: boolean;
  /** The game's lobby list (sorted); also gives the seated players' levels. */
  lobbyPlayers: LobbyPresence[];
  outgoing: Record<string, Outgoing>;
  inviting: string | null;
  inviteNotice: 'inviteLimit' | 'inviteFailed' | null;
  /** The game, once it is on. */
  player: ReactNode;
  onCopyLink(): void;
  onCopyCode(): void;
  onShare(): void;
  onOpenLeave(): void;
  onLeave(): void;
  onStay(): void;
  onDraft(settings: TableSettings): void;
  onDraftVisibility(visibility: TableVisibility): void;
  onCreate(): void;
  onAddBot(index: number): void;
  onClearSeat(index: number): void;
  onStart(): void;
  onVisibility(isPublic: boolean): void;
  onAutoStart(on: boolean): void;
  onSettings(settings: TableSettings): void;
  onInvite(player: LobbyPresence): void;
};

const ERROR_ICON: Record<TableError, ReactNode> = {
  full: <UsersIcon size={30} />,
  started: <PlayIcon size={30} />,
  missing: <SearchIcon size={30} />,
  closed: <CloseIcon size={30} />,
  expired: <HourglassIcon size={30} />,
  failed: <InfoIcon size={30} />,
  unavailable: <GlobeIcon size={30} />,
};

/** A switch row: the label, its hint under it, the switch at the end (slice 5.45's look). */
function SwitchRow({
  id,
  label,
  hint,
  checked,
  disabled,
  data,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  data?: `data-${string}`;
  onChange(checked: boolean): void;
}) {
  return (
    <div className={styles.switchRow}>
      <label className={styles.switchLabel} htmlFor={id}>
        {label}
      </label>
      <p id={`${id}-hint`} className={styles.switchHint}>
        {hint}
      </p>
      <span className={styles.switch}>
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-describedby={`${id}-hint`}
          {...(data ? { [data]: true } : {})}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className={styles.switchTrack} aria-hidden="true" />
      </span>
    </div>
  );
}

/** The table page: settings, seats, invite, the host's start, then the game for everyone. */
export function TableScreen(props: TableScreenProps) {
  const { view, table, title, gamePath, thumb, size, tableCode, uid, myAvatar, myLevel } = props;
  const { isHost, mySeat, playing, duel, busy, hostNotice, hostIndex, hostName } = props;
  const { autoStart, left, ready, away, seatedHere, waitingHere, leaving, departed } = props;
  const { leaveMode, confirmLeave, leaveFailed, leaveButtonRef, inviteUrl, copied } = props;
  const { canShare, draft, draftVisibility, creating, canCreate, canInvite } = props;
  const { lobbyPlayers, outgoing, inviting, inviteNotice, player } = props;
  const { onCopyLink, onCopyCode, onShare, onOpenLeave, onLeave, onStay } = props;
  const { onDraft, onDraftVisibility, onCreate, onAddBot, onClearSeat, onStart } = props;
  const { onVisibility, onAutoStart, onSettings, onInvite } = props;
  const t = useTranslations('table');
  const tOnline = useTranslations('online');
  const tLobby = useTranslations('lobby');

  const waiting = view.kind === 'table' && !!table && !playing && !departed;
  const steps = (current: number) => (
    <StepList
      label={t('steps.label')}
      steps={[t('steps.settings'), t('steps.invite'), t('steps.play')]}
      current={current}
      doneLabel={tOnline('steps.done')}
    />
  );

  function seatView(index: number): SeatView {
    const seat = table?.seats[index] ?? null;
    if (!seat) return { kind: 'empty', number: index + 1 };
    if (seat.kind === 'bot') return { kind: 'bot', name: seat.name };
    const me = index === mySeat;
    const level = lobbyPlayers.find((player) => player.uid === seat.uid)?.level ?? null;
    return {
      kind: 'player',
      uid: seat.uid,
      name: seat.name,
      character: seat.character,
      avatarId: me ? myAvatar : null,
      level: me ? (myLevel ?? level) : level,
      me,
      host: index === hostIndex,
      presence: playing
        ? away.includes(index)
          ? 'away'
          : 'here'
        : table?.online[seat.uid]
          ? 'here'
          : 'away',
    };
  }

  function seatAction(index: number): ReactNode {
    if (!table || !isHost || index === hostIndex) return null;
    const seat = table.seats[index];
    if (seat === null) {
      return table.settings.bots ? (
        <button
          type="button"
          className={styles.seatAction}
          disabled={busy}
          onClick={() => onAddBot(index)}
        >
          {t('addBot')}
        </button>
      ) : null;
    }
    return (
      <button
        type="button"
        className={styles.seatAction}
        data-tone="quiet"
        disabled={busy}
        onClick={() => onClearSeat(index)}
      >
        {seat?.kind === 'bot' ? t('removeBot') : t('removePlayer')}
      </button>
    );
  }

  const chips: ReactNode[] = [];
  if (tableCode && view.kind === 'table') {
    chips.push(
      <Chip key="code" code>
        {t('tableCode', { code: tableCode })}
      </Chip>,
    );
  }
  if (table && view.kind === 'table') {
    chips.push(
      <Chip
        key="visibility"
        icon={table.visibility === 'public' ? <GlobeIcon size={14} /> : <UsersIcon size={14} />}
      >
        {table.visibility === 'public' ? t('public') : t('private')}
      </Chip>,
    );
  }

  const awayNames = away
    .map((index) => table?.seats[index]?.name)
    .filter((name): name is string => !!name);
  const duelOrder = mySeat === 1 ? [1, 0] : [0, 1];
  const count = table ? seatCount(table) : null;

  return (
    <div
      className={styles.page}
      data-room-state={playing ? 'playing' : view.kind}
      data-wide={waiting || undefined}
      data-host={isHost || undefined}
    >
      <RoomHeader
        eyebrow={t('eyebrow', { count: size })}
        title={t('title', { title })}
        thumb={thumb}
        chips={chips.length ? chips : null}
      >
        <PillLink href={`${gamePath}/lobby`} icon={<UsersIcon size={16} />}>
          {t('lobbyLink')}
        </PillLink>
        <PillLink href={gamePath} icon={<ChevronLeftIcon size={16} />}>
          {tOnline('backToGame', { title })}
        </PillLink>
        {seatedHere || leaving ? (
          <button
            ref={leaveButtonRef}
            type="button"
            className={styles.leave}
            aria-haspopup="dialog"
            disabled={leaving}
            onClick={onOpenLeave}
            data-leave
          >
            <ExitIcon size={16} /> {t('leave.button')}
          </button>
        ) : null}
      </RoomHeader>

      <LeaveTableDialog
        open={confirmLeave && (seatedHere || leaving)}
        mode={leaveMode}
        busy={leaving}
        failed={leaveFailed}
        onLeave={onLeave}
        onStay={onStay}
      />

      {departed ? <LoadingCard>{t('leave.leaving')}</LoadingCard> : null}

      {hostNotice && view.kind === 'table' ? (
        <p className={styles.notice} role="status" data-host-notice={hostNotice.kind}>
          <InfoIcon size={18} />
          {hostNotice.kind === 'you'
            ? duel
              ? t('duel.youAreHost')
              : t('youAreHost')
            : t('hostChanged', { name: hostNotice.name })}
        </p>
      ) : null}

      {view.kind === 'loading' ? <LoadingCard>{t('preparing')}</LoadingCard> : null}

      {view.kind === 'error' ? (
        <RoomProblem
          icon={ERROR_ICON[view.reason]}
          title={t(`errorTitle.${view.reason}`)}
          text={t(`error.${view.reason}`)}
          actions={tableErrorActions(view.reason).map((action) =>
            action === 'lobby'
              ? { href: `${gamePath}/lobby`, label: t('backToLobby') }
              : action === 'newTable'
                ? { href: `${gamePath}/table`, label: t('newTable') }
                : { href: gamePath, label: tOnline('backToGame', { title }) },
          )}
        />
      ) : null}

      {view.kind === 'setup' ? (
        <section className={styles.panel} aria-labelledby="table-setup-heading">
          {steps(0)}
          <ShelfHeader
            headingId="table-setup-heading"
            title={t('setupTitle')}
            icon={<DiceIcon />}
          />
          <p className={styles.text}>{t('setupBody')}</p>
          <TableSettingsFields
            id="new-table"
            settings={draft}
            onChange={onDraft}
            visibility={draftVisibility}
            onVisibility={onDraftVisibility}
            disabled={creating}
            duel={duel}
          />
          <div className={styles.startRow}>
            <button
              type="button"
              className={`${gameStyles.friendButton} ${styles.action}`}
              disabled={!canCreate || creating}
              onClick={onCreate}
            >
              <UsersIcon size={18} />
              {creating ? tLobby('opening') : t('createTable')}
            </button>
          </div>
        </section>
      ) : null}

      {waiting && table ? (
        <div className={styles.columns}>
          <div className={styles.column}>
            <section className={styles.panel} aria-labelledby="table-heading">
              {steps(tableStep(table))}
              {autoStart && left !== null ? (
                <div className={styles.countdown} data-countdown={left}>
                  <p role="timer" className={styles.countdownText}>
                    <ClockIcon size={18} />
                    {left > 0
                      ? t('countdown', { seconds: left })
                      : ready || table.settings.bots
                        ? t('starting')
                        : t('waitingPlayers')}
                  </p>
                  <span
                    className={styles.countdownBar}
                    aria-hidden="true"
                    style={{ '--countdown': Math.min(1, left / 20) } as CSSProperties}
                  />
                  <p className={styles.text}>
                    {duel
                      ? t('duel.countdown')
                      : table.settings.bots
                        ? t('countdownBots')
                        : t('countdownNoBots')}
                  </p>
                </div>
              ) : null}

              <div className={styles.panelHead}>
                <ShelfHeader headingId="table-heading" title={t('seats')} icon={<UsersIcon />} />
                {count ? (
                  <ul className={styles.chips}>
                    <Chip>{t('seatsCount', count)}</Chip>
                  </ul>
                ) : null}
              </div>

              {duel ? (
                <Versus label={t('seats')}>
                  <SeatCard
                    layout="versus"
                    seat={seatView(duelOrder[0]!)}
                    hostLabel={t('host')}
                    action={seatAction(duelOrder[0]!)}
                  />
                  <SeatCard
                    layout="versus"
                    seat={seatView(duelOrder[1]!)}
                    hostLabel={t('host')}
                    action={seatAction(duelOrder[1]!)}
                  />
                </Versus>
              ) : (
                <ol className={styles.seatGrid} aria-label={t('seats')}>
                  {table.seats.map((_, index) => (
                    <SeatCard
                      key={index}
                      layout="row"
                      seat={seatView(index)}
                      hostLabel={t('host')}
                      action={seatAction(index)}
                    />
                  ))}
                </ol>
              )}

              {isHost ? (
                <div className={styles.startRow}>
                  <button
                    type="button"
                    className={`${gameStyles.friendButton} ${styles.action}`}
                    disabled={busy || !canStart(table)}
                    onClick={onStart}
                    data-start
                  >
                    <PlayIcon size={18} />
                    {ready || duel ? t('start') : t('startWithBots')}
                  </button>
                  {!ready ? (
                    <p className={styles.text}>
                      {duel
                        ? t('duel.startHint')
                        : table.settings.bots
                          ? t('startHintBots')
                          : t('startHintNoBots')}
                    </p>
                  ) : null}
                </div>
              ) : !autoStart ? (
                <WaitingLine>{t('waitingHost', { name: hostName })}</WaitingLine>
              ) : null}
            </section>

            <section className={styles.panel} aria-labelledby="table-invite-heading">
              <ShelfHeader
                headingId="table-invite-heading"
                title={t('inviteTitle')}
                icon={<ShareIcon />}
              />
              <p className={styles.text}>{duel ? t('duel.inviteBody') : t('inviteBody')}</p>
              {tableCode ? (
                <SharePanel
                  code={tableCode}
                  codeLabel={t('codeLabel')}
                  url={inviteUrl}
                  canShare={canShare}
                  copied={copied}
                  onCopyLink={onCopyLink}
                  onCopyCode={onCopyCode}
                  onShare={onShare}
                />
              ) : null}
            </section>
          </div>

          <div className={styles.column}>
            {!duel || isHost ? (
              <section className={styles.panel} aria-labelledby="table-settings-heading">
                <ShelfHeader
                  headingId="table-settings-heading"
                  title={t('settings.title')}
                  icon={<DiceIcon />}
                />
                {isHost ? (
                  <>
                    {duel ? null : (
                      <>
                        <p className={styles.text}>{t('settingsHostHint')}</p>
                        <TableSettingsFields
                          id="table"
                          settings={table.settings}
                          disabled={busy}
                          onChange={onSettings}
                        />
                      </>
                    )}
                    <fieldset className={styles.switches}>
                      <legend className={styles.switchesTitle}>{t('lobbyOptions')}</legend>
                      <SwitchRow
                        id="table-visibility"
                        label={t('visibilityLabel')}
                        hint={t('visibilityHint')}
                        checked={table.visibility === 'public'}
                        disabled={busy}
                        onChange={onVisibility}
                      />
                      {table.visibility === 'public' ? (
                        <SwitchRow
                          id="table-autostart"
                          label={t('autoStartLabel')}
                          hint={t('autoStartHint')}
                          checked={autoStart}
                          disabled={busy}
                          data="data-auto-start"
                          onChange={onAutoStart}
                        />
                      ) : null}
                    </fieldset>
                  </>
                ) : (
                  <TableSettingsSummary settings={table.settings} autoStart={autoStart} />
                )}
              </section>
            ) : null}

            {waitingHere ? (
              <section className={styles.panel} aria-labelledby="table-online-heading">
                <ShelfHeader
                  headingId="table-online-heading"
                  title={t('inviteOnlineTitle')}
                  icon={<BellIcon />}
                />
                {inviteNotice ? (
                  <p className={lobbyStyles.notice} role="alert">
                    {tLobby(inviteNotice)}
                  </p>
                ) : null}
                {lobbyPlayers.some((player) => player.uid !== uid) ? (
                  <OnlinePlayers
                    players={lobbyPlayers}
                    me={uid}
                    seated={seatedUids(table)}
                    canInvite={canInvite}
                    outgoing={outgoing}
                    busy={inviting}
                    onInvite={onInvite}
                    hideMe
                  />
                ) : (
                  <p className={styles.text}>{t('inviteOnlineEmpty')}</p>
                )}
              </section>
            ) : null}
          </div>
        </div>
      ) : null}

      {playing && player && table ? (
        <>
          <div className={styles.match} aria-live="polite">
            <MatchPlayers
              label={t('match')}
              versus={duel}
              seats={table.seats.map((_, index) => seatView(index))}
            />
            <TableSettingsSummary settings={table.settings} duel={duel} />
            {awayNames.length ? (
              <p className={styles.notice} data-tone="warning">
                <InfoIcon size={18} />
                {t(duel ? 'duel.peerAway' : 'peerAway', { name: awayNames.join(', ') })}
              </p>
            ) : null}
          </div>
          {player}
        </>
      ) : null}
    </div>
  );
}
