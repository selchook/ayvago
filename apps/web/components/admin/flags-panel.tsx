'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { reviewFlag, type ScoreFlag } from '@/lib/admin/queries';
import { afterReview, isFlagReason } from '@/lib/admin/panel';
import { formatScore } from '@/lib/format';
import { EmptyState } from '../catalog/empty-state';
import { ShelfHeader } from '../catalog/shelf-header';
import { CheckIcon, UserIcon } from '../icons';
import {
  AlertIcon,
  BanIcon,
  FlagIcon,
  RefreshIcon,
  ShieldCheckIcon,
  TimerIcon,
  XCircleIcon,
} from './admin-icons';
import { ConfirmDialog, LoadError, Pill, Skeleton, Toast, useToast } from './admin-parts';
import type { AdminGame } from './admin-view';
import styles from './admin.module.css';
import { GameThumb } from './game-thumb';

type Action = 'approve' | 'reject' | 'ban';

/**
 * Flagged scores as review cards (slice 2.3; cards since slice 5.55). The list is loaded by the
 * panel around it, so the tab's count badge and the overview follow every review.
 */
export function FlagsPanel({
  games,
  flags,
  error,
  onReload,
  onReviewed,
}: {
  games: AdminGame[];
  flags: ScoreFlag[] | null;
  error: boolean;
  onReload: () => void;
  /** The list after a review (the panel above owns it). */
  onReviewed: (next: (current: ScoreFlag[]) => ScoreFlag[]) => void;
}) {
  const t = useTranslations('admin');
  const [busy, setBusy] = useState<string | null>(null);
  const [banning, setBanning] = useState<ScoreFlag | null>(null);
  const { toast, show, close } = useToast();

  async function act(flag: ScoreFlag, action: Action) {
    setBusy(flag.sessionId);
    try {
      await reviewFlag(flag.sessionId, action);
      onReviewed((current) => afterReview(current, flag, action));
      show(t(`flags.done.${action}`, { name: flag.username }));
    } catch {
      show(t('actionFailed'), 'error');
    } finally {
      setBusy(null);
      setBanning(null);
    }
  }

  return (
    <section className={styles.card} aria-labelledby="flags-heading" data-testid="flags-panel">
      <ShelfHeader
        headingId="flags-heading"
        title={flags ? t('flags.title', { count: flags.length }) : t('tabs.flags')}
        icon={<FlagIcon />}
      />
      <p className={styles.note}>{t('flags.intro')}</p>
      {error ? (
        <LoadError onRetry={onReload} />
      ) : !flags ? (
        <Skeleton kind="cards" />
      ) : (
        <FlagList
          games={games}
          flags={flags}
          busy={busy}
          onAct={(flag, action) => (action === 'ban' ? setBanning(flag) : void act(flag, action))}
          onReload={onReload}
        />
      )}
      <ConfirmDialog
        open={banning !== null}
        busy={busy !== null}
        danger
        testId="ban-confirm"
        title={t('ban.title', { name: banning?.username ?? '' })}
        body={t('ban.body', { name: banning?.username ?? '' })}
        confirmLabel={t('flags.ban')}
        cancelLabel={t('cancel')}
        onConfirm={() => (banning ? void act(banning, 'ban') : undefined)}
        onCancel={() => setBanning(null)}
      />
      <Toast toast={toast} onClose={close} />
    </section>
  );
}

/** The review cards, or a friendly "Nothing to review" (exported for the component test). */
export function FlagList({
  games,
  flags,
  busy,
  onAct,
  onReload,
}: {
  games: AdminGame[];
  flags: ScoreFlag[];
  /** The session being reviewed: every action waits for it. */
  busy: string | null;
  onAct: (flag: ScoreFlag, action: Action) => void;
  onReload: () => void;
}) {
  const t = useTranslations('admin');
  if (flags.length === 0) {
    return (
      <EmptyState
        icon={<ShieldCheckIcon size={32} />}
        title={t('flags.emptyTitle')}
        text={t('flags.empty')}
        action={{
          onClick: onReload,
          label: t('flags.checkAgain'),
          icon: <RefreshIcon size={18} />,
        }}
      />
    );
  }
  return (
    <ul className={styles.flagList}>
      {flags.map((flag) => (
        <FlagCard
          key={flag.sessionId}
          flag={flag}
          game={games.find((g) => g.gameId === flag.gameId)}
          busy={busy}
          onAct={onAct}
        />
      ))}
    </ul>
  );
}

function FlagCard({
  flag,
  game,
  busy,
  onAct,
}: {
  flag: ScoreFlag;
  game: AdminGame | undefined;
  busy: string | null;
  onAct: (flag: ScoreFlag, action: Action) => void;
}) {
  const t = useTranslations('admin');
  const locale = useLocale();
  const format = useFormatter();
  const working = busy === flag.sessionId;
  const server = Math.round(flag.serverDurationMs / 1000);
  const client = Math.round(flag.durationMs / 1000);
  const headingId = `flag-${flag.sessionId}`;
  return (
    <li
      className={styles.flagCard}
      aria-labelledby={headingId}
      aria-busy={working}
      data-testid="flag-card"
    >
      <GameThumb game={game} id={flag.gameId} />
      <div className={styles.flagMain}>
        <div className={styles.flagTop}>
          <h3 id={headingId} className={styles.flagGame}>
            {game?.title ?? flag.gameId}
          </h3>
          <p className={styles.flagScore} data-testid="flag-score">
            {formatScore(flag.score, game?.scoreFormat ?? 'number', locale)}
          </p>
        </div>
        <p className={styles.flagMeta}>
          <span className={styles.flagPlayer}>
            <UserIcon size={16} />
            <strong>{flag.username}</strong>
          </span>
          {flag.isGuest ? <Pill>{t('chips.guest')}</Pill> : null}
          <time dateTime={new Date(flag.achievedAt).toISOString()}>
            {format.dateTime(flag.achievedAt, { dateStyle: 'medium', timeStyle: 'short' })}
          </time>
        </p>
        <p className={styles.flagDuration}>
          <TimerIcon size={16} />
          <span>{t('flags.durations', { server, client })}</span>
        </p>
        <ul className={styles.chips} aria-label={t('flags.reasonsLabel')}>
          {flag.reasons.map((reason) => (
            <li key={reason}>
              <Pill tone="warning" icon={<AlertIcon size={14} />}>
                {isFlagReason(reason) ? t(`flags.reasons.${reason}`) : reason}
              </Pill>
            </li>
          ))}
          {flag.continued ? (
            <li>
              <Pill>{t('flags.continued')}</Pill>
            </li>
          ) : null}
        </ul>
        <div className={styles.flagActions}>
          <button
            type="button"
            className={styles.approve}
            disabled={busy !== null}
            aria-busy={working}
            onClick={() => onAct(flag, 'approve')}
          >
            <CheckIcon size={18} />
            {t('flags.approve')}
          </button>
          <button
            type="button"
            className={styles.plain}
            disabled={busy !== null}
            onClick={() => onAct(flag, 'reject')}
          >
            <XCircleIcon size={18} />
            {t('flags.reject')}
          </button>
          <button
            type="button"
            className={`${styles.danger} ${styles.pushEnd}`}
            disabled={busy !== null}
            onClick={() => onAct(flag, 'ban')}
          >
            <BanIcon size={18} />
            {t('flags.ban')}
          </button>
        </div>
      </div>
    </li>
  );
}
