import React from 'react';
import { Link } from 'react-router';

import PaperSection from '@/components/home/PaperSection';
import type { RecapEditionWithVersion } from '@/services/recapEditions/RecapEditionService';

/**
 * The league's own published recap, shown in place of the live one.
 *
 * Reads the frozen facts, so it says exactly what was published — it does not
 * drift as later results come in. `dated` names the season beside the week
 * (the off-season shows last season's final edition), so it is not read as
 * this week's.
 */
const PublishedRecapCard: React.FC<{ edition: RecapEditionWithVersion; dated?: boolean }> = ({
  edition,
  dated = false,
}) => {
  const { facts, version } = edition;
  const path = `/recap/${facts.seasonSlug}/week-${facts.weekNumber}`;
  const seasonName = facts.seasonName || edition.edition.season_name;

  return (
    <PaperSection title={`Week ${facts.weekNumber} Recap`} meta={dated ? seasonName : 'Published'}>
      <div className="flex flex-col gap-3 p-4 md:p-6">
        {version.headline && (
          <p className="paper-display text-balance text-[36px] [overflow-wrap:anywhere] text-paper-ink md:text-[52px] dark:text-paper-cream">
            {version.headline}
          </p>
        )}
        {version.caption && (
          <p className="max-w-2xl text-sm text-muted-foreground line-clamp-4 whitespace-pre-line">
            {version.caption}
          </p>
        )}
        <Link
          to={path}
          className="paper-mono inline-flex min-h-6 items-center gap-2 self-start text-xs hover:underline"
        >
          Read the full recap
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </PaperSection>
  );
};

export default PublishedRecapCard;
