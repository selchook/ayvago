'use client';

import type { ModeId } from '@ayvago/shared';
import { useState } from 'react';
import gameStyles from '@/components/game/game.module.css';
import { modeTitle, type BoardChoice } from '@/lib/leaderboard/boards';
import { LastSeason } from './last-season';
import { LeaderboardPanel, type LeaderboardPanelProps } from './leaderboard-panel';

/**
 * The full leaderboard page's boards: the panel and last week's top players, which follow the
 * mode board chosen in the panel (docs/adr/0032-mode-boards.md).
 */
export function GameLeaderboards(
  props: Omit<LeaderboardPanelProps, 'mode' | 'onMode' | 'boards'> & {
    boards: BoardChoice[];
    /** Accessible name of the panel's section. */
    label: string;
  },
) {
  const { label, boards, ...panel } = props;
  const [mode, setMode] = useState<ModeId>(null);
  return (
    <>
      <section className={gameStyles.card} aria-label={label}>
        <LeaderboardPanel {...panel} boards={boards} mode={mode} onMode={setMode} />
      </section>
      <LastSeason
        gameId={panel.gameId}
        scoreFormat={panel.scoreFormat}
        scoreLabel={panel.scoreLabel}
        mode={mode}
        modeTitle={modeTitle(boards, mode)}
      />
    </>
  );
}
