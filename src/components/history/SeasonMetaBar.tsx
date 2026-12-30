import { Award, Calendar, Target, TrendingUp } from 'lucide-react';
import React from 'react';

import { formatDatelineDate } from '@/utils/dateline';
import { pickSeasonLeaders } from '@/utils/history/checkedSeasonRows';

import type { SeasonData } from './useSeasonAccordionViewModel';

interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
}

interface SeasonMetaBarProps {
  season: Season;
  seasonData: SeasonData[];
}

/**
 * One "Season Awards" entry: an icon, a label, and the team that won it.
 *
 * The same eleven lines of markup were written out three times, once per award.
 * Extracting them also takes the section under the JSX nesting limit
 * (DeepSource JS-0415).
 */
const AwardItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}> = ({ icon, label, value }) => (
  <div className="flex items-center gap-2">
    {icon}
    <div>
      <p className="text-muted-foreground">{label}</p>
      <p className="font-medium text-foreground">{value}</p>
    </div>
  </div>
);

const SeasonMetaBar: React.FC<SeasonMetaBarProps> = ({ season, seasonData }) => {
  if (seasonData.length === 0) {
    return null;
  }
  const { mostWins, highestScore, mostGameWins } = pickSeasonLeaders(seasonData);
  /** Nobody is named while a corrected record could hold the award. */
  const award = (team: SeasonData | null, print: (team: SeasonData) => number | string) =>
    team ? `${team.team_name} (${print(team)})` : 'Under review';

  return (
    // paper-panel: a thin ink rule on the paper page, no grey box.
    <div className="paper-panel rounded-xl p-4 border bg-muted border-border">
      <h5 className="paper-caps text-sm font-semibold mb-3 flex items-center gap-2 text-foreground">
        <Award className="size-4" />
        Season Awards
      </h5>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
        <AwardItem
          icon={<Target className="size-4 text-muted-foreground" />}
          label="Most Wins"
          value={award(mostWins, (team) => team.match_wins)}
        />
        <AwardItem
          icon={<TrendingUp className="size-4 text-muted-foreground" />}
          label="Highest Power Score"
          value={award(highestScore, (team) =>
            team.power_score ? (team.power_score * 100).toFixed(1) : 'N/A'
          )}
        />
        <AwardItem
          icon={<Calendar className="size-4 text-muted-foreground" />}
          label="Most Game Wins"
          value={award(mostGameWins, (team) => team.game_wins)}
        />
      </div>

      {season.end_date && (
        <div className="mt-3 pt-3 border-t border-border">
          <p className="text-xs text-muted-foreground">
            Season completed on {formatDatelineDate(season.end_date)}
          </p>
        </div>
      )}
    </div>
  );
};

export default SeasonMetaBar;
