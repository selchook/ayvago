'use client';

import type { CharacterId } from '@ayvago/shared';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { LinkRoute } from '@/lib/netcode/link';
import { roomErrorActions, roomStep, type RoomErrorReason } from '@/lib/netcode/room-ui';
import type { Room } from '@/lib/netcode/rooms';
import { ShelfHeader } from '../catalog/shelf-header';
import {
  ChevronLeftIcon,
  CloseIcon,
  GlobeIcon,
  HourglassIcon,
  InfoIcon,
  SearchIcon,
  ShareIcon,
  UsersIcon,
} from '../icons';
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
import styles from './room.module.css';

export type RoomError = RoomErrorReason;

export type RoomScreenView =
  { kind: 'loading' } | { kind: 'error'; reason: RoomError } | { kind: 'room'; isHost: boolean };

/** This player as the cards show them. */
export type RoomMe = {
  uid: string;
  name: string;
  character: CharacterId | null;
  avatarId: string | null;
  level: number | null;
};

/** Everything the room page draws, from RoomView's state (slice 5.52). */
export type RoomScreenProps = {
  view: RoomScreenView;
  title: string;
  gamePath: string;
  /** The game's card art for the header. */
  thumb: ReactNode;
  roomCode: string | null;
  room: Room | null;
  isHost: boolean;
  gameOn: boolean;
  /** Null until this player has an identity. */
  me: RoomMe | null;
  peerUid: string | null;
  peerName: string;
  peerCharacter: CharacterId | null;
  peerOnline: boolean;
  peerAway: boolean;
  route: LinkRoute;
  inviteUrl: string;
  copied: Copied;
  canShare: boolean;
  onCopyLink(): void;
  onCopyCode(): void;
  onShare(): void;
  /** The game, once both players are here. */
  player: ReactNode;
};

const ERROR_ICON: Record<RoomError, ReactNode> = {
  full: <UsersIcon size={30} />,
  missing: <SearchIcon size={30} />,
  closed: <CloseIcon size={30} />,
  expired: <HourglassIcon size={30} />,
  failed: <InfoIcon size={30} />,
  unavailable: <GlobeIcon size={30} />,
};

/** The private room with a friend: created, shared, waiting, then the game for both. */
export function RoomScreen(props: RoomScreenProps) {
  const { view, title, gamePath, thumb, roomCode, room, isHost, gameOn, me } = props;
  const { peerUid, peerName, peerCharacter, peerOnline, peerAway, route } = props;
  const { inviteUrl, copied, canShare, onCopyLink, onCopyCode, onShare, player } = props;
  const t = useTranslations('online');

  const guestJoined = !!room?.guestUid && !!room.guestName;
  const steps = (current: number) => (
    <StepList
      label={t('steps.label')}
      steps={[t('steps.create'), t('steps.invite'), t('steps.play')]}
      current={current}
      doneLabel={t('steps.done')}
    />
  );
  const meSeat: SeatView | null = me
    ? { kind: 'player', ...me, me: true, host: isHost, presence: 'here' }
    : null;
  const peerSeat: SeatView =
    peerUid && peerName
      ? {
          kind: 'player',
          uid: peerUid,
          name: peerName,
          character: peerCharacter,
          host: !isHost,
          presence: gameOn ? (peerAway ? 'away' : 'here') : peerOnline ? 'here' : 'joining',
        }
      : { kind: 'empty', number: 2 };

  const chips = [
    roomCode && view.kind === 'room' ? (
      <Chip key="code" code>
        {t('roomCode', { code: roomCode })}
      </Chip>
    ) : null,
  ].filter(Boolean);

  return (
    <div className={styles.page} data-room-state={gameOn ? 'playing' : view.kind}>
      <RoomHeader
        eyebrow={t('eyebrow')}
        title={t('title', { title })}
        thumb={thumb}
        chips={chips.length ? chips : null}
      >
        <PillLink href={gamePath} icon={<ChevronLeftIcon size={16} />}>
          {t('backToGame', { title })}
        </PillLink>
      </RoomHeader>

      {view.kind === 'loading' ? (
        <LoadingCard steps={steps(0)}>{t('preparing')}</LoadingCard>
      ) : null}

      {view.kind === 'error' ? (
        <RoomProblem
          icon={ERROR_ICON[view.reason]}
          title={t(`errorTitle.${view.reason}`)}
          text={t(`error.${view.reason}`)}
          actions={roomErrorActions(view.reason).map((action) =>
            action === 'newRoom'
              ? { href: `${gamePath}/room`, label: t('newRoom') }
              : { href: gamePath, label: t('backToGame', { title }) },
          )}
        />
      ) : null}

      {view.kind === 'room' && !gameOn ? (
        <section className={`${styles.panel} ${styles.focus}`} aria-labelledby="invite-heading">
          {steps(roomStep({ ready: true, isHost, guestJoined }))}
          {isHost && !guestJoined ? (
            <>
              <ShelfHeader
                headingId="invite-heading"
                title={t('inviteTitle')}
                icon={<ShareIcon />}
              />
              <p className={styles.text}>{t('inviteBody')}</p>
              {roomCode ? (
                <SharePanel
                  code={roomCode}
                  codeLabel={t('codeLabel')}
                  url={inviteUrl}
                  canShare={canShare}
                  copied={copied}
                  onCopyLink={onCopyLink}
                  onCopyCode={onCopyCode}
                  onShare={onShare}
                />
              ) : null}
              <hr className={styles.divider} />
            </>
          ) : (
            <h2 id="invite-heading" className="visually-hidden">
              {t('players')}
            </h2>
          )}
          {meSeat ? (
            <Versus label={t('players')}>
              <SeatCard layout="versus" seat={meSeat} hostLabel={t('host')} />
              <SeatCard layout="versus" seat={peerSeat} hostLabel={t('host')} />
            </Versus>
          ) : null}
          <WaitingLine>
            {guestJoined || !isHost
              ? t('waitingFor', { name: peerName || (room?.guestName ?? '') })
              : t('waitingFriend')}
          </WaitingLine>
          <p className={styles.text}>
            {isHost && !guestJoined ? t('waitingHint') : t('guestHint', { name: peerName })}
          </p>
        </section>
      ) : null}

      {gameOn ? (
        <>
          <div className={styles.match} aria-live="polite">
            <MatchPlayers
              label={t('match')}
              versus
              seats={meSeat ? [meSeat, peerSeat] : [peerSeat]}
            />
            <ul className={styles.chips}>
              <Chip route={route}>{t(`route.${route}`)}</Chip>
            </ul>
            {peerAway ? (
              <p className={styles.notice} data-tone="warning">
                <InfoIcon size={18} />
                {t('peerAway', { name: peerName })}
              </p>
            ) : null}
          </div>
          {player}
        </>
      ) : null}
    </div>
  );
}
