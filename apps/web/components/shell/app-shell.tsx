import { getTranslations } from 'next-intl/server';
import { AdHost } from '../ads/ad-host';
import { InstallPrompt } from '../pwa/install-prompt';
import { MAIN_CONTENT_ID } from './main-id';
import { SideNav } from './side-nav';
import { SiteFooter } from './site-footer';
import { TopBar } from './top-bar';
import styles from './shell.module.css';

export async function AppShell({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('nav');
  return (
    <div className={styles.shell}>
      <a href={`#${MAIN_CONTENT_ID}`} className={styles.skipLink}>
        {t('skipToContent')}
      </a>
      <TopBar />
      <SideNav />
      <main id={MAIN_CONTENT_ID} className={styles.content}>
        {/* Grows to fill the column, so the footer ends even a short page at the bottom. */}
        <div className={styles.page}>{children}</div>
        <SiteFooter />
      </main>
      <InstallPrompt />
      {/* Ads (Phase 3): renders and loads nothing unless ads are configured and switched on. */}
      <AdHost />
    </div>
  );
}
