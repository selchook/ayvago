'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { DownloadIcon, PaletteIcon, SparkleIcon, TrophyIcon, UserIcon } from '../icons';
import styles from './profile.module.css';

/** The profile's sections in page order (slice 5.45); each id is a section's anchor. */
export const PROFILE_SECTIONS = ['progress', 'bests', 'settings', 'account', 'data'] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

const ICONS: Record<ProfileSection, ReactNode> = {
  progress: <SparkleIcon size={18} />,
  bests: <TrophyIcon size={18} />,
  settings: <PaletteIcon size={18} />,
  account: <UserIcon size={18} />,
  data: <DownloadIcon size={18} />,
};

/**
 * In-page navigation (slice 5.45): a sticky column beside the sections on wide screens, a sticky
 * row of chips under the top bar on narrower ones. The link of the section being read is marked
 * with `aria-current`.
 */
export function ProfileNav() {
  const t = useTranslations('profile.nav');
  const [active, setActive] = useState<ProfileSection>('progress');

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const visible = new Map<string, boolean>();
    // A section counts as being read while it crosses a band near the top of the screen.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) visible.set(entry.target.id, entry.isIntersecting);
        const first = PROFILE_SECTIONS.find((id) => visible.get(id));
        if (first) setActive(first);
      },
      { rootMargin: '-20% 0px -70% 0px' },
    );
    for (const id of PROFILE_SECTIONS) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, []);

  return (
    <nav className={styles.sectionNav} aria-label={t('label')} data-testid="profile-nav">
      <ul>
        {PROFILE_SECTIONS.map((id) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={active === id ? 'location' : undefined}
              onClick={() => setActive(id)}
            >
              <span className={styles.navIcon} aria-hidden="true">
                {ICONS[id]}
              </span>
              {t(id)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
