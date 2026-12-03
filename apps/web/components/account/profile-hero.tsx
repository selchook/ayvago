'use client';

import {
  ACHIEVEMENTS,
  characterPreviewPath,
  levelProgress,
  type ProgressSummary,
} from '@ayvago/shared';
import { useLocale, useTranslations } from 'next-intl';
import { ClockIcon, JoystickIcon, MedalIcon, PlayIcon } from '../icons';
import { Avatar } from './avatar';
import { LevelChip, useLevelLabel } from './level-chip';
import menuStyles from './account.module.css';
import progressStyles from './progress.module.css';
import styles from './profile.module.css';
import type { SignedInAccount, SignedInProfile } from './profile-view';

/**
 * The profile's hero (slice 5.45): the player's character large (their avatar without one), the
 * name, level and XP bar, the member-since date and the headline numbers. Guests get a nudge to
 * save their progress. `summary` is null while the progress summary loads.
 */
export function ProfileHero({
  account,
  profile,
  summary,
  accountMeta,
}: {
  account: SignedInAccount;
  profile: SignedInProfile;
  summary: ProgressSummary | null;
  /** "Signed in with Google" or the email; null for a guest. */
  accountMeta: string | null;
}) {
  const t = useTranslations('profile');
  const tp = useTranslations('progress');
  const ta = useTranslations('account');
  const locale = useLocale();
  const levelLabel = useLevelLabel();
  const number = new Intl.NumberFormat(locale);
  // The summary is the fresher copy; the profile carries the same XP for the first paint.
  const xp = summary?.xp ?? profile.xp;
  const { level, into, needed } = levelProgress(xp);
  const memberSince = profile.createdAt
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(profile.createdAt)
    : null;

  const pending = t('statPending');
  const minutes = summary ? Math.floor(summary.playSeconds / 60) : 0;
  const unlocked = summary
    ? ACHIEVEMENTS.filter((achievement) => achievement.id in summary.achievements).length
    : 0;
  const tiles = [
    {
      key: 'runs',
      icon: <PlayIcon size={18} />,
      label: tp('statRuns'),
      value: summary ? number.format(summary.runs) : pending,
    },
    {
      key: 'games',
      icon: <JoystickIcon size={18} />,
      label: tp('statGames'),
      value: summary ? number.format(summary.games.length) : pending,
    },
    {
      key: 'badges',
      icon: <MedalIcon size={18} />,
      label: t('statBadges'),
      value: summary ? tp('count', { value: unlocked, target: ACHIEVEMENTS.length }) : pending,
    },
    {
      key: 'time',
      icon: <ClockIcon size={18} />,
      label: tp('statPlayTime'),
      value: !summary
        ? pending
        : minutes >= 60
          ? tp('playHours', { hours: Math.floor(minutes / 60), minutes: minutes % 60 })
          : tp('playMinutes', { minutes }),
    },
  ];

  return (
    <section className={styles.hero} aria-labelledby="profile-name" data-testid="profile-hero">
      <div className={styles.portrait} data-character={profile.characterId ?? undefined}>
        {profile.characterId ? (
          <img
            className={styles.portraitArt}
            src={characterPreviewPath(profile.characterId)}
            alt=""
            width={144}
            height={176}
          />
        ) : (
          <span className={styles.portraitAvatar}>
            <Avatar
              uid={account.uid}
              name={profile.username}
              avatarId={profile.avatarId}
              size={72}
            />
          </span>
        )}
        <span className={styles.portraitLevel}>
          <LevelChip xp={xp} size={48} label={levelLabel(xp)} />
        </span>
      </div>

      <div className={styles.heroInfo}>
        <h2 id="profile-name" className={styles.name} data-testid="profile-name">
          {profile.username}
        </h2>
        <p className={styles.meta}>
          {account.isGuest ? (
            <span className={menuStyles.badge}>{ta('guestBadge')}</span>
          ) : accountMeta ? (
            <span className={styles.metaText}>{accountMeta}</span>
          ) : null}
          {memberSince ? <span>{t('memberSince', { date: memberSince })}</span> : null}
        </p>
      </div>

      <div className={styles.heroLevel}>
        <p className={styles.heroLevelHead}>
          <strong>{tp('level', { level })}</strong>
          <span>{tp('totalXp', { xp: number.format(xp) })}</span>
        </p>
        <div
          className={progressStyles.bar}
          role="progressbar"
          aria-label={levelLabel(xp)}
          aria-valuemin={0}
          aria-valuemax={needed || 1}
          aria-valuenow={needed ? into : 1}
        >
          <span style={{ width: `${needed ? (into / needed) * 100 : 100}%` }} />
        </div>
        <p className={styles.heroLevelMeta}>
          {needed ? (
            <>
              <span>
                {tp('xpOf', { into: number.format(into), needed: number.format(needed) })}
              </span>
              <span>{tp('toNext', { xp: number.format(needed - into), next: level + 1 })}</span>
            </>
          ) : (
            <span>{tp('maxLevel')}</span>
          )}
        </p>
      </div>

      <dl className={styles.heroStats} aria-label={t('statsLabel')}>
        {tiles.map((tile) => (
          <div key={tile.key} data-stat={tile.key}>
            <dt>
              <span className={styles.statIcon} aria-hidden="true">
                {tile.icon}
              </span>
              {tile.label}
            </dt>
            <dd>{tile.value}</dd>
          </div>
        ))}
      </dl>

      {account.isGuest ? (
        <div className={styles.guestCallout} data-testid="guest-callout">
          <p>{t('guestCallout')}</p>
          <a className={styles.calloutButton} href="#account">
            {t('guestCalloutAction')}
          </a>
        </div>
      ) : null}
    </section>
  );
}
