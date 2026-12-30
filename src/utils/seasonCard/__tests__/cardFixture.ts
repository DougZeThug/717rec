/** Rows for the season card tests: one team, "us", in one finished season. */
import type { CardMatch, CardSeason, SeasonCardSource } from '@/types/seasonCard';

import { buildSeasonCard, type CardTeam, type SeasonCard } from '../buildSeasonCard';

export const FALL: CardSeason = {
  id: 'fall',
  name: 'Fall 2026',
  startDate: '2026-10-01',
  isOver: true,
  divisionName: 'Recreational',
  matchWins: 0,
  matchLosses: 0,
  playoffRank: null,
  isChampion: false,
  isRunnerUp: false,
};

export const TEAMS: CardTeam[] = [
  'Corn Kitties',
  'Hole Enchilada Dogs',
  'Sha-Bags',
  'Double Trouble',
  'Smooth Sliders',
].map((name, index) => ({
  id: index === 0 ? 'us' : `t${index}`,
  name,
  logoUrl: null,
  isListed: true,
}));

export const DOGS = 't1';

/** 'W 2-0 t1' on a night in October (8:30 PM league time), or in the playoffs. */
let nextId = 0;
export const match = (
  text: string,
  night: number | null,
  extra: Partial<CardMatch> = {}
): CardMatch => {
  const [result, score, opponentId] = text.split(' ');
  const [us, them] = score.split('-').map(Number);
  nextId += 1;
  return {
    id: `m${nextId}`,
    seasonId: 'fall',
    opponentId,
    result: result as CardMatch['result'],
    games: [us, them],
    date: night === null ? null : `2026-10-${String(night + 1).padStart(2, '0')}T00:30:00+00:00`,
    playoff:
      night === null
        ? { group: 'winners', round: 1, position: 1, isFinal: false, bracketId: null }
        : null,
    ...extra,
  };
};
export const late = (night: number) => ({
  date: `2026-10-${String(night + 1).padStart(2, '0')}T01:00:00+00:00`,
});

/** A source whose stored totals agree with its matches, unless `season` says otherwise. */
export const source = (
  matches: CardMatch[],
  rest: Partial<SeasonCardSource> = {},
  season: Partial<CardSeason> = {}
): SeasonCardSource => {
  const mine = matches.filter((entry) => entry.seasonId === 'fall');
  const chosen = {
    ...FALL,
    matchWins: mine.filter((entry) => entry.result === 'W').length,
    matchLosses: mine.filter((entry) => entry.result === 'L').length,
    ...season,
  };
  return {
    seasons: [chosen],
    season: chosen,
    matches,
    champions: {},
    droppedOut: [],
    editions: [],
    brackets: {},
    ...rest,
  };
};

export const build = (input: SeasonCardSource, teams = TEAMS): SeasonCard => {
  const result = buildSeasonCard(input, 'us', teams);
  if (result.kind !== 'card') throw new Error(result.kind);
  return result.card;
};
export const keys = (card: SeasonCard) => card.options.map((option) => option.key);
export const option = (card: SeasonCard, key: string) => {
  const found = card.options.find((entry) => entry.key === key);
  if (!found) throw new Error(`no ${key} in ${keys(card).join(', ')}`);
  return found;
};

/** The one the card opens with. */
export const lead = (card: SeasonCard) => option(card, card.lead);

/** A match of one double-elimination bracket: 'W 2-0 t1' in 'winners 2'. */
export const inBracket = (
  text: string,
  place: string,
  extra: Partial<CardMatch> = {}
): CardMatch => {
  const [group, round] = place.split(' ');
  return match(text, null, {
    playoff: {
      group,
      round: Number(round),
      position: 1,
      isFinal: group === 'finals',
      bracketId: 'main',
    },
    ...extra,
  });
};
export const BRACKET = {
  brackets: {
    main: {
      drawable: true,
      rounds: { winners: [1, 2, 3], losers: [1, 2, 3, 4], finals: [1, 2] },
      seeds: {},
    },
  },
};
export const CHAMPION = { isChampion: true, playoffRank: 1 };
/** The team's own matches, with the full bracket under them. */
export const PATH_LINK = '/playoffs?season=fall&bracket=main&team=us';
