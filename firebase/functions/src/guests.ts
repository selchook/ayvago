import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { fail } from './errors';
import { logger } from 'firebase-functions';
import {
  EMPTY_LIBRARY,
  mergeLibraries,
  sanitizeLibrary,
} from '../../../packages/shared/src/library';
import { auth, db } from './admin';
import { moveScores, refreshPlayerRows, syncPlayerRows } from './leaderboards';
import { moveProgress } from './progress';
import { moveRecentPlayers, removeFromRecentPlayers } from './recent';
import { removeVotes } from './votes';

/**
 * Firestore documents that belong to a player; deleted together with the account. After the
 * board rows and votes, `users/{uid}` goes with every subcollection under it (library, play stats
 * of any game, including games no longer in the catalog, recent players, and whatever is added
 * there later). The player also leaves other players' recent-player lists.
 */
export async function deletePlayerData(uid: string) {
  await syncPlayerRows(uid, null);
  await removeVotes(uid);
  await removeFromRecentPlayers(uid);
  const profile = db().doc(`users/${uid}`);
  const key = (await profile.get()).get('usernameKey') as string | undefined;
  // The reservation first: if the recursive delete stops halfway, a retry still finds the key.
  if (key) await db().doc(`usernames/${key}`).delete();
  await db().recursiveDelete(profile);
}

/**
 * mergeGuestAccount({ guestIdToken }): after a guest signs in with a Google or Facebook account
 * that already exists, the client calls this as that account with the guest's ID token (taken
 * before switching) as proof of ownership. The guest's library, progress (XP, achievements) and recent players join
 * the account's, and the guest account is deleted.
 */
export async function mergeGuestAccount(request: CallableRequest<unknown>) {
  const caller = request.auth;
  if (!caller) throw fail('unauthenticated', 'signed-out');
  if (caller.token.firebase?.sign_in_provider === 'anonymous') {
    throw fail('failed-precondition', 'registered-only');
  }
  const data = request.data as { guestIdToken?: unknown } | null;
  if (typeof data?.guestIdToken !== 'string') throw fail('invalid-argument', 'token');

  let guestUid: string;
  try {
    const decoded = await auth().verifyIdToken(data.guestIdToken);
    if (decoded.firebase.sign_in_provider !== 'anonymous') {
      throw fail('failed-precondition', 'not-a-guest');
    }
    guestUid = decoded.uid;
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    throw fail('permission-denied', 'invalid-token');
  }
  if (guestUid === caller.uid) return { merged: false };

  // The token may be up to an hour old; make sure the account is still an unlinked guest.
  const guest = await auth()
    .getUser(guestUid)
    .catch(() => null);
  if (!guest) return { merged: false };
  if (guest.providerData.length > 0) throw fail('failed-precondition', 'not-a-guest');

  const guestLibraryRef = db().doc(`users/${guestUid}/library/state`);
  const libraryRef = db().doc(`users/${caller.uid}/library/state`);
  await db().runTransaction(async (tx) => {
    const [guestLibrary, library] = await Promise.all([
      tx.get(guestLibraryRef),
      tx.get(libraryRef),
    ]);
    if (!guestLibrary.exists) return;
    const merged = mergeLibraries(
      library.exists ? sanitizeLibrary(library.data()) : EMPTY_LIBRARY,
      sanitizeLibrary(guestLibrary.data()),
    );
    tx.set(libraryRef, { ...merged, updatedAt: FieldValue.serverTimestamp() });
  });
  await moveScores(guestUid, caller.uid);
  await moveProgress(guestUid, caller.uid);
  // The merged XP may raise the account's level: its rows show the new one (slice 5.40).
  await refreshPlayerRows(caller.uid);
  await moveRecentPlayers(guestUid, caller.uid);
  await removeVotes(guestUid, caller.uid);
  await deletePlayerData(guestUid);
  await auth().deleteUser(guestUid);
  logger.info('Merged guest into account', { guestUid, uid: caller.uid });
  return { merged: true };
}

/**
 * Deletes guest (anonymous) accounts that have not been active since `cutoffMs`, with their data.
 * Registered accounts are never touched.
 */
export async function deleteInactiveGuests(cutoffMs: number): Promise<number> {
  let deleted = 0;
  let pageToken: string | undefined;
  do {
    const page = await auth().listUsers(1000, pageToken);
    pageToken = page.pageToken;
    const stale = page.users.filter((user) => {
      if (user.providerData.length > 0) return false;
      const { lastRefreshTime, lastSignInTime, creationTime } = user.metadata;
      const lastActive = Date.parse(lastRefreshTime ?? lastSignInTime ?? creationTime);
      return Number.isFinite(lastActive) && lastActive < cutoffMs;
    });
    for (const user of stale) await deletePlayerData(user.uid);
    if (stale.length > 0) {
      const result = await auth().deleteUsers(stale.map((user) => user.uid));
      deleted += result.successCount;
      if (result.failureCount > 0) logger.warn('Some guests could not be deleted', result.errors);
    }
  } while (pageToken);
  return deleted;
}
