'use client';

import type { CharacterId } from '@ayvago/shared';
import { useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';
import { codeGroups } from '@/lib/netcode/room-ui';
import { Link } from '@/i18n/navigation';
import { EmptyState } from '../catalog/empty-state';
import { BotIcon, CheckIcon, CopyIcon, ShareIcon, UsersIcon } from '../icons';
import { LevelTag } from '../leaderboard/medal';
import { PlayerFace } from '../lobby/player-face';
import gameStyles from './game.module.css';
import styles from './room.module.css';

// The parts of the room and table pages (slice 5.52). They draw from props only, so the pages'
// screens and the tests share them.

type Href = ComponentProps<typeof Link>['href'];

/** The page header: the game's card art, an eyebrow, the title, chips and the ways out. */
export function RoomHeader({
  eyebrow,
  title,
  thumb,
  chips,
  children,
}: {
  eyebrow: string;
  title: string;
  /** The game's card art (decorative). */
  thumb: ReactNode;
  /** `<li>` chips: the code, the visibility, the connection. */
  chips?: ReactNode;
  /** Links and the leave button. */
  children?: ReactNode;
}) {
  return (
    <header className={styles.head}>
      <span className={styles.thumb}>{thumb}</span>
      <div className={styles.headText}>
        <p className={styles.eyebrow}>
          <UsersIcon size={16} />
          {eyebrow}
        </p>
        <h1 className={styles.headTitle}>{title}</h1>
        {chips ? <ul className={styles.chips}>{chips}</ul> : null}
      </div>
      {children ? <div className={styles.headActions}>{children}</div> : null}
    </header>
  );
}

/** One header chip; `route` gives it the connection dot. */
export function Chip({
  icon,
  route,
  code = false,
  children,
}: {
  icon?: ReactNode;
  route?: string;
  /** Spaced, tabular letters for a room or table code. */
  code?: boolean;
  children: ReactNode;
}) {
  return (
    <li className={code ? `${styles.chip} ${styles.chipCode}` : styles.chip} data-route={route}>
      {icon}
      {children}
    </li>
  );
}

/** A framed link pill (back to the game, the lobby). */
export function PillLink({
  href,
  icon,
  children,
}: {
  href: Href;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={styles.pill} prefetch={false}>
      {icon}
      {children}
    </Link>
  );
}

/** Create (or settings) → invite → play, with the current step marked for screen readers. */
export function StepList({
  label,
  steps,
  current,
  doneLabel,
}: {
  label: string;
  steps: string[];
  current: number;
  /** Read after a finished step ("Create, done"). */
  doneLabel: string;
}) {
  return (
    <ol className={styles.steps} aria-label={label}>
      {steps.map((name, index) => {
        const state = index < current ? 'done' : index === current ? 'current' : 'next';
        return (
          <li
            key={name}
            className={styles.step}
            data-state={state}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            <span className={styles.stepDot} aria-hidden="true">
              {state === 'done' ? <CheckIcon size={14} /> : index + 1}
            </span>
            <span className={styles.stepName}>
              {name}
              {state === 'done' ? <span className="visually-hidden">, {doneLabel}</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export type Copied = 'link' | 'code' | null;

/**
 * The invite: the code as key caps (read letter by letter to screen readers), Copy link, Copy
 * code and the native share sheet where there is one, and the link itself. A polite status line
 * says what was copied.
 */
export function SharePanel({
  code,
  codeLabel,
  url,
  canShare,
  copied,
  onCopyLink,
  onCopyCode,
  onShare,
}: {
  code: string;
  codeLabel: string;
  url: string;
  canShare: boolean;
  copied: Copied;
  onCopyLink(): void;
  onCopyCode(): void;
  onShare(): void;
}) {
  const t = useTranslations('online');
  return (
    <div className={styles.share}>
      <p className={styles.codeLabel} aria-hidden="true">
        {codeLabel}
      </p>
      <p className={styles.code} data-code={code}>
        <span className="visually-hidden">
          {codeLabel}: {code.split('').join(' ')}
        </span>
        {codeGroups(code).map((group, index) => (
          <span key={index} className={styles.codeGroup} aria-hidden="true">
            {group.split('').map((letter, at) => (
              <kbd key={at} className={styles.cap}>
                {letter}
              </kbd>
            ))}
          </span>
        ))}
      </p>
      <div className={styles.shareButtons}>
        <button
          type="button"
          className={`${gameStyles.friendButton} ${styles.action}`}
          onClick={onCopyLink}
          data-copy="link"
        >
          {copied === 'link' ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
          {copied === 'link' ? t('copied') : t('copy')}
        </button>
        <button
          type="button"
          className={`${gameStyles.secondaryButton} ${styles.action}`}
          onClick={onCopyCode}
          data-copy="code"
        >
          {copied === 'code' ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
          {copied === 'code' ? t('codeCopied') : t('copyCode')}
        </button>
        {canShare ? (
          <button
            type="button"
            className={`${gameStyles.secondaryButton} ${styles.action}`}
            onClick={onShare}
          >
            <ShareIcon size={18} />
            {t('share')}
          </button>
        ) : null}
      </div>
      <label className={styles.link}>
        <span className="visually-hidden">{t('inviteLabel')}</span>
        <input readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
      </label>
      <p className="visually-hidden" role="status">
        {copied === 'link' ? t('copied') : copied === 'code' ? t('codeCopied') : ''}
      </p>
    </div>
  );
}

export type Presence = 'here' | 'joining' | 'away';

/** What a seat holds, as the player cards draw it. */
export type SeatView =
  | {
      kind: 'player';
      uid: string;
      name: string;
      character: CharacterId | null;
      avatarId?: string | null;
      /** Known for this player (their profile) and for others in the lobby list. */
      level?: number | null;
      me?: boolean;
      host?: boolean;
      presence?: Presence | null;
    }
  | { kind: 'bot'; name: string }
  | { kind: 'empty'; number: number };

/**
 * A player card: the character (or avatar) with a presence dot, the name, You / Host / level /
 * Bot tags, and the host's action. `versus` stacks it for a two-player match; `row` lays a seat
 * of a larger table out in one line. An empty seat is a dashed placeholder.
 */
export function SeatCard({
  seat,
  layout,
  hostLabel,
  action,
}: {
  seat: SeatView;
  layout: 'versus' | 'row';
  hostLabel: string;
  action?: ReactNode;
}) {
  const t = useTranslations('online');
  const tTable = useTranslations('table');
  const size = layout === 'versus' ? 72 : 48;
  const me = seat.kind === 'player' && seat.me;
  return (
    <li
      className={styles.seat}
      data-layout={layout}
      data-kind={seat.kind}
      data-me={me || undefined}
      data-presence={(seat.kind === 'player' && seat.presence) || undefined}
    >
      {seat.kind === 'player' ? (
        <span className={styles.face}>
          <PlayerFace
            uid={seat.uid}
            name={seat.name}
            character={seat.character}
            avatarId={seat.avatarId ?? null}
            size={size}
          />
          {seat.presence ? (
            <span className={styles.dot} data-presence={seat.presence} aria-hidden="true" />
          ) : null}
        </span>
      ) : seat.kind === 'bot' ? (
        <span className={styles.botFace} style={{ width: size, height: size }} aria-hidden="true">
          <BotIcon size={Math.round(size * 0.5)} />
        </span>
      ) : (
        <span className={styles.emptyFace} style={{ width: size, height: size }} aria-hidden="true">
          {layout === 'row' ? seat.number : <UsersIcon size={28} />}
        </span>
      )}
      <span className={styles.seatText}>
        {seat.kind === 'empty' ? (
          <span className={styles.seatName}>
            {layout === 'row' ? (
              <span className="visually-hidden">{tTable('seatLabel', { n: seat.number })}: </span>
            ) : null}
            {t('seatEmpty')}
          </span>
        ) : (
          <span className={styles.seatName}>{seat.name}</span>
        )}
        {seat.kind === 'player' ? (
          <span className={styles.tags}>
            {seat.me ? (
              <span className={styles.tag} data-tone="accent">
                {t('you')}
              </span>
            ) : null}
            {seat.host ? <span className={styles.tag}>{hostLabel}</span> : null}
            <LevelTag level={seat.level ?? null} />
            {layout === 'row' && seat.presence === 'away' ? (
              <span className={styles.tag}>{t('presence.away')}</span>
            ) : null}
          </span>
        ) : seat.kind === 'bot' ? (
          <span className={styles.tags}>
            <span className={styles.tag}>{tTable('bot')}</span>
          </span>
        ) : null}
        {layout === 'versus' && seat.kind === 'player' && seat.presence ? (
          <span className={styles.presence}>{t(`presence.${seat.presence}`)}</span>
        ) : null}
      </span>
      {action}
    </li>
  );
}

/** Two player cards with "VS" between them. */
export function Versus({ label, children }: { label: string; children: [ReactNode, ReactNode] }) {
  const t = useTranslations('online');
  return (
    <ul className={styles.versus} aria-label={label}>
      {children[0]}
      <li className={styles.vs} aria-hidden="true">
        {t('versus')}
      </li>
      {children[1]}
    </ul>
  );
}

/** A calm "waiting" line: three slow dots (still under reduced motion) and the text. */
export function WaitingLine({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p className={styles.waiting} role="status" id={id}>
      <span className={styles.dots} aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      {children}
    </p>
  );
}

/** "Preparing the room…": a spinner card. */
export function LoadingCard({ children, steps }: { children: ReactNode; steps?: ReactNode }) {
  return (
    <section className={`${styles.panel} ${styles.loading}`} aria-busy="true">
      {steps}
      <span className={styles.spinner} aria-hidden="true" />
      <p className={styles.text} role="status">
        {children}
      </p>
    </section>
  );
}

/**
 * A room or table that cannot be used: the list pages' empty state (slice 5.47) with the main way
 * on as its button and the other ways out as pills under it.
 */
export function RoomProblem({
  icon,
  title,
  text,
  actions,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  actions: Array<{ href: string; label: string }>;
}) {
  const [first, ...rest] = actions;
  if (!first) return null;
  return (
    <section className={styles.problem} role="alert" data-problem>
      <EmptyState icon={icon} title={title} text={text} action={first} />
      {rest.length ? (
        <ul className={styles.problemLinks}>
          {rest.map((action) => (
            <li key={action.href}>
              <PillLink href={action.href}>{action.label}</PillLink>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** The players over a running game: faces and names, "VS" between two. */
export function MatchPlayers({
  label,
  seats,
  versus,
}: {
  label: string;
  seats: SeatView[];
  versus: boolean;
}) {
  const t = useTranslations('online');
  return (
    <ul className={styles.matchPlayers} aria-label={label}>
      {seats.flatMap((seat, index) => {
        if (seat.kind === 'empty') return [];
        const away = seat.kind === 'player' && seat.presence === 'away';
        const item = (
          <li key={index} className={styles.matchPlayer} data-away={away || undefined}>
            {seat.kind === 'player' ? (
              <PlayerFace
                uid={seat.uid}
                name={seat.name}
                character={seat.character}
                avatarId={seat.avatarId ?? null}
                size={28}
              />
            ) : (
              <span className={styles.matchBot} aria-hidden="true">
                <BotIcon size={16} />
              </span>
            )}
            <span>
              {seat.name}
              {seat.kind === 'player' && seat.me ? <small> ({t('you')})</small> : null}
              {away ? <span className="visually-hidden"> ({t('presence.away')})</span> : null}
            </span>
          </li>
        );
        return versus && index > 0
          ? [
              <li key={`vs-${index}`} className={styles.matchVs} aria-hidden="true">
                {t('versus')}
              </li>,
              item,
            ]
          : [item];
      })}
    </ul>
  );
}
