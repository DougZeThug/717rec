import { describe, expect, it } from 'vitest';

import type { CardMatch, CardSeason, SeasonCardSource } from '@/types/seasonCard';

import { buildSeasonCard, type SeasonCard } from '../buildSeasonCard';
import { matchNumber, patternInWords } from '../cardText';
import { cardPath, readMoment } from '../momentLink';
import { cardMessage, presentCard } from '../presentCard';
import { deniedSeasonOf } from '../trustBracket';
import {
  BRACKET,
  build,
  CHAMPION,
  DOGS,
  FALL,
  inBracket,
  keys,
  late,
  lead,
  match,
  option,
  PATH_LINK,
  source,
  TEAMS,
} from './cardFixture';

const kittiesRegular = () => [
  match('L 0-2 t2', 1),
  match('L 0-2 t3', 1, late(1)),
  match('L 1-2 t4', 8),
  match('L 0-2 t2', 8, late(8)),
  match('W 2-0 t1', 15),
  match('L 0-2 t3', 15, late(15)),
];
const rematch = () => match('L 0-2 t1', null);
const REC_CHAMPION = { champions: { [DOGS]: 'Recreational' } };

describe('the fifth-place team', () => {
  const card = build(
    source([...kittiesRegular(), rematch()].reverse(), REC_CHAMPION, { playoffRank: 5 })
  );

  it('leads with the first win and keeps the full record beside it', () => {
    expect(card).toMatchObject({
      total: '1–6',
      parts: { regular: '1–5', playoffs: '0–1' },
      finish: '5th in the playoffs',
    });
    expect(keys(card)).toEqual(['first-win-ours', 'first-win', 'record']);
    expect(lead(card).headline).toBe('Our first win? We swept the champs.');
    expect(option(card, 'first-win')).toMatchObject({
      headline: 'The first win was a sweep.',
      text: 'After four losses, Corn Kitties beat Hole Enchilada Dogs 2–0 on October 15. Hole Enchilada Dogs went on to win the Recreational title.',
      link: {
        label: 'Every match with Hole Enchilada Dogs',
        to: '/compare?team1=us&team2=t1&matches=all',
      },
    });
    expect(option(card, 'record').text).toBe(
      'Corn Kitties finished 1–6: 1–5 in the regular season and 0–1 in the playoffs.'
    );
  });

  it('draws the season in the order it was played, with the same in words', () => {
    const [first] = card.options;
    expect(card.matches.map(({ result }) => result).join('')).toBe('LLLLWLL');
    expect(patternInWords(card.matches, first.matchIds)).toBe(
      'Regular season by date: loss, loss, loss, loss, win (this one), loss. Playoffs: loss.'
    );
    expect(matchNumber(card, first)).toBe('Match 5 of 6 · regular season');
    expect(matchNumber(card, option(card, 'record'))).toBeNull();
  });

  it('gives words to paste and an address that outlives the team name', () => {
    const paste = (key: string) => cardMessage(presentCard(card, option(card, key))).split('\n');
    expect(paste('first-win')).toEqual([
      'Corn Kitties · Fall 2026',
      'The first win was a sweep. It came against Hole Enchilada Dogs, after four losses.',
    ]);
    expect(paste('record')).toEqual([
      'Corn Kitties · Fall 2026',
      '1–6 in Fall 2026. 1–5 in the regular season, 0–1 in the playoffs.',
    ]);
    expect(cardPath('us', card, card.options[0])).toBe(
      `/teams/us?card=fall&moment=first-win-ours&event=${card.options[0].matchIds[0]}`
    );
  });
});

describe('the words follow the results', () => {
  it('says nothing about champions before one is confirmed', () => {
    const card = build(source([...kittiesRegular(), rematch()]));
    expect(keys(card)).toEqual(['first-win', 'record']);
    expect(card.options[0].text).not.toContain('title');
  });

  it('drops the sweep when the score is corrected', () => {
    const matches = kittiesRegular();
    matches[4].games = [2, 1];
    const card = build(source(matches, REC_CHAMPION));
    expect(card.options.map(({ headline }) => headline)).toEqual([
      'Our first win? We beat the champs.',
      'First win, match five.',
      '1–5 in Fall 2026.',
    ]);
  });

  it('drops the moment when the win becomes a loss', () => {
    const matches = kittiesRegular();
    matches[4].result = 'L';
    expect(keys(build(source(matches, REC_CHAMPION)))[0]).toBe('record');
  });

  it.each<[string, (matches: CardMatch[]) => Partial<SeasonCardSource>]>([
    ['the opponent dropped out that season', () => ({ ...REC_CHAMPION, droppedOut: [DOGS] })],
    ['the opponent is missing', (matches) => ((matches[4].opponentId = null), REC_CHAMPION)],
    ['the opponent has no team row', (matches) => ((matches[4].opponentId = 'gone'), {})],
    ['the score was not stored', (matches) => ((matches[4].games = null), REC_CHAMPION)],
  ])('names no first win when %s, and still counts it', (_why, change) => {
    const matches = kittiesRegular();
    const card = build(source(matches, change(matches)));
    expect(keys(card)).not.toContain('first-win');
    expect(card.total).toBe('1–5');
    expect(JSON.stringify(card.options)).not.toContain('Dogs');
  });

  it('numbers no match, and calls none the first, when two share one stored time', () => {
    const matches = kittiesRegular();
    matches[5].date = matches[4].date;
    const card = build(source(matches, REC_CHAMPION));
    expect(keys(card)).toEqual(['champions', 'champions-ours', 'record']);
    expect(lead(card).headline).toBe('Corn Kitties swept the Recreational champions.');
    expect(matchNumber(card, card.options[0])).toBeNull();
  });

  it('prints only the stored total when the rows do not add up to it', () => {
    const card = build(source(kittiesRegular(), REC_CHAMPION, { matchLosses: 9 }));
    expect(card).toMatchObject({ total: '1–9', parts: null, matches: [] });
    expect(keys(card)).toEqual(['record']);
    expect(card.options[0].text).toBe('Corn Kitties finished 1–9, playoffs included.');
  });

  it('makes no card while the season or its playoffs are open, or with nothing played', () => {
    const open = source(kittiesRegular(), {}, { isOver: false });
    expect(buildSeasonCard(open, 'us', TEAMS)).toEqual({ kind: 'open', seasonName: 'Fall 2026' });
    expect(buildSeasonCard(source([]), 'us', TEAMS)).toEqual({ kind: 'none' });
    expect(buildSeasonCard({ ...open, season: null }, 'us', TEAMS)).toEqual({ kind: 'none' });
  });
});

describe('other seasons need other words', () => {
  it('counts Game 3 matches only when the team won every one', () => {
    const matches = [
      match('W 2-1 t1', 1),
      match('W 2-1 t2', 8),
      match('L 0-2 t3', 15),
      match('W 2-1 t4', 22),
    ];
    const card = build(source(matches));
    expect(lead(card)).toMatchObject({
      key: 'game-3',
      headline: '3–0 when it went to Game 3.',
      treatment: 'ledger',
      matchIds: [matches[0].id, matches[1].id, matches[3].id],
    });
    expect(keys(build(source([...matches, match('L 1-2 t1', 29)])))).not.toContain('game-3');
  });

  it('tells one night when every match of it was won', () => {
    const matches = [
      match('L 0-2 t1', 1),
      match('W 2-1 t2', 8),
      match('W 2-1 t3', 8, late(8)),
      match('W 2-0 t4', 15),
      match('L 0-2 t1', 15, late(15)),
    ];
    expect(build(source(matches)).options[0]).toMatchObject({
      key: 'night-2026-10-08',
      headline: 'Two matches, both won 2–1.',
      text: 'Corn Kitties beat Sha-Bags and Double Trouble on October 8.',
      share: 'October 8, against Sha-Bags and Double Trouble.',
    });
  });

  describe('a title', () => {
    const final = (text: string, round: number, position = 1) =>
      match(text, null, {
        playoff: { group: 'finals', round, position, isFinal: true, bracketId: null },
      });
    const champion = { isChampion: true, playoffRank: 1 };
    const title = (id: string, startDate: string, divisionName: string): CardSeason => ({
      ...FALL,
      id,
      startDate,
      divisionName,
      isChampion: true,
    });

    it('counts the titles of that division up to that season, never later ones', () => {
      const base = source([final('W 2-0 t1', 1), final('W 2-0 t1', 2)], {}, champion);
      const seasons = [
        title('winter', '2027-01-07', 'Recreational'),
        ...base.seasons,
        title('summer', '2026-06-18', 'Competitive'),
        title('spring', '2026-04-23', 'Recreational'),
      ];
      expect(build({ ...base, seasons }).options[0]).toMatchObject({
        headline: '2nd Recreational title.',
        text: 'Corn Kitties beat Hole Enchilada Dogs in the Fall 2026 finals.',
        share: 'Won the final against Hole Enchilada Dogs.',
        treatment: 'title',
      });
    });

    it('keeps the title when the bracket stores both finals in one round', () => {
      // Intermediate, Spring 2025. The rows come in no fixed order.
      const stored = [final('W 2-1 t1', 1, 2), final('L 1-2 t1', 1, 1)];
      for (const matches of [stored, [...stored].reverse()]) {
        const card = build(source(matches, {}, champion));
        expect(card.finish).toBe('Champion');
        expect(card.options[0].treatment).toBe('title');
        expect(card.matches.map(({ result }) => result)).toEqual(['L', 'W']);
      }
    });

    it('names no final it cannot prove', () => {
      const lostOne = source([final('L 0-2 t1', 1), final('W 2-0 t1', 2)], {}, champion);
      expect(build(lostOne).options[0].text).toBe(
        'Corn Kitties won the Recreational title in Fall 2026.'
      );
      const unscored = source([final('L 0-2 t1', 1), final('W 2-1 t1', 2)], {}, champion);
      unscored.matches[0].games = null;
      expect(build(unscored).options[0].text).not.toContain('beat');
    });
  });

  it('offers facts, never praise, to a team without a win', () => {
    const before = match('L 0-2 t2', 1, { seasonId: 'spring' });
    const input = source([
      before,
      match('L 0-2 t2', 1),
      match('L 1-2 t3', 1, late(1)),
      match('L 0-2 t2', 8),
    ]);
    const spring = { ...FALL, id: 'spring', startDate: '2026-04-23', matchLosses: 1 };
    const card = build({ ...input, seasons: [...input.seasons, spring] });
    expect(card.options.map(({ headline }) => headline)).toEqual([
      '0–3 in Fall 2026.',
      'First time against Double Trouble.',
      'Two matches with Sha-Bags.',
      'First night: October 1.',
    ]);
  });
});

describe('what the stored rows cannot prove is not said', () => {
  const winless = () => [match('L 0-2 t2', 1), match('L 1-2 t3', 8), match('L 0-2 t2', 15)];
  const withSeason = (input: SeasonCardSource, extra: Partial<CardSeason>) => ({
    ...input,
    seasons: [...input.seasons, { ...FALL, id: 'spring', startDate: '2026-04-23', ...extra }],
  });

  it('says "first time" only when every earlier season is fully on record', () => {
    expect(keys(build(source(winless())))).toContain('first-meeting');
    // Totals with no match rows: they may have met then.
    expect(keys(build(withSeason(source(winless()), { matchLosses: 4 })))).not.toContain(
      'first-meeting'
    );
  });

  it('gives no first time to a team it met in a season with no record', () => {
    const lost = match('L 0-2 t2', 1, { seasonId: 'spring' });
    const card = build(source([lost, ...winless()]));
    expect(option(card, 'first-meeting').headline).toBe('First time against Double Trouble.');
  });

  it('skips a team it met before with no stored score, and does not miscount it', () => {
    const matches = winless();
    matches[0].games = null;
    const card = build(source(matches));
    expect(option(card, 'first-meeting').headline).toBe('First time against Double Trouble.');
    expect(keys(card)).not.toContain('repeat');
  });

  it('gives no place in the season when one match has no date', () => {
    const matches = kittiesRegular();
    matches[5].date = null;
    const card = build(source(matches, REC_CHAMPION));
    expect(keys(card)).not.toContain('first-win');
    expect(matchNumber(card, card.options[0])).toBeNull();
  });

  it('calls nobody "the" champions when two brackets share a tier', () => {
    const champions = { [DOGS]: 'Intermediate 1', other: 'Intermediate 2' };
    const matches = [match('L 0-2 t2', 1), match('W 2-0 t1', 8)];
    expect(build(source(matches, { champions })).options[0]).toMatchObject({
      headline: 'Corn Kitties swept a division champion.',
      text: 'Corn Kitties beat Hole Enchilada Dogs 2–0 on October 8. Hole Enchilada Dogs went on to win a division title.',
    });
  });

  it('claims no title when the stored place is not first', () => {
    const input = source(kittiesRegular(), {}, { isChampion: true, playoffRank: 3 });
    expect(keys(build(input))).not.toContain('title');
  });

  it('counts no titles when an earlier one has no known division', () => {
    const input = source(kittiesRegular(), {}, { isChampion: true, playoffRank: 1 });
    const card = build(withSeason(input, { isChampion: true, divisionName: null }));
    expect(lead(card).headline).toBe('Recreational champions.');
  });

  it('tells a tie apart from the record', () => {
    const card = build(source([match('L 0-2 t2', 1), match('T 1-1 t3', 8)]));
    expect(option(card, 'record').text).toBe(
      'Corn Kitties finished 0–1 in the regular season. Ties, not in the record: 1.'
    );
  });
});

describe('published recaps', () => {
  const edition = {
    seasonSlug: 'fall-2026',
    weekNumber: 3,
    weekStartIso: '2026-10-15T04:00:00.000Z',
    weekEndIso: '2026-10-22T04:00:00.000Z',
    line: 'A first win, and it was a sweep.',
    names: { us: 'Corn Kitties', [DOGS]: 'Hole Enchilada Dogs' },
  };

  it('offers the approved line, with a link to its recap and that week’s matches', () => {
    const matches = kittiesRegular();
    const card = build(source(matches, { editions: [edition] }));
    expect(option(card, 'week-3')).toMatchObject({
      text: edition.line,
      matchIds: [matches[4].id, matches[5].id],
      link: { label: 'Week 3 recap', to: '/recap/fall-2026/week-3' },
    });
    expect(keys(build(source(matches)))).not.toContain('week-3');
  });

  it('keeps the names as printed when a team is renamed later', () => {
    const renamed = TEAMS.map((team) => ({ ...team, name: `New ${team.name}` }));
    const card = build(source(kittiesRegular(), { editions: [edition] }), renamed);
    expect(card).toMatchObject({ teamName: 'Corn Kitties', nameToday: 'New Corn Kitties' });
    expect(card.options[0].text).toContain('beat Hole Enchilada Dogs');
  });
});

it('links to no series when either team is not listed on Compare', () => {
  const teams = TEAMS.map((team) => ({ ...team, isListed: team.id !== DOGS }));
  const card = build(source(kittiesRegular(), REC_CHAMPION), teams);
  expect(card.options[0].link).toBeNull();
  for (const { id, opponentId, matchHref } of card.matches) {
    expect(matchHref).toBe(
      opponentId === DOGS ? null : `/compare?team1=us&team2=${opponentId}&matches=all&match=${id}`
    );
  }
});

describe('a regular-season match with no stored date', () => {
  const noDate = { date: null };

  it('still tells the win over the champions, without a day', () => {
    const matches = [match('W 2-0 t1', 1, noDate), match('L 0-2 t2', 8), match('L 1-2 t3', 15)];
    expect(option(build(source(matches, REC_CHAMPION)), 'champions').text).toBe(
      'Corn Kitties beat Hole Enchilada Dogs 2–0 in the regular season. Hole Enchilada Dogs went on to win the Recreational title.'
    );
  });

  it('names no first night until the order is known, on the card and in what is shared', () => {
    const undated = [match('L 0-2 t2', 1, noDate), match('L 1-2 t3', 11)];
    const card = build(source(undated));
    expect(keys(card)).not.toContain('opening-night');
    const everything = card.options.map((entry) => {
      const shown = presentCard(card, entry);
      return [shown.headline, shown.text, shown.share, cardMessage(shown)].join(' ');
    });
    expect(everything.join(' ')).not.toMatch(/first night|started/iu);
    // An old link to it says so, and shows the record.
    expect(readMoment(card, { key: 'opening-night', event: '2026-10-11' })).toMatchObject({
      option: { key: 'record' },
      change: expect.stringContaining('“The first night”'),
    });
    expect(patternInWords(card.matches, [])).toContain('Regular season, some dates unknown:');

    // The date is stored later: an earlier night, and that one is the first.
    const corrected = [match('L 0-2 t2', 4), match('L 1-2 t3', 11)];
    expect(option(build(source(corrected)), 'opening-night').headline).toBe(
      'First night: October 4.'
    );
  });

  it('knows the first night of two matches at one time', () => {
    const tied = [match('L 0-2 t2', 1), match('L 1-2 t3', 1)];
    expect(option(build(source(tied)), 'opening-night').share).toBe(
      'Against Sha-Bags and Double Trouble.'
    );
  });

  it('calls no night perfect while another match can belong to it', () => {
    const night = [match('W 2-1 t2', 8), match('W 2-1 t3', 8, late(8))];
    expect(keys(build(source(night)))).toContain('night-2026-10-08');
    const card = build(source([...night, match('L 0-2 t4', 1, noDate)]));
    expect(keys(card)).not.toContain('night-2026-10-08');
  });

  it('still tells a repeat opponent, with a day only where one is stored', () => {
    const matches = [match('L 0-2 t1', 1, noDate), match('L 1-2 t1', 8)];
    expect(option(build(source(matches)), 'repeat').text).toBe(
      'Corn Kitties met Hole Enchilada Dogs in the regular season and on October 8.'
    );
  });
});

describe('a title won through a bracket reset', () => {
  /** Lost to t1 on the winners' side, then beat t1 in both finals. */
  const comeback = () => [
    match('W 2-1 t3', 1),
    inBracket('W 2-1 t2', 'winners 1'),
    inBracket('L 0-2 t1', 'winners 2'),
    inBracket('W 2-0 t3', 'losers 4'),
    inBracket('W 2-0 t1', 'finals 1'),
    inBracket('W 2-0 t1', 'finals 2'),
  ];
  const earlierTitles = (count: number, divisionName = 'Recreational') =>
    Array.from({ length: count }, (_, index) => ({
      ...FALL,
      id: `s${index}`,
      startDate: `20${10 + index}-04-01`,
      divisionName,
      isChampion: true,
    }));
  const buildTitle = (
    matches: CardMatch[],
    rest: Partial<SeasonCardSource> = {},
    earlier: CardSeason[] = earlierTitles(7)
  ) => {
    const input = source(matches, { ...BRACKET, ...rest }, CHAMPION);
    return build({ ...input, seasons: [...input.seasons, ...earlier] });
  };

  it('tells the two finals apart by what each one did', () => {
    const matches = comeback();
    const card = buildTitle(matches);
    const title = option(card, 'title');
    expect(lead(card)).toBe(title);
    expect(title).toMatchObject({
      headline: 'Eight titles. This one took two finals.',
      text: 'Hole Enchilada Dogs sent Corn Kitties to the losers’ bracket. Corn Kitties beat them to force a second final, then beat them again for the Recreational title.',
      prizes: { [matches[4].id]: 'to force a reset', [matches[5].id]: 'for the title' },
      link: { label: 'See the bracket', to: PATH_LINK },
    });
    expect(title.link?.to).toContain('main');
    expect(presentCard(card, title).rows.map(({ spoken }) => spoken)).toEqual([
      'Grand Final: Corn Kitties beat Hole Enchilada Dogs 2–0 to force a reset.',
      'Bracket reset: Corn Kitties beat Hole Enchilada Dogs 2–0 for the title.',
    ]);
  });

  it('counts sweeps in the pasted text only when both finals were sweeps', () => {
    const paste = (matches: CardMatch[]) => {
      const card = buildTitle(matches);
      return cardMessage(presentCard(card, option(card, 'title'))).split('\n')[1];
    };
    expect(paste(comeback())).toBe(
      'Eight titles. This one took two finals. Two sweeps of Hole Enchilada Dogs.'
    );
    const close = comeback();
    close[5].games = [2, 1];
    expect(paste(close)).toMatch(/ Two wins over Hole Enchilada Dogs\.$/);
  });

  it('names the division when the team also won titles in another one', () => {
    const mixed = [...earlierTitles(2), { ...earlierTitles(3, 'Competitive')[2], id: 'comp' }];
    expect(option(buildTitle(comeback(), {}, mixed), 'title').headline).toBe(
      'Three Recreational titles. This one took two finals.'
    );
    expect(option(buildTitle(comeback(), {}, []), 'title').headline).toBe(
      'A first title, in two finals.'
    );
  });

  it('gives no count when an earlier title has no known division', () => {
    const [first] = earlierTitles(1);
    const card = buildTitle(comeback(), {}, [{ ...first, divisionName: null }]);
    expect(option(card, 'title').headline).toBe('This title took two finals.');
  });

  it.each<[string, (matches: CardMatch[]) => Partial<SeasonCardSource> | void]>([
    ['the bracket was not read', () => ({ brackets: {} })],
    [
      'the bracket holds one round of finals',
      () => ({
        brackets: { main: { drawable: true, rounds: { winners: [1, 2], finals: [1] }, seeds: {} } },
      }),
    ],
    ['the loss on the winners’ side is not stored', (matches) => void matches.splice(2, 1)],
    [
      'both finals carry one round',
      (matches) => void (matches[5] = inBracket('W 2-0 t1', 'finals 1')),
    ],
    ['the first final has no score', (matches) => void (matches[4].games = null)],
    ['the team lost the first final', (matches) => void (matches[4].result = 'L')],
    ['the finals were against two teams', (matches) => void (matches[5].opponentId = 't2')],
    ['the opponent dropped out', () => ({ droppedOut: [DOGS] })],
  ])('says nothing about a reset when %s', (_why, change) => {
    const matches = comeback();
    const card = buildTitle(matches, change(matches) ?? {});
    const title = option(card, 'title');
    expect(title.headline).toBe('8th Recreational title.');
    expect(title.prizes).toBeUndefined();
    expect(JSON.stringify(card.options)).not.toMatch(/reset|two finals/);
  });

  it('tells two finals against two teams as no single final', () => {
    const matches = comeback();
    matches[5].opponentId = 't2';
    const card = buildTitle(matches);
    expect(option(card, 'title').text).toBe(
      'Corn Kitties won the Recreational title in Fall 2026.'
    );
  });

  // The season closed, then the last final was corrected: only the flag is old.
  it('claims no title over a lost last final, whatever the season record says', () => {
    const matches = comeback();
    Object.assign(matches[5], { result: 'L', games: [1, 2] });
    const card = buildTitle(matches, { champions: { us: 'Recreational' } });
    // "One game from the title" is all it may say about one.
    expect(card.options.map(({ headline }) => headline)).toEqual([
      'One game from the title.',
      '4–2 in Fall 2026.',
    ]);
    expect(JSON.stringify(card.options)).not.toMatch(/champ|won the title/i);
    expect(card.finish).toBe('Runner-up');
  });

  // The stored totals are frozen too, so they are counted again from the results.
  describe('a final corrected after the season record was frozen', () => {
    const frozen = { ...CHAMPION, matchWins: 5, matchLosses: 1 };
    const NOTICE =
      'The season record and the playoff results do not agree yet, so this card names no finish.';
    const NO_RECORD =
      'The season record and the results do not agree yet, so this card gives no record.';
    const lostFinal = () => {
      const matches = comeback();
      Object.assign(matches[5], { result: 'L', games: [1, 2] });
      return matches;
    };
    const recap = {
      seasonSlug: 'fall-2026',
      weekNumber: 8,
      weekStartIso: '2026-11-19T04:00:00.000Z',
      weekEndIso: '2026-11-26T04:00:00.000Z',
      line: 'Champions again.',
      names: {},
    };
    const everything = (card: SeasonCard) =>
      card.options
        .map(
          (entry) =>
            JSON.stringify(presentCard(card, entry)) + cardMessage(presentCard(card, entry))
        )
        .join('\n');

    it('withholds the title everywhere, says why, names no opponent, and counts again', () => {
      const rows = source(
        lostFinal(),
        { ...BRACKET, champions: { us: 'Recreational' }, editions: [recap] },
        frozen
      );
      const card = build(rows);
      expect(card).toMatchObject({
        total: '4–2',
        parts: { regular: '1–0', playoffs: '3–2' },
        finish: null,
        notice: NOTICE,
      });
      expect(deniedSeasonOf(rows)).toBe(rows.season?.id);
      expect(keys(card)).toEqual(['record']);
      expect(everything(card)).not.toMatch(/\btitle|champ|runner|2nd|5–1/i);
      const copied = cardMessage(presentCard(card, lead(card)));
      expect(copied).toContain(NOTICE);
      expect(copied).not.toMatch(/Dogs/);
      // The old link still opens, and says what it can.
      expect(readMoment(card, { key: 'title', event: null })).toMatchObject({
        option: { key: 'record' },
        change: expect.stringContaining('This link showed “The title”.'),
      });
    });

    it('names no finish either when the correction makes the runner-up the winner', () => {
      const second = { isRunnerUp: true, playoffRank: 2, matchWins: 4, matchLosses: 2 };
      const rows = source(comeback(), BRACKET, second);
      const card = build(rows);
      expect(card).toMatchObject({ total: '5–1', finish: null, notice: NOTICE });
      expect(deniedSeasonOf(rows)).toBe(rows.season?.id);
      expect(keys(card)).toEqual(['record']);
    });

    it('is a full card again when the season record catches up, in both directions', () => {
      const lostRows = source(lostFinal(), BRACKET, { isRunnerUp: true, playoffRank: 2 });
      const lost = build(lostRows);
      expect(lost).toMatchObject({ total: '4–2', finish: 'Runner-up', notice: null });
      const wonRows = source(comeback(), BRACKET, frozen);
      const won = build(wonRows);
      expect(won).toMatchObject({ total: '5–1', finish: 'Champion', notice: null });
      expect([deniedSeasonOf(lostRows), deniedSeasonOf(wonRows)]).toEqual([null, null]);
      expect(won.options[0].key).toBe('title');
    });

    it('knows two playoff losses deny a title when a row is missing too', () => {
      const card = build(source(lostFinal().slice(1), BRACKET, frozen));
      expect(card).toMatchObject({
        total: null,
        finish: null,
        notice: NO_RECORD.replace('no record', 'no record and no finish'),
      });
      expect(everything(card)).not.toMatch(/5–1/);
    });

    it.each<[string, string | null, (matches: CardMatch[]) => unknown]>([
      ['a missing regular-season row', '5–1', (matches) => matches.splice(0, 1)],
      ['a missing last final', '5–1', (matches) => matches.splice(5, 1)],
      // More results than the record counts: History holds that record back too.
      ['a final stored twice', null, (matches) => matches.push({ ...matches[5], id: 'copy' })],
      // One loss stored twice is still one loss.
      ['a loss stored twice', null, (matches) => matches.push({ ...matches[2], id: 'copy' })],
    ])('keeps the stored title beside %s', (_why, total, change) => {
      const matches = comeback();
      change(matches);
      const card = build(source(matches, BRACKET, frozen));
      const notice = total ? null : NO_RECORD;
      expect(card).toMatchObject({ total, parts: null, finish: 'Champion', notice });
      expect(keys(card)).toEqual(['title', 'record']);
      expect(everything(card).includes('5–1')).toBe(total !== null);
    });

    it('keeps the title and counts the record again after a corrected regular-season match', () => {
      const matches = comeback();
      Object.assign(matches[0], { result: 'L', games: [1, 2] });
      const card = build(source(matches, BRACKET, frozen));
      expect(card).toMatchObject({
        total: '4–2',
        parts: { regular: '0–1', playoffs: '4–1' },
        finish: 'Champion',
        notice: null,
      });
      expect(lead(card).key).toBe('title');
      expect(everything(card)).not.toMatch(/5–1/);
    });
  });

  it('prints no place when the record says second and the bracket says first', () => {
    const second = { isRunnerUp: true, playoffRank: 2 };
    expect(build(source(comeback(), BRACKET, second)).finish).toBeNull();
  });

  it('calls no team champion that this one beat in the last final', () => {
    const matches = [...kittiesRegular(), inBracket('W 2-0 t1', 'finals 1')];
    const card = build(source(matches, { ...BRACKET, ...REC_CHAMPION }));
    expect(option(card, 'first-win').text).toBe(
      'After four losses, Corn Kitties beat Hole Enchilada Dogs 2–0 on October 15.'
    );
    expect(JSON.stringify(card.options)).not.toMatch(/title|champ/i);
  });

  it('falls back to the plain record when the title itself is corrected away', () => {
    const matches = comeback();
    const before = buildTitle(matches);
    const linked = { key: 'title', event: null };
    expect(readMoment(before, linked).change).toBeNull();
    const after = build(source(matches, BRACKET, { isRunnerUp: true, playoffRank: 2 }));
    expect(readMoment(after, linked)).toMatchObject({
      option: { key: 'record' },
      change:
        'This link showed “The title”. The card does not have it now: a result or a recap can change. This is the full record.',
    });
  });
});

/** Swept by t1 and t2 on one night, then beat both without a playoff loss. */
const answer = () => [
  match('W 2-0 t3', 8),
  match('L 0-2 t1', 15),
  match('L 0-2 t2', 15, late(15)),
  inBracket('W 2-0 t2', 'winners 2'),
  inBracket('W 2-0 t1', 'winners 3'),
  inBracket('W 2-1 t1', 'finals 1'),
];

describe('a title won against the teams that swept this one', () => {
  const buildAnswer = (matches: CardMatch[], rest: Partial<SeasonCardSource> = {}) =>
    build(source(matches, { ...BRACKET, ...rest }, CHAMPION));

  it('leads with the answer, in both voices, over the simple title', () => {
    const matches = answer();
    const card = buildAnswer(matches);
    expect(keys(card).slice(0, 3)).toEqual(['title-answer-ours', 'title-answer', 'title']);
    expect(lead(card)).toMatchObject({
      headline: 'They both swept us. We beat both for the title.',
      text: 'Sha-Bags and Hole Enchilada Dogs both swept Corn Kitties on October 15. In the playoffs, Corn Kitties beat them both to win the Recreational title.',
      link: { label: 'See the bracket', to: PATH_LINK },
    });
    expect(card.options[1].headline).toBe('Swept by both. Beat both for the title.');
    expect(option(card, 'title').headline).toBe('First Recreational title.');

    const shown = presentCard(card, lead(card));
    expect(shown.rows.map(({ round, prize, score }) => [round, prize, score])).toEqual([
      ['Winners Semi-Final', null, '2–0'],
      ['Winners Final', null, '2–0'],
      ['Grand Final', 'for the title', '2–1'],
    ]);
    expect(shown.record).toEqual([
      ['Regular', '1–2'],
      ['Playoffs', '3–0'],
      ['All', '4–2'],
    ]);
  });

  it('names no single night when the sweeps came on two', () => {
    const matches = answer();
    matches[2].date = '2026-10-23T00:30:00+00:00';
    expect(buildAnswer(matches).options[0].text).toContain('in the regular season. In the');
  });

  it.each<[string, (matches: CardMatch[]) => Partial<SeasonCardSource> | void]>([
    ['one loss was not a sweep', (matches) => void (matches[2].games = [1, 2])],
    ['one sweep has no date', (matches) => void (matches[2].date = null)],
    ['one sweep has no score', (matches) => void (matches[2].games = null)],
    ['they never met before', (matches) => void matches.splice(2, 1)],
    ['the team also beat one of them', (matches) => void (matches[0].opponentId = 't1')],
    ['a playoff match was lost', (matches) => void (matches[4].result = 'L')],
    ['only one opponent stood in the way', (matches) => void matches.splice(3, 1)],
    ['the final is not stored', (matches) => void matches.splice(5, 1)],
    ['one of them dropped out', () => ({ droppedOut: ['t2'] })],
  ])('tells only the simple title when %s', (_why, change) => {
    const matches = answer();
    const card = buildAnswer(matches, change(matches) ?? {});
    expect(keys(card).some((key) => key.startsWith('title-answer'))).toBe(false);
    expect(card.options[0].key).toBe('title');
  });

  it('links to no bracket page that cannot draw this bracket', () => {
    const brackets = { main: { ...BRACKET.brackets.main, drawable: false } };
    expect(buildAnswer(answer(), { brackets }).options[0].link).toBeNull();
  });

  // Winter 1 2026 keeps its grand final as the last of the winners' rounds.
  it('names no round of a bracket with no finals half', () => {
    const { winners, losers } = BRACKET.brackets.main.rounds;
    const card = buildAnswer(answer(), {
      brackets: { main: { drawable: false, rounds: { winners, losers }, seeds: {} } },
    });
    expect(card.matches.map(({ roundName }) => roundName)).toEqual(card.matches.map(() => null));
  });

  it('names no round when two stored matches share it', () => {
    const matches = answer();
    matches[4] = inBracket('W 2-0 t1', 'winners 2');
    const card = buildAnswer(matches);
    expect(presentCard(card, lead(card)).rows.map(({ round }) => round)).toEqual([
      null,
      null,
      'Grand Final',
    ]);
  });
});

describe('a title from the lower half of the seeds', () => {
  /** Lost more than it won, then beat everybody: four sweeps and a 2–1 final. */
  const run = () => [
    match('W 2-1 t3', 1),
    match('L 0-2 t4', 8),
    match('L 0-2 t2', 15),
    inBracket('W 2-0 t1', 'winners 1'),
    inBracket('W 2-0 t2', 'winners 2'),
    inBracket('W 2-0 t3', 'winners 3'),
    inBracket('W 2-1 t4', 'finals 1'),
  ];
  /** Twelve teams, as the bracket was made. */
  const seeds = (ours: number, size = 12): Record<string, number> => {
    const order = ['t1', 't2', 't3', 't4', ...Array.from({ length: size - 5 }, (_, i) => `x${i}`)];
    order.splice(ours - 1, 0, 'us');
    return Object.fromEntries(order.map((id, index) => [id, index + 1]));
  };
  const buildRun = (matches: CardMatch[], stored: Record<string, number>, season = {}) =>
    build(
      source(
        matches,
        { brackets: { main: { ...BRACKET.brackets.main, seeds: stored } } },
        { ...CHAMPION, ...season }
      )
    );

  it('leads with the seed, shows the whole path and marks the final', () => {
    const matches = run();
    const card = buildRun(matches, seeds(7));
    expect(keys(card).slice(0, 2)).toEqual(['title-seed', 'title']);
    expect(lead(card)).toMatchObject({
      headline: 'Seeded seventh. Finished first.',
      text: 'Three sweeps, then a 2–1 final.',
      share: 'Three sweeps, then a 2–1 final.',
      link: { label: 'See the bracket', to: PATH_LINK },
    });
    const { rows } = presentCard(card, lead(card));
    expect(rows.map((row) => [row.seed, row.prize, row.score, row.isDecider])).toEqual([
      ['vs No. 1', null, '2–0', false],
      ['vs No. 2', null, '2–0', false],
      ['vs No. 3', null, '2–0', false],
      ['vs No. 4', 'for the title', '2–1', true],
    ]);
    expect(rows[3].spoken).toBe(
      'Grand Final: Corn Kitties beat No. 4 seed Smooth Sliders 2–1 for the title.'
    );
  });

  it.each([
    [6, 12, false],
    [7, 12, true],
    [13, 14, true],
    [3, 5, true],
    [3, 6, false],
  ])('calls seed %i of %i a low one: %s', (seed, size, isLow) => {
    const card = buildRun(run(), seeds(seed, size));
    expect(keys(card).includes('title-seed')).toBe(isLow);
    if (seed === 13) expect(lead(card).headline).toBe('Seeded 13th. Finished first.');
  });

  it.each<[string, (matches: CardMatch[]) => unknown]>([
    ['a playoff match was lost', (m) => Object.assign(m[4], { result: 'L', games: [0, 2] })],
    ['a playoff score is not stored', (m) => Object.assign(m[4], { games: null })],
    ['the final is not stored', (m) => m.splice(6, 1)],
    ['an opponent has no seed', (m) => Object.assign(m[4], { opponentId: 'gone' })],
  ])('makes no claim when %s', (_why, change) => {
    const matches = run();
    change(matches);
    const card = buildRun(matches, seeds(7));
    expect(keys(card)).not.toContain('title-seed');
    expect(keys(card)).toContain('title');
  });

  it('makes no claim without a whole list of seeds, a confirmed title or matching totals', () => {
    expect(keys(buildRun(run(), {}))).not.toContain('title-seed');
    expect(keys(buildRun(run(), seeds(7), { playoffRank: 3 }))).not.toContain('title-seed');
    expect(keys(buildRun(run(), seeds(7), { matchLosses: 9 }))).not.toContain('title-seed');
  });

  it('comes after the answer to two sweeps, which says more', () => {
    const card = build(
      source(
        answer(),
        { brackets: { main: { ...BRACKET.brackets.main, seeds: seeds(7) } } },
        CHAMPION
      )
    );
    expect(keys(card).slice(0, 4)).toEqual([
      'title-answer-ours',
      'title-answer',
      'title-seed',
      'title',
    ]);
  });
});

it('repeats in no words a score that the results under them print', () => {
  const cards = [
    build(source(answer(), BRACKET, CHAMPION)),
    build(source([1, 8, 15].map((night) => match('W 2-1 t2', night)))),
    build(source([match('W 2-1 t2', 8), match('W 2-0 t3', 8, late(8))])),
    build(source([match('L 0-2 t2', 1), match('L 1-2 t3', 8), match('L 0-2 t2', 15)])),
  ];
  const told = cards.flatMap((card) => card.options.map((entry) => presentCard(card, entry)));
  expect(told.filter(({ rows }) => rows.length > 0).length).toBe(8);
  for (const { rows, text } of told) {
    for (const { score } of rows) expect(text).not.toContain(score);
  }
});

describe('the run of a runner-up', () => {
  const RUNNER_UP = { isRunnerUp: true, playoffRank: 2 };
  /** Lost the winners final to t1, came back, and lost the Grand Final to t1. */
  const oneShort = () => [
    match('L 1-2 t3', 1),
    inBracket('W 2-0 t2', 'winners 2'),
    inBracket('L 0-2 t1', 'winners 3'),
    inBracket('W 2-0 t2', 'losers 4'),
    inBracket('L 1-2 t1', 'finals 1'),
  ];
  const runOf = (matches: CardMatch[], season: Partial<CardSeason> = RUNNER_UP) =>
    build(source(matches, BRACKET, season));

  it('says how near it came, with every playoff result in order', () => {
    const matches = oneShort();
    const card = runOf(matches);
    expect(option(card, 'final-run')).toMatchObject({
      label: 'The run to the final',
      headline: 'One game from forcing a reset.',
      text: 'Corn Kitties swept Sha-Bags twice on the way to the final. A win there would only have forced a second final.',
      share: 'The final was against Hole Enchilada Dogs.',
      treatment: 'ledger',
      matchIds: matches.slice(1).map(({ id }) => id),
      link: { label: 'See the bracket', to: PATH_LINK },
    });
  });

  it('leads over a win against the later champion and a night of wins', () => {
    const night = [match('W 2-1 t2', 8), match('W 2-0 t1', 8, late(8))];
    const card = build(
      source([...night, ...oneShort()], { ...BRACKET, ...REC_CHAMPION }, RUNNER_UP)
    );
    expect(card.lead).toBe('final-run');
    expect(keys(card)).toEqual([
      'final-run',
      'champions',
      'champions-ours',
      'night-2026-10-08',
      'record',
    ]);
  });

  it('connects a bad start with the last game of the final', () => {
    const start = [1, 8, 15].map((night) => match('L 0-2 t4', night));
    const matches = [...start, match('W 2-0 t3', 22), ...oneShort().slice(1)];
    expect(lead(runOf(matches))).toMatchObject({
      key: 'final-run',
      headline: '0–3 to start. Then Game 3 of the final.',
    });
    // A final lost in two games had no Game 3.
    Object.assign(matches.at(-1) ?? {}, { games: [0, 2] });
    expect(lead(runOf(matches)).headline).toBe('0–3 to start. Then the final.');
    // With a match of no date, nobody knows how it began.
    matches[3].date = null;
    expect(lead(runOf(matches)).headline).toBe('All the way to the final.');
  });

  it('counts the sweeps of a team that lost only the finals, and names who won them', () => {
    const matches = [
      match('L 1-2 t3', 1),
      inBracket('W 2-0 t2', 'winners 1'),
      inBracket('W 2-0 t1', 'winners 2'),
      inBracket('W 2-0 t3', 'winners 3'),
      inBracket('L 0-2 t1', 'finals 1'),
      inBracket('L 0-2 t1', 'finals 2'),
    ];
    const card = runOf(matches);
    expect(lead(card)).toMatchObject({
      headline: 'Three sweeps to the final.',
      text: 'Corn Kitties swept Sha-Bags, Hole Enchilada Dogs and Double Trouble to get there. Hole Enchilada Dogs won both finals.',
    });
    expect(presentCard(card, lead(card)).rows.map(({ verb, score }) => `${verb} ${score}`)).toEqual(
      ['Won 2–0', 'Won 2–0', 'Won 2–0', 'Lost 0–2', 'Lost 0–2']
    );
    matches[2].games = [2, 1];
    expect(lead(runOf(matches)).headline).toBe('Three wins to the final.');
  });

  it('claims one game only for a last game that was played', () => {
    const matches = oneShort();
    matches[4].games = [0, 2];
    expect(option(runOf(matches), 'final-run').headline).toBe('All the way to the final.');
  });

  it('names the title as the prize in a second final', () => {
    const matches = oneShort();
    Object.assign(matches[4], { result: 'W', games: [2, 0] });
    matches.push(inBracket('L 1-2 t1', 'finals 2'));
    expect(option(runOf(matches), 'final-run')).toMatchObject({
      headline: 'One game from the title.',
      text: 'Corn Kitties swept Sha-Bags twice on the way to the final. They won it to force a second one, and lost that.',
      prizes: { [matches[4].id]: 'to force a reset' },
    });
  });

  /** Lost to t3 on the winners' side, and beat t3 again to reach the final. */
  const rematch = () => [
    match('L 1-2 t3', 1),
    inBracket('W 2-1 t2', 'winners 1'),
    inBracket('L 0-2 t3', 'winners 2'),
    inBracket('W 2-1 t4', 'losers 2'),
    inBracket('W 2-0 t2', 'losers 3'),
    inBracket('W 2-0 t3', 'losers 4'),
    inBracket('L 1-2 t1', 'finals 1'),
  ];

  it('leads with the win over the team that had sent it down', () => {
    const matches = rematch();
    expect(option(runOf(matches), 'final-run')).toMatchObject({
      text: 'Double Trouble swept Corn Kitties in the winners’ bracket. Corn Kitties swept them in the rematch to reach the final. A win there would only have forced a second final.',
      share: 'They beat Double Trouble in the rematch to get there.',
      keyIds: [matches[2].id, matches[5].id],
    });
    // The rematch came earlier, and neither match was a sweep.
    Object.assign(matches[2], { games: [1, 2] });
    Object.assign(matches[4], { opponentId: 't3', games: [2, 1] });
    Object.assign(matches[5], { opponentId: 't2' });
    expect(option(runOf(matches), 'final-run')).toMatchObject({
      text: 'Double Trouble beat Corn Kitties in the winners’ bracket. Corn Kitties beat them in the rematch on the way to the final. A win there would only have forced a second final.',
      share: 'They beat Double Trouble in the rematch on the way.',
    });
  });

  it('counts the wins in a row when there was no rematch', () => {
    const matches = rematch();
    Object.assign(matches[5], { opponentId: 't1' });
    expect(option(runOf(matches), 'final-run').text).toBe(
      'Double Trouble swept Corn Kitties in the winners’ bracket. Corn Kitties then won three in a row to reach the final. A win there would only have forced a second final.'
    );
    matches.splice(3, 2);
    expect(option(runOf(matches), 'final-run').text).toContain(
      'Corn Kitties then beat Hole Enchilada Dogs to reach the final.'
    );
  });

  it('says no more than the final when the way there is not known', () => {
    const matches = oneShort();
    // Two losses before the final cannot be: one row must be wrong.
    Object.assign(matches[3], { result: 'L', games: [0, 2] });
    expect(option(runOf(matches), 'final-run')).toMatchObject({
      headline: 'All the way to the final.',
      text: 'Corn Kitties reached the final of the Fall 2026 playoffs.',
    });
  });

  // Some old brackets do not store a second final that nobody played.
  it.each([
    ['names the title for a team that lost nothing before it', 1, 'One game from the title.'],
    ['names no prize for a team from the losers’ side', 0, 'All the way to the final.'],
  ])('with one stored final, it %s', (_why, dropped, headline) => {
    const matches = oneShort();
    if (dropped) matches.splice(2, 2);
    const { main } = BRACKET.brackets;
    const oneFinal = { main: { ...main, rounds: { ...main.rounds, finals: [1] } } };
    const card = build(source(matches, { brackets: oneFinal }, RUNNER_UP));
    expect(option(card, 'final-run').headline).toBe(headline);
  });

  it.each<[string, (matches: CardMatch[]) => Partial<CardSeason> | void]>([
    ['is not stored as the runner-up', () => ({ playoffRank: 3 })],
    ['has a playoff score that is not known', (matches) => void (matches[1].games = null)],
    ['did not lose the last final', (matches) => void (matches[4].result = 'T')],
    ['has no final', (matches) => void matches.pop()],
  ])('tells no run for a team that %s', (_why, change) => {
    const matches = oneShort();
    const season = change(matches) ?? RUNNER_UP;
    expect(keys(runOf(matches, season))).not.toContain('final-run');
  });
});

describe('a link to one moment', () => {
  const linkTo = (card: SeasonCard, key: string) => ({
    key,
    event: new URLSearchParams(cardPath('us', card, option(card, key)).split('?')[1]).get('event'),
  });

  it('keeps the words of the same match when only its score changes', () => {
    const matches = kittiesRegular();
    const linked = linkTo(build(source(matches)), 'first-win');
    matches[4].games = [2, 1];
    expect(readMoment(build(source(matches)), linked)).toMatchObject({
      option: { headline: 'First win, match five.' },
      change: null,
    });
  });

  it('never shows another first win in the place of the linked one', () => {
    const matches = kittiesRegular();
    const linked = linkTo(build(source(matches)), 'first-win');
    // The linked win becomes a loss, and the next match becomes the first win.
    matches[4].result = 'L';
    matches[4].games = [0, 2];
    matches[5].result = 'W';
    matches[5].games = [2, 0];
    const after = build(source(matches));
    expect(option(after, 'first-win').text).toContain('Double Trouble');
    expect(readMoment(after, linked)).toMatchObject({
      option: { key: 'record' },
      change:
        'This link showed “First win”, the match against Hole Enchilada Dogs. That match now counts as a loss. This is the full record.',
    });
    // An older link names no match, so it follows the moment.
    expect(readMoment(after, { key: 'first-win', event: null }).change).toBeNull();
  });

  it('knows a title won against two other teams for another story', () => {
    const matches = answer();
    const build2 = () => build(source(matches, BRACKET, CHAMPION));
    const linked = linkTo(build2(), 'title-answer-ours');
    expect(readMoment(build2(), linked).change).toBeNull();
    // One sweep and one playoff win turn out to be against t3, not t2.
    Object.assign(matches[0], { result: 'L', games: [0, 2] });
    matches[3].opponentId = 't3';
    const after = build2();
    expect(option(after, 'title-answer-ours').text).toContain('Double Trouble');
    expect(readMoment(after, linked)).toMatchObject({
      option: { key: 'record' },
      change: expect.stringContaining('Results changed since then'),
    });
  });

  it('says so when an earlier match became the first win', () => {
    const matches = kittiesRegular();
    const linked = linkTo(build(source(matches)), 'first-win');
    matches[3].result = 'W';
    matches[3].games = [2, 0];
    expect(readMoment(build(source(matches)), linked).change).toBe(
      'This link showed “First win”, the match against Hole Enchilada Dogs. Results changed since then, and it is now about another match. This is the full record.'
    );
  });

  it('knows every label it may have to name later', () => {
    const cards = [
      build(source([...kittiesRegular(), rematch()], REC_CHAMPION)),
      build(source([match('L 0-2 t2', 1), match('L 1-2 t3', 8), match('L 0-2 t2', 15)])),
      build(source(answer(), BRACKET, CHAMPION)),
      build(
        source(
          answer(),
          { brackets: { main: { ...BRACKET.brackets.main, seeds: { t1: 1, t2: 2, us: 3 } } } },
          CHAMPION
        )
      ),
      build(source([1, 8, 15].map((night) => match('W 2-1 t2', night)))),
      build(source([match('L 0-2 t2', 1), match('W 2-0 t1', 8)], REC_CHAMPION)),
    ];
    // Rows that do not add up: the plain record is all there is.
    const empty = build(source(kittiesRegular(), {}, { matchLosses: 9 }));
    for (const { key, label } of cards.flatMap((card) => card.options)) {
      if (key === 'record') continue;
      expect(readMoment(empty, { key, event: null }).change).toContain(`“${label}”`);
    }
    expect(readMoment(empty, { key: 'made-up', event: null }).change).toMatch(
      /^This link showed a moment\. /
    );
  });
});
