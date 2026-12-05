# ADR 0032 — Mode boards: one leaderboard per game mode

- Status: Accepted (2026-12-05)
- Related: [ADR 0002](0002-iframe-game-sdk.md) (game protocol), [ADR 0006](0006-score-sessions.md)
  (score sessions), [ADR 0016](0016-achievements-and-xp.md) (XP and achievements),
  [ADR 0017](0017-server-best-and-fresh-start.md) (server-synced bests),
  [ADR 0018](0018-difficulty-easy-is-practice.md) (Easy is practice),
  [Leaderboards spec](../specs/leaderboards.md),
  [Phase 5 plan, slice 5.62](../plan/phase-5.md#562-mode-boards-one-leaderboard-per-game-mode--code)

## Context
Every game has had one leaderboard (a weekly and an all-time board). Some studio games have modes
whose scores cannot be compared: Last Convoy has a 12-mission Campaign and an endless Last Stand,
and in Putt Park an 18-hole round always outscores a perfect nine. The owner asked for a separate
leaderboard per mode. The leaderboards spec (§2) already named this extension (`boards[]` in the
manifest).

## Decision
1. **Manifest and catalog.** A game may declare `boards`: an ordered list of 2 to 4 entries
   `{ id, title: { en, tr? } }`, the id matching `[a-z0-9-]{1,24}` and unique within the game
   (`modeBoardsSchema` in `packages/shared/src/manifest.ts`). The first entry is the **default
   board**. Every board uses the game's one `scoring` block (order, format, label, limits). The
   field is optional, so the generated `arcade-catalog.ts` stays valid until the studio emits it;
   `SeedGame` carries it through its `manifest`. Games without `boards` behave exactly as before.
2. **Protocol 2.9 (minor, optional fields).**
   - `GHA_END` gains `board?: string`: the board this run's score goes to. The adapter
     (`endGame({ ..., board })`, `ADAPTER_VERSION` 2.9.0) sends it only when it is a well-formed
     id; the bridge keeps it only then. The platform resolves it against the game's catalog entry
     (`resolveModeBoard`): a missing, malformed or unknown id, or the first board's own id, is the
     default board. Old games and games without boards are unchanged.
   - It goes on `GHA_END`, not `GHA_SESSION_START`: the score session is opened before the game
     has to know its mode (the adapter's `gameplayStart()` carries no data), the game knows the
     mode best when the run ends, and the session's anti-cheat checks (owner, open, token, server
     clock, limits, rate limit, outlier) are untouched. A client could name another board at the
     start as easily as at the end, so neither place is more trustworthy.
   - `GHA_START` gains `config.bests?: Record<string, number | null>` for games with boards: the
     player's all-time best on every board by id (`null`: no score there). `best` stays the
     default board's best. Both are absent when unknown, as in protocol 2.4. It costs one extra
     entry read per extra board (at most three), side by side with the existing read and under
     the same 1.5 s timeout.
3. **Storage: board-key suffix, no migration.** The default board keeps today's documents
   (`leaderboards/{gameId}/boards/season|all`, their `entries/{uid}`, `seasons/{seasonKey}`). Every
   other board `m` gets the same layout beside them: `boards/season_m`, `boards/all_m` (with
   `entries/{uid}`) and `seasons/{seasonKey}_m` (`boardDocKey`, `seasonArchiveKey` in
   `packages/shared/src/leaderboard.ts`). `_` never appears in a board id or a season key, so the
   keys cannot collide. Each mode board therefore has its own weekly and all-time pair, personal
   bests, ranks (the composite indexes on `entries` cover every board, since they index the
   collection id) and season archives, and every function that walks boards (`applyScore`,
   `rankOf`, `closeSeasons`, guest merge, profile sync, account deletion, the progress reset) only
   loops over the game's modes. A sub-collection per mode was rejected: it would change the
   default board's paths or nest boards two ways.
4. **Server validation.** `finishSession({ ..., board? })` refuses a malformed id
   (`invalid-argument`, reason `board`) before claiming the session, and resolves a well-formed one
   against the game's catalog entry (`LeaderboardGame.boards`); an unknown id is logged and scored
   on the default board. The board is stored on the session (`board`), on a flagged run's
   `scoreFlags/{sessionId}` (approval writes that board's pair; a board the game no longer lists
   is rejected with `note: 'board-gone'` rather than landing on the default board), and returned as
   `board` in the `recorded` result. The outlier check compares with the #1 of the run's own
   all-time board.
5. **Rules.** Leaderboards stay public read and function-written only; the read rules now accept
   only board ids `season|all` with an optional `_<board id>`, and archive ids that are a season
   key with an optional `_<board id>`. Everything else under `leaderboards/` is denied.
6. **What counts elsewhere** (one rule: a run counts once, on its own board):
   - **Play stats, play time, XP per run, vote eligibility, the catalog ranking:** every run, on
     every board, exactly as before.
   - **XP bonuses and achievements** that read a board (the personal-best bonus, the weekly top-10
     bonus, top-10 and champion badges) read the board the run was scored on. Each mode board is a
     real board with real competition; this needs no new code path (the progress hook already
     sees the outcomes of the boards the run wrote).
   - **The "Personal best!" note and the rank note** in the game toolbar describe the run's own
     board; a mode board's rank names the board ("Last Stand: #3 this week").
   - **The server best before a run** (the toolbar's "Your best", GHA_START `best`) and the
     **browser's local best** (the fallback and the profile's personal bests) are the default
     board's. Mode-board runs never touch the local best, like practice runs.
   - **Practice runs** (ADR 0018) stay off every board.
   - There is no cross-game player ranking yet; when one comes (profile placements, season
     rewards), it should read the default board, the one every game has.
7. **UI.** When a game has boards, the game page's leaderboard panel and the full leaderboard
   page show a segmented control with one button per board, in manifest order and the page
   locale, above the weekly / all-time tabs; last week's top players follow the chosen board.
   `GHA_OPEN_LEADERBOARD` after a run on a mode board switches the panel to that board before
   scrolling to it (there is no separate overlay).

## Consequences
- The studio adds `boards` to a game's `game.json` / generated catalog entry and sends `board` in
  `endGame`; it copies the 2.9 adapter. Until the platform's catalog sync brings a game's
  `boards`, every run of that game goes to its default board (today's behaviour), so the order of
  the two merges does not lose scores, but a mode's runs reach its own board only after the sync.
  Ship the game's `board` with or after the catalog entry.
- Renaming or removing a board's id orphans its documents (they stay readable but unlisted);
  renaming a title is free. Changing which board is first would swap which mode lives in the
  default documents, so the first board must stay first.
- A game with boards costs one more read per extra board at GHA_START and, for the weekly job,
  guest merges and profile syncs, one more document per extra board and period.
