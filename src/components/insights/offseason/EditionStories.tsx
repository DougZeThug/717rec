import React from 'react';
import { Link } from 'react-router';

import { INNER_RULE, LogoSquare, RULE, TeamPageLink } from '@/components/home/paperParts';
import PaperSection from '@/components/home/PaperSection';
import { cn } from '@/lib/utils';
import type { OffseasonStories, Rivalry } from '@/utils/history/offseasonStories';
import type { TeamRef } from '@/utils/history/recordBook';
import { RECORD_BOOK_HREF } from '@/utils/historyLinks';
import type { TitleLine } from '@/utils/seasonCard/titleLine';

const INK = 'text-paper-ink dark:text-paper-cream';
const SMALL = 'paper-mono text-xs text-muted-foreground';
/** Poster type for a team name: long names wrap, and break when they must. */
const NAME = cn('paper-display text-balance [overflow-wrap:anywhere]', INK);
/** The page's side padding, capped so large text does not take it from a row of values. */
const ROWS = 'px-[min(0.75rem,4vw)]';

const Story: React.FC<{
  label: string;
  meta?: string;
  action?: { to: string; label: string };
  headline: string;
  /** Half the page wide on a big screen: a smaller headline. */
  half?: boolean;
  children: React.ReactNode;
}> = ({ label, meta, action, headline, half, children }) => (
  <PaperSection title={label} meta={meta} action={action} bleed={false}>
    <h3
      className={cn(
        NAME,
        'px-3 pt-3 pb-5 text-[44px] md:pb-7 md:text-[72px]',
        half && 'lg:text-[56px]'
      )}
    >
      {headline}
    </h3>
    {children}
  </PaperSection>
);

type Champion = NonNullable<OffseasonStories['champions']>['champions'][number];
type TitleLines = Record<string, TitleLine>;

/**
 * How the title was won. A title in doubt is not in this list at all. While the
 * results are read the line keeps its place, so nothing moves.
 */
const HowItWasWon: React.FC<{ champion: Champion; lines: TitleLines | undefined }> = ({
  champion,
  lines,
}) => {
  const line = lines?.[champion.teamId];
  const text = line?.kind === 'story' ? line.text : champion.note;
  return (
    <p className="mt-1.5 min-h-[2lh] text-pretty text-sm leading-snug md:min-h-0 md:text-lg">
      {lines ? text : <span className="sr-only">Loading how the title was won</span>}
    </p>
  );
};

/** Every champion on one bill, each with the same room. */
const ChampionsStory: React.FC<{
  story: NonNullable<OffseasonStories['champions']>;
  seasonName: string;
  lines: TitleLines | undefined;
}> = ({ story, seasonName, lines }) => (
  <Story label="Champions" meta={seasonName} headline={story.headline}>
    <ul className={cn('border bg-paper-navy text-paper-cream', RULE)}>
      {story.champions.map((champion) => (
        <li
          key={champion.teamId}
          className={cn(
            // Large text on a phone: the record drops to a line of its own.
            'flex flex-wrap items-center gap-x-[min(0.75rem,4vw)] gap-y-2 border-t py-4 first:border-t-0 md:gap-x-6 md:px-6 md:py-6',
            ROWS,
            INNER_RULE
          )}
        >
          <LogoSquare
            team={champion}
            className="w-[min(4rem,20vw)] border-paper-cream md:w-28 dark:border-paper-cream"
          />
          <div className="min-w-0 flex-1 basis-32">
            {champion.division && <p className="paper-mono text-xs">{champion.division}</p>}
            <h4 className="paper-display mt-1 text-balance text-[26px] [overflow-wrap:anywhere] md:text-[48px]">
              <TeamPageLink team={champion} />
            </h4>
            <HowItWasWon champion={champion} lines={lines} />
          </div>
          {champion.record && (
            <p className="paper-display ml-auto text-[26px] whitespace-nowrap tabular-nums md:text-[56px]">
              {champion.record}
            </p>
          )}
        </li>
      ))}
      {story.underReview.map(({ teamId, label }) => (
        <li key={teamId} className={cn('border-t py-4 first:border-t-0 md:px-6', ROWS, INNER_RULE)}>
          <p className="text-sm md:text-lg">{label}</p>
        </li>
      ))}
    </ul>
  </Story>
);

const TitleRaceStory: React.FC<{ story: NonNullable<OffseasonStories['titleRace']> }> = ({
  story,
}) => (
  <Story label="The top title" headline={story.headline}>
    <p className="px-3 pb-5 md:text-lg">
      <strong>{story.summary}</strong> {story.breakers}
    </p>
    <ol className="grid grid-cols-5 gap-x-2 gap-y-4 px-3 md:grid-cols-10">
      {story.titles.map(({ seasonId, seasonName, team, broke }) => (
        <li key={seasonId}>
          <div
            className={cn('border-b-[6px]', broke ? 'border-paper-orange' : 'border-transparent')}
          >
            {team ? (
              <LogoSquare team={team} />
            ) : (
              // Nobody is credited: an empty frame holds the season's place.
              <div
                aria-hidden="true"
                className={cn('aspect-square border-2 border-dashed', RULE)}
              />
            )}
          </div>
          <p className="paper-mono pt-1 text-[10px] leading-tight">
            {seasonName}
            {team ? (
              <span className="sr-only">: {team.teamName}</span>
            ) : (
              <span className="block">
                <span className="sr-only">: </span>Under review
              </span>
            )}
          </p>
        </li>
      ))}
    </ol>
  </Story>
);

const RivalrySide: React.FC<{ team: TeamRef; big: boolean }> = ({ team, big }) => (
  <span className="flex min-w-0 flex-col items-center gap-2 text-center">
    <LogoSquare
      team={team}
      className={big ? 'w-[min(5rem,25vw)] md:w-36' : 'w-[min(3.5rem,17.5vw)] md:w-20'}
    />
    <span
      className={cn(
        NAME,
        big ? 'text-[min(5vw,20px)] md:text-[32px]' : 'text-[min(4.4vw,16px)] md:text-[20px]'
      )}
    >
      {team.teamName}
    </span>
  </span>
);

/** The ticket's lower line, under the tear. A tie decides nothing, so it stands apart. */
const TicketStub: React.FC<{ decisions: number; ties: number }> = ({ decisions, ties }) => (
  <span className={cn('paper-mono flex flex-wrap justify-between px-3 pb-3 text-xs', INK)}>
    <span>
      {decisions} decisions
      {ties > 0 && ` · ${ties} ${ties === 1 ? 'tie' : 'ties'}`}
    </span>{' '}
    <span>
      Compare <span aria-hidden="true">→</span>
    </span>
  </span>
);

/**
 * One rivalry as a ticket. The whole ticket opens the two teams on Compare. Its
 * printed words are its spoken name, so there is no aria-label to keep in step.
 */
const Ticket: React.FC<{ rivalry: Rivalry; big: boolean }> = ({ rivalry, big }) => {
  const { first, second, firstWins, secondWins, ties } = rivalry;
  return (
    <li className={cn('paper-match relative p-[1.5px]', big && 'md:col-span-2')}>
      <Link
        to={`/compare?team1=${first.teamId}&team2=${second.teamId}`}
        className={cn(
          'block h-full bg-card pt-4 no-underline',
          ROWS,
          'focus-visible:outline-2 focus-visible:outline-offset-[-5px] focus-visible:outline-paper-orange'
        )}
      >
        <span className="grid grid-cols-[1fr_auto_1fr] gap-[min(0.5rem,2.5vw)] md:gap-6">
          <RivalrySide team={first} big={big} />{' '}
          <span
            className={cn(
              'paper-display self-center tabular-nums',
              INK,
              big ? 'text-[72px] md:text-[168px]' : 'text-[56px] md:text-[80px]'
            )}
          >
            {firstWins}–{secondWins}
          </span>{' '}
          <RivalrySide team={second} big={big} />
        </span>{' '}
        <span className="paper-tear" />
        <TicketStub decisions={firstWins + secondWins} ties={ties} />
      </Link>
    </li>
  );
};

const RivalriesStory: React.FC<{ story: NonNullable<OffseasonStories['rivalries']> }> = ({
  story,
}) => (
  <Story label="Rivalries" headline={story.headline}>
    <ul className={cn('grid gap-4 md:grid-cols-2', ROWS)}>
      {story.pairs.map((rivalry, index) => (
        <Ticket
          key={rivalry.first.teamId + rivalry.second.teamId}
          rivalry={rivalry}
          big={index === 0}
        />
      ))}
    </ul>
    <p className="px-3 pt-3 text-xs text-muted-foreground">
      All-time, playoffs included. At least 10 matches with a winner.
    </p>
  </Story>
);

const NumbersStory: React.FC<{
  numbers: OffseasonStories['numbers'];
  inReview: OffseasonStories['numbersInReview'];
}> = ({ numbers, inReview }) => (
  <Story
    label="Records"
    action={{ to: RECORD_BOOK_HREF, label: 'Open the Record Book' }}
    headline="Numbers to beat"
  >
    <ul className="grid px-3 md:grid-cols-3">
      {numbers.map(({ value, label, scope, holders }) => (
        <li
          key={label}
          className={cn(
            'grid grid-cols-[2fr_3fr] items-center gap-3 border-t py-4 md:block md:border-t-0 md:py-0',
            'md:not-first:border-l md:not-first:pl-6',
            RULE
          )}
        >
          <p
            className={cn('paper-display text-[72px] tabular-nums md:text-[min(12vw,152px)]', INK)}
          >
            {value}
          </p>
          <div className="min-w-0">
            <h4 className={cn('paper-mono text-sm md:mt-3', INK)}>{label}</h4>
            <p className="text-xs text-muted-foreground">{scope}</p>
            {holders.map(({ team, seasonNames }) => (
              <div key={team.teamId} className="mt-2.5 flex items-center gap-2.5">
                <LogoSquare team={team} className="w-[min(2.5rem,12.5vw)] md:w-14" />
                <p className="min-w-0 text-sm leading-tight [overflow-wrap:anywhere]">
                  <strong className="block">
                    <TeamPageLink team={team} />
                  </strong>
                  {seasonNames}
                </p>
              </div>
            ))}
          </div>
        </li>
      ))}
    </ul>
    {inReview.length > 0 && (
      <p className="px-3 pt-3 text-sm md:text-lg">
        Under review: {inReview.join(', ')}. A result changed after its season closed.
      </p>
    )}
  </Story>
);

const GainsStory: React.FC<{ gains: OffseasonStories['gains']; seasonName: string }> = ({
  gains,
  seasonName,
}) => (
  <Story label="On the way up" headline="Biggest Power Score gains" half>
    <ul className={ROWS}>
      {gains.map(({ team, before, after, gain, record }) => (
        <li
          key={team.teamId}
          className={cn(
            // Large text on a phone: the gain drops to a line of its own.
            'flex flex-wrap items-center gap-x-[min(0.75rem,4vw)] border-t py-3',
            RULE
          )}
        >
          <LogoSquare team={team} className="w-[min(4rem,20vw)]" />
          <div className="min-w-0 flex-1 basis-20">
            <h4 className={cn(NAME, 'text-[20px] md:text-[24px]')}>
              <TeamPageLink team={team} />
            </h4>
            <p className={cn(SMALL, 'mt-1.5 tabular-nums')}>
              {before} <span aria-hidden="true">→</span>
              <span className="sr-only">to</span> {after}
            </p>
            <p className={cn(SMALL, 'tabular-nums')}>
              {record} in {seasonName}
            </p>
          </div>
          <p className={cn('paper-display ml-auto text-[40px] tabular-nums md:text-[56px]', INK)}>
            +{gain.toFixed(1)}
          </p>
        </li>
      ))}
    </ul>
    <p className={cn('mx-3 border-t pt-3 text-xs text-muted-foreground', RULE)}>
      Under current weights. Teams that stayed in their division and played 8 or more matches in
      both seasons.
    </p>
  </Story>
);

const ThirdGamesStory: React.FC<{ story: NonNullable<OffseasonStories['thirdGames']> }> = ({
  story,
}) => {
  const top = Math.max(...story.seasons.map(({ third, matches }) => third / matches)) || 1;
  return (
    <Story label="Close matches" headline={story.headline} half>
      <p className="px-3 pb-5 md:text-lg">{story.text}</p>
      <ol className={cn('grid gap-2', ROWS)}>
        {story.seasons.map(({ seasonId, seasonName, third, matches }, index) => (
          <li
            key={seasonId}
            className="grid grid-cols-[min(6rem,30vw)_1fr_min(3.5rem,17.5vw)_min(4.5rem,22.5vw)] items-center gap-[min(0.5rem,2.5vw)] tabular-nums"
          >
            <span className="paper-mono text-[11px] leading-tight">{seasonName}</span>
            <span
              className={cn(
                'h-5',
                index === 0 ? 'bg-paper-orange' : 'bg-paper-ink dark:bg-paper-cream'
              )}
              style={{ width: `${(third / matches / top) * 100}%` }}
            />
            <span className={cn('paper-display text-[20px]', INK)}>
              {((third / matches) * 100).toFixed(1)}%
            </span>
            <span className="text-right text-xs text-muted-foreground">
              {third} of {matches}
            </span>
          </li>
        ))}
      </ol>
      <p className="px-3 pt-3 text-xs text-muted-foreground">
        By share of matches, playoffs included.
      </p>
    </Story>
  );
};

/** The six stories in reading order. One with no data is not drawn. */
const EditionStories: React.FC<{
  stories: OffseasonStories;
  /** How each champion won its title, by team id. Undefined while it is read. */
  titleLines: TitleLines | undefined;
}> = ({ stories, titleLines }) => {
  const { seasonName, champions, titleRace, rivalries, gains, thirdGames } = stories;
  const { numbers, numbersInReview } = stories;
  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-12 pt-8 md:gap-20 md:px-5 md:pt-12">
      {/* First, because Home already leads with the champions' headline. */}
      {titleRace && <TitleRaceStory story={titleRace} />}
      {champions && <ChampionsStory story={champions} seasonName={seasonName} lines={titleLines} />}
      {rivalries && <RivalriesStory story={rivalries} />}
      {numbers.length + numbersInReview.length > 0 && (
        <NumbersStory numbers={numbers} inReview={numbersInReview} />
      )}
      <div className="grid gap-12 lg:grid-cols-2 lg:gap-10">
        {gains.length > 0 && <GainsStory gains={gains} seasonName={seasonName} />}
        {thirdGames && <ThirdGamesStory story={thirdGames} />}
      </div>
      <p className={cn(SMALL, 'border-t px-3 py-4', RULE)}>{stories.coverage}</p>
    </div>
  );
};

export default EditionStories;
