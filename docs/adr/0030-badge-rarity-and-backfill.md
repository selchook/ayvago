# ADR 0030 — Badge rarity, more badges and a daily backfill

- Status: Accepted (2026-12-03)
- Related: [ADR 0016](0016-achievements-and-xp.md) (achievements, XP and levels),
  [Accounts spec §9](../specs/accounts.md#9-levels-and-xp), [Phase 5 plan, slice 5.41](../plan/phase-5.md#541-badges-rarity-more-badges-a-better-badge-page--code)

## Context
Slice 5.2 shipped 12 achievements. The owner asked for three things (slice 5.41):
- each badge shows what share of players holds it and a rarity tier coloured by that share;
- about 15–20 more badges, all from data the progress summary already has;
- a better badge page on the profile and a prominent new-badge moment after a run.

No count of holders existed. Players who already meet a new badge's condition must get it, and
achievement XP sits outside the daily caps, so the extra badges must not inflate XP.

## Decision
1. **Rarity tiers** (`packages/shared/src/achievement-stats.ts`). The share is holders ÷ players
   with at least one accepted run. A badge is **Legendary** below 2%, **Epic** below 8%,
   **Rare** below 25% and **Common** from 25%. The percentage shown is rounded down, so it never
   crosses a limit ("1%" is Legendary, "7%" Epic); below 1% it reads "Under 1% of players", and a
   badge nobody holds reads "No player yet". The tiers have their own theme tokens
   (`--rarity-common`, `--rarity-rare`, `--rarity-epic`, `--rarity-legendary`: grey, blue, purple,
   gold), contrast-tested in every theme.
2. **A daily job, not live counters.** `computeAchievementStats` (scheduled, every day 04:30
   Europe/Istanbul, europe-west1) scans `collectionGroup('progress')` once, counts the holders of
   every achievement and writes one public document, `stats/achievements`
   (`{ players, counts: { id: n }, updatedAt }`). Rules: anyone reads it, no client writes.
   - A scan rather than one `count()` aggregation per achievement: it also does the backfill
     below, and it needs **no index** (an unfiltered collection-group query uses the built-in
     one; the reset script and the play report already run such scans). Cost: one read per
     player per day. Past roughly 50,000 players the counting should move to `count()`
     aggregations, which need a collection-group field override on `achievements` and `runs`.
   - Counters kept inside `finishSession` were rejected: a hot shared document on every unlock,
     and a share that drifts with deleted guests.
   - Until the first run the document is missing and the UI shows no rarity at all.
3. **17 new achievements**, all computed from the summary and the live catalog (29 in total):
   - `runs-1000`;
   - category mastery, one per category: `master-<category>` asks for `MASTERY_GAMES` (5)
     different live games of the category, or all of them when the category has fewer (card
     has 3, word 4). `AchievementContext` gains `gameCategories` (live game id → categories),
     built by `achievementContext()` on both sides (the functions from the score-session games,
     the profile page from the catalog). Retired games no longer count towards mastery;
   - `best-25`, `best-50`;
   - `level-10`, `level-25`, `level-50`;
   - `hours-5`, `hours-24` (total play time; progress shown in hours).
   Two new groups, `mastery` and `level`, join `runs`, `explore`, `compete` and `time`.
4. **Unlocks check again until nothing more unlocks** (`unlockAchievements`). Session XP now
   counts before the check, so the run that reaches level 10 unlocks `level-10`, and the +30 of
   an unlock that crosses a level threshold unlocks that level badge too.
5. **Backfill: every day, not once.** The daily job grants any achievement a summary meets but
   does not hold, in a transaction per player that reads the summary again (so a run finishing
   at the same time is never overwritten), with the usual +30 XP each and the profile's
   `xp`/`level` copy. A summary only changes without a run when a badge is added, the catalog
   changes (mastery, all-rounder) or a guest is merged, so after the first day this writes
   almost nothing. Without it, inactive players would hold none of the new badges and the
   shares would read too low; with it, a guest merge's badges arrive by the next day instead of
   the next run. Active players get the badges on their next run first, with the new-badge card.
6. **XP stays sane.** Achievement XP stays at +30 each, outside the daily caps. The whole
   catalog is worth 29 × 30 = 870 XP over a player's lifetime, about a day and a half of capped
   session XP; a unit test keeps it under two days' cap. Level badges cannot feed themselves:
   level 10 alone costs 4,500 XP.

## Consequences
- One scheduled function, one public document, one rule; no index and no client change in the
  games.
- A veteran's first run after the deploy (or the first daily job) can unlock several badges at
  once (+30 each); this is bounded by the catalog.
- The rarity is at most a day old, and new badges read as rare until the first job has run.
- Out of scope, still open: rarity on public profiles and leaderboard rows, badge showcases,
  game-defined achievements.
