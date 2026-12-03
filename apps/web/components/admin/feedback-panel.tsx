'use client';

import { NEGATIVE_REASONS } from '@ayvago/shared';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { gameFeedback, type Feedback } from '@/lib/admin/queries';
import { ShelfHeader } from '../catalog/shelf-header';
import { ChevronDownIcon } from '../icons';
import { MessageIcon } from './admin-icons';
import { LoadError, Pill, Skeleton, useLoad } from './admin-parts';
import type { AdminGame } from './admin-view';
import styles from './admin.module.css';
import { GameThumb } from './game-thumb';

/** Negative feedback of one game over 14 days (slice 2.3; bars and comment cards since 5.55). */
export function FeedbackPanel({ games }: { games: AdminGame[] }) {
  const t = useTranslations('admin');
  const [gameId, setGameId] = useState(games[0]?.gameId ?? '');
  const load = useCallback(() => gameFeedback(gameId), [gameId]);
  const { data, error, reload } = useLoad<Feedback>(load);
  const game = games.find((g) => g.gameId === gameId);
  return (
    <section
      className={styles.card}
      aria-labelledby="feedback-heading"
      data-testid="feedback-panel"
    >
      <ShelfHeader
        headingId="feedback-heading"
        title={t('feedback.title')}
        icon={<MessageIcon />}
      />
      <div className={styles.pickRow}>
        <GameThumb game={game} id={gameId} />
        <label className={styles.field}>
          <span>{t('games.game')}</span>
          <span className={styles.select}>
            <select value={gameId} onChange={(event) => setGameId(event.target.value)}>
              {games.map((g) => (
                <option key={g.gameId} value={g.gameId}>
                  {g.title}
                </option>
              ))}
            </select>
            <ChevronDownIcon size={18} />
          </span>
        </label>
      </div>
      {error ? (
        <LoadError onRetry={reload} />
      ) : !data ? (
        <Skeleton kind="rows" count={4} />
      ) : (
        <FeedbackView data={data} />
      )}
    </section>
  );
}

/** The reasons as bars and the latest comments (exported for the component test). */
export function FeedbackView({ data }: { data: Feedback }) {
  const t = useTranslations('admin');
  const tv = useTranslations('vote');
  const format = useFormatter();
  const top = Math.max(1, ...NEGATIVE_REASONS.map((reason) => data.reasons[reason]));
  return (
    <>
      <div className={styles.subHead}>
        <h3>{t('feedback.reasons')}</h3>
        <Pill tone={data.count > 0 ? 'warning' : 'success'}>
          {t('feedback.count', { count: data.count })}
        </Pill>
      </div>
      {data.count === 0 ? (
        <p className={styles.note}>{t('feedback.none')}</p>
      ) : (
        <ul className={styles.bars}>
          {NEGATIVE_REASONS.map((reason) => (
            <li key={reason}>
              <span>{tv(`reasons.${reason}`)}</span>
              <span className={styles.bar} aria-hidden="true">
                <span style={{ width: `${(data.reasons[reason] / top) * 100}%` }} />
              </span>
              <span className={styles.barValue}>{format.number(data.reasons[reason])}</span>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.subHead}>
        <h3>{t('feedback.comments')}</h3>
      </div>
      {data.comments.length === 0 ? (
        <p className={styles.note}>{t('feedback.noComments')}</p>
      ) : (
        <ul className={styles.comments}>
          {data.comments.map((comment, i) => (
            <li key={i} className={styles.comment}>
              <q>{comment.text}</q>
              <time dateTime={new Date(comment.at).toISOString()} className={styles.note}>
                {format.dateTime(comment.at, { dateStyle: 'medium' })}
              </time>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
