/**
 * Which team-page sections start open.
 *
 * Match History opens by default (UX audit T-03). When the team has played no
 * match this season (off-season, or a team yet to play), it would open empty,
 * so Career & Achievements opens instead. A load error keeps the usual order:
 * the list is empty because it failed, not because nothing was played. A link
 * that names a section (`#matches`, `#career`) always opens that section.
 */
export const teamSectionsOpen = ({
  matchesFailed,
  playedCount,
  linkedSection,
}: {
  matchesFailed: boolean;
  playedCount: number;
  linkedSection: string | null | undefined;
}): { matchesOpen: boolean; careerOpen: boolean } => {
  const noMatchesThisSeason = !matchesFailed && playedCount === 0;
  return {
    matchesOpen: !noMatchesThisSeason || linkedSection === 'matches',
    careerOpen: linkedSection === 'career' || (noMatchesThisSeason && !linkedSection),
  };
};
