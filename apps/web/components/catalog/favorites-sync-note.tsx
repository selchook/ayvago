'use client';

import { useAccount, type AccountState } from '@/lib/account/store';
import { SyncNote, type SyncKind } from './favorite-parts';
import styles from './favorites.module.css';

/** Where the favorites live for this account state; null while the account is still loading. */
export function syncKind(account: AccountState): SyncKind | null {
  if (account.status === 'loading') return null;
  if (account.status !== 'signedIn') return 'local';
  return account.isGuest ? 'guest' : 'account';
}

/**
 * The favorites page's sync note (slice 5.49) for the account in this browser. It keeps its
 * place, empty, while the account loads, so the page does not jump.
 */
export function FavoritesSyncNote() {
  const account = useAccount();
  const kind = syncKind(account);
  if (!kind) return <div className={styles.syncPending} aria-hidden="true" />;
  // Without Firebase (local builds) there is no sign-in to link to.
  return <SyncNote kind={kind} signIn={account.status !== 'disabled'} />;
}
