import { Timestamp } from 'firebase-admin/firestore';
import {
  ACHIEVEMENT_STATS_PATH,
  countAchievementHolders,
} from '../../../packages/shared/src/achievement-stats';
import { newlyUnlocked } from '../../../packages/shared/src/achievements';
import {
  readProgress,
  unlockAchievements,
  type AchievementAward,
  type ProgressSummary,
} from '../../../packages/shared/src/progress';
import { db } from './admin';
import { achievementContext } from './games';
import { progressRef, write } from './progress';

// Badge rarity and the badge backfill (slice 5.41, docs/adr/0030-badge-rarity-and-backfill.md),
// run once a day by computeAchievementStats.
//
// One pass over every users/{uid}/progress/summary:
//   1. A summary that meets an achievement it does not hold (a badge added after the player's
//      last run, a catalog change, a guest merge) gets it now, in a transaction of its own that
//      reads the summary again, so a run finishing at the same time is never overwritten.
//   2. Every summary with at least one run is counted, holders per achievement.
//   3. stats/achievements gets { players, counts, updatedAt }; anyone may read it.
//
// Reads: one per summary (P), plus two per backfilled player. Writes: one document, plus two per
// backfilled player (the summary and the profile's xp/level copy). An unfiltered collection-group
// scan needs no index. At a few thousand players this is a few thousand reads a day; past ~50k
// players switch the counting to count() aggregations per achievement (they need a
// collection-group field override on `achievements` and `runs`) and keep the backfill to the
// players who played since the last run.

export type AchievementStatsResult = {
  players: number;
  /** Players who received badges they already qualified for. */
  backfilledPlayers: number;
  /** Badges those players received, all together. */
  backfilledBadges: number;
};

/** users/{uid}/progress/summary: the uid, or null for any other "progress" document. */
function summaryOwner(ref: FirebaseFirestore.DocumentReference): string | null {
  if (ref.id !== 'summary') return null;
  const user = ref.parent.parent;
  if (!user || user.parent.id !== 'users' || user.parent.parent !== null) return null;
  return user.id;
}

/**
 * Grants a player every achievement their summary already meets. Null when there was nothing to
 * grant by the time the transaction read the summary.
 */
export async function backfillAchievements(
  uid: string,
  now: number,
): Promise<AchievementAward | null> {
  const context = achievementContext();
  return db().runTransaction(async (tx) => {
    const [stored, profile] = await Promise.all([
      tx.get(progressRef(uid)),
      tx.get(db().doc(`users/${uid}`)),
    ]);
    if (!stored.exists) return null;
    const summary = readProgress(stored.data());
    // A player without a run has nothing to show for it yet (and is not counted either).
    if (summary.runs < 1) return null;
    const award = unlockAchievements(summary, context, now);
    if (award.unlocked.length === 0) return null;
    write(tx, uid, award.summary, profile.exists);
    return award;
  });
}

/** The daily pass: backfill, count, write stats/achievements. */
export async function computeAchievementStats(now = Date.now()): Promise<AchievementStatsResult> {
  const context = achievementContext();
  const snapshot = await db().collectionGroup('progress').get();
  const counted: Pick<ProgressSummary, 'runs' | 'achievements'>[] = [];
  let backfilledPlayers = 0;
  let backfilledBadges = 0;
  for (const doc of snapshot.docs) {
    const uid = summaryOwner(doc.ref);
    if (!uid) continue;
    let summary = readProgress(doc.data());
    if (summary.runs >= 1 && newlyUnlocked(summary, context).length > 0) {
      const award = await backfillAchievements(uid, now);
      if (award) {
        summary = award.summary;
        backfilledPlayers += 1;
        backfilledBadges += award.unlocked.length;
      }
    }
    counted.push({ runs: summary.runs, achievements: summary.achievements });
  }
  const { players, counts } = countAchievementHolders(counted);
  await db()
    .doc(ACHIEVEMENT_STATS_PATH)
    .set({ players, counts, updatedAt: Timestamp.fromMillis(now) });
  return { players, backfilledPlayers, backfilledBadges };
}
