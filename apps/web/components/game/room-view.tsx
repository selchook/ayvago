'use client';

import type { Locale } from '@ayvago/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ensureGuest, useAccount } from '@/lib/account/store';
import { firebaseEnabled } from '@/lib/firebase/client';
import type { PlatformMessage } from '@/lib/gha/bridge';
import { hasTurn } from '@/lib/netcode/ice';
import { loadIceServers, openPeerLink, type LinkRoute, type PeerLink } from '@/lib/netcode/link';
import { parseRoomCode } from '@/lib/netcode/room-code';
import { createRoom, joinRoom, trackPresence, watchRoom, type Room } from '@/lib/netcode/rooms';
import { useSiteActivity } from '@/lib/presence/use-site-presence';
import { useRouter } from '@/i18n/navigation';
import { GamePlayer, type GamePlayerProps, type MatchBinding } from './game-player';
import type { Copied } from './room-parts';
import { RoomScreen, type RoomScreenView } from './room-screen';

type View = RoomScreenView;

export type RoomViewProps = Omit<GamePlayerProps, 'match' | 'comingSoon'> & {
  /** null: create a new room and move to its address. */
  code: string | null;
  gamePath: string;
  /** The game's card art for the page header (slice 5.52). */
  thumb: ReactNode;
};

// A guest's generated name usually arrives with the profile within a moment.
const NAME_WAIT_MS = 3000;
// A short drop (a phone switching networks) is not a leave yet.
const LEAVE_GRACE_MS = 4000;

/** The online room: create or join, invite link, then the game for both players. */
export function RoomView(props: RoomViewProps) {
  const { code, gamePath, slug, gameId, title, thumb, ...playerProps } = props;
  const t = useTranslations('online');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const account = useAccount();

  const [view, setView] = useState<View>(() =>
    firebaseEnabled() ? { kind: 'loading' } : { kind: 'error', reason: 'unavailable' },
  );
  const [room, setRoom] = useState<Room | null>(null);
  const [route, setRoute] = useState<LinkRoute>('connecting');
  const [nameTimedOut, setNameTimedOut] = useState(false);
  const [inviteUrl, setInviteUrl] = useState('');
  const [copied, setCopied] = useState<Copied>(null);
  const [gameOn, setGameOn] = useState(false);
  const [peerAway, setPeerAway] = useState(false);
  const [canShare, setCanShare] = useState(false);

  const startedRef = useRef(false);
  const linkRef = useRef<PeerLink | null>(null);
  const posterRef = useRef<((message: PlatformMessage) => void) | null>(null);
  const queueRef = useRef<PlatformMessage[]>([]);

  const uid = account.status === 'signedIn' ? account.uid : null;
  const profileName = account.status === 'signedIn' ? (account.profile?.username ?? null) : null;
  const name = profileName ?? (nameTimedOut ? t('defaultName') : null);
  // The character chosen on the profile page goes with the seat (protocol 2.2).
  const myCharacter = account.status === 'signedIn' ? (account.profile?.characterId ?? null) : null;
  const roomCode = code === null ? null : parseRoomCode(code);
  const isHost = view.kind === 'room' && view.isHost;
  const peerUid = room ? (isHost ? room.guestUid : room.hostUid) : null;
  const peerName = room ? ((isHost ? room.guestName : room.hostName) ?? '') : '';
  const peerCharacter = room ? (isHost ? room.guestCharacter : room.hostCharacter) : null;
  const seatCharacter =
    (room ? (isHost ? room.hostCharacter : room.guestCharacter) : null) ?? myCharacter;
  const peerSession = (peerUid && room?.online[peerUid]) || null;
  const peerOnline = peerSession !== null;

  // Site presence (docs/adr/0021): waiting in a room counts as "at a table", then "playing".
  useSiteActivity(view.kind === 'room' ? (gameOn ? 'playing' : 'table') : null, gameId, true);

  // Messages for the game wait until it has its seat (GHA_START).
  const deliver = useCallback((message: PlatformMessage) => {
    if (posterRef.current) posterRef.current(message);
    else queueRef.current.push(message);
  }, []);

  // Every player needs an identity; a guest account is made on the spot.
  useEffect(() => {
    if (view.kind === 'error') return;
    ensureGuest(locale).catch(() => setView({ kind: 'error', reason: 'failed' }));
    const timer = window.setTimeout(() => setNameTimedOut(true), NAME_WAIT_MS);
    return () => window.clearTimeout(timer);
    // Runs once per page; the locale does not change while a room is open.
  }, []);

  // Create the room, or take a seat in the one from the link.
  useEffect(() => {
    if (!uid || !name || startedRef.current || view.kind !== 'loading') return;
    startedRef.current = true;
    if (code === null) {
      createRoom({ uid, name, gameId, slug, character: myCharacter })
        .then((created) => router.replace(`${gamePath}/room/${created}`))
        .catch(() => setView({ kind: 'error', reason: 'failed' }));
      return;
    }
    if (!roomCode) {
      setView({ kind: 'error', reason: 'missing' });
      return;
    }
    joinRoom(roomCode, uid, name, myCharacter)
      .then((result) => {
        if (result.kind === 'host' || result.kind === 'guest') {
          if (result.room.slug !== slug) {
            router.replace(`/games/${result.room.slug}/room/${roomCode}`);
            return;
          }
          setRoom(result.room);
          setView({ kind: 'room', isHost: result.kind === 'host' });
        } else setView({ kind: 'error', reason: result.kind });
      })
      .catch(() => setView({ kind: 'error', reason: 'failed' }));
  }, [uid, name, myCharacter, view.kind, code, roomCode, gameId, slug, gamePath, router]);

  // Live room state and this player's presence.
  useEffect(() => {
    if (view.kind !== 'room' || !roomCode || !uid) return;
    let cancelled = false;
    const stops: Array<() => void> = [];
    watchRoom(roomCode, (next) => {
      if (cancelled) return;
      if (next) setRoom(next);
      else setView({ kind: 'error', reason: 'closed' });
    }).then((stop) => (cancelled ? stop() : stops.push(stop)));
    trackPresence(roomCode, uid).then((stop) => (cancelled ? stop() : stops.push(stop)));
    setInviteUrl(`${window.location.origin}${window.location.pathname}`);
    setCanShare(typeof navigator.share === 'function');
    return () => {
      cancelled = true;
      stops.forEach((stop) => stop());
    };
  }, [view.kind, roomCode, uid]);

  // The connection to the other player, once both seats are taken.
  useEffect(() => {
    if (view.kind !== 'room' || !roomCode || !uid || !peerUid) return;
    let cancelled = false;
    loadIceServers()
      .then((iceServers) =>
        openPeerLink({
          code: roomCode,
          me: uid,
          peer: peerUid,
          isHost,
          iceServers,
          // Always through TURN (ADR 0012): the players never see each other's IP address.
          // Without TURN credentials, connect directly rather than fall back to the slow relay.
          forceTurn: hasTurn(iceServers),
          onMessage(json) {
            try {
              deliver({ type: 'GHA_MOVE_IN', data: JSON.parse(json) as unknown });
            } catch {
              // Not JSON: ignore.
            }
          },
          onRoute: setRoute,
        }),
      )
      .then((link) => {
        if (cancelled) link.close();
        else linkRef.current = link;
      })
      .catch((error) => console.warn('[netcode] link failed', error));
    return () => {
      cancelled = true;
      linkRef.current?.close();
      linkRef.current = null;
    };
  }, [view.kind, roomCode, uid, peerUid, isHost, deliver]);

  // The game appears once the other player is here, and then stays.
  useEffect(() => {
    if (peerOnline && peerName) setGameOn(true);
  }, [peerOnline, peerName]);

  // Tell the game when the other player leaves (after a grace period) and comes back. A new
  // page session means a reload: their game restarted, even if they were back within the grace.
  const awayRef = useRef(false);
  const sessionRef = useRef<string | null>(null);
  useEffect(() => {
    if (!gameOn) return;
    if (peerSession) {
      const previous = sessionRef.current;
      sessionRef.current = peerSession;
      if (awayRef.current) deliver({ type: 'GHA_PEER_JOIN', name: peerName });
      else if (previous && previous !== peerSession) {
        deliver({ type: 'GHA_PEER_LEAVE' });
        deliver({ type: 'GHA_PEER_JOIN', name: peerName });
      }
      awayRef.current = false;
      setPeerAway(false);
      return;
    }
    const timer = window.setTimeout(() => {
      awayRef.current = true;
      setPeerAway(true);
      deliver({ type: 'GHA_PEER_LEAVE' });
    }, LEAVE_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [gameOn, peerSession, peerName, deliver]);

  const seatName = gameOn ? peerName : '';
  const seatPeerCharacter = gameOn ? peerCharacter : null;
  const ownCharacter = gameOn ? seatCharacter : null;
  const match = useMemo<MatchBinding>(
    () => ({
      seat: { isHost, peerName: seatName, peerCharacter: seatPeerCharacter },
      character: ownCharacter,
      send: (json) => linkRef.current?.send(json),
      attach(post) {
        posterRef.current = post;
        queueRef.current.splice(0).forEach(post);
        return () => {
          if (posterRef.current === post) posterRef.current = null;
        };
      },
    }),
    [isHost, seatName, seatPeerCharacter, ownCharacter],
  );

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copyInvite(what: 'link' | 'code') {
    try {
      await navigator.clipboard.writeText(what === 'link' ? inviteUrl : (roomCode ?? ''));
      setCopied(what);
    } catch {
      // Clipboard access refused; the link is still selectable in the field.
    }
  }

  async function shareInvite() {
    try {
      await navigator.share({ title, text: t('shareText', { title }), url: inviteUrl });
    } catch {
      // The share sheet was cancelled.
    }
  }

  return (
    <RoomScreen
      view={view}
      title={title}
      gamePath={gamePath}
      thumb={thumb}
      roomCode={roomCode}
      room={room}
      isHost={isHost}
      gameOn={gameOn}
      me={
        uid && name
          ? {
              uid,
              name,
              character: seatCharacter,
              avatarId: account.status === 'signedIn' ? (account.profile?.avatarId ?? null) : null,
              level: account.status === 'signedIn' ? (account.profile?.level ?? null) : null,
            }
          : null
      }
      peerUid={peerUid}
      peerName={peerName}
      peerCharacter={peerCharacter}
      peerOnline={peerOnline}
      peerAway={peerAway}
      route={route}
      inviteUrl={inviteUrl}
      copied={copied}
      canShare={canShare}
      onCopyLink={() => copyInvite('link')}
      onCopyCode={() => copyInvite('code')}
      onShare={shareInvite}
      player={
        gameOn ? (
          <GamePlayer
            {...playerProps}
            slug={slug}
            gameId={gameId}
            title={title}
            comingSoon={false}
            match={match}
          />
        ) : null
      }
    />
  );
}
