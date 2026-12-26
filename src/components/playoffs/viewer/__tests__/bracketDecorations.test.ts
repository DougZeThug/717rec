import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type {
  BracketGroupRow,
  BracketRoundRow,
  ViewerMatch,
  ViewerParticipant,
} from '@/services/brackets/viewer/types';
import { expectNoAxeViolations } from '@/test/a11y';

import {
  BracketDecorationData,
  buildParticipantSeedMap,
  decorateBracketDom,
  hideParticipantImagesFromA11y,
  SEED_BADGE_CLASS,
} from '../bracketDecorations';

type Opponent = NonNullable<ViewerMatch['opponent1']>;

const makeOpponent = (id: number | null, extra: Partial<Opponent> = {}): Opponent => ({
  id,
  ...extra,
});

const makeMatch = (
  id: number,
  round_id: number,
  number: number,
  opponent1: ViewerMatch['opponent1'],
  opponent2: ViewerMatch['opponent2'],
  overrides: Partial<ViewerMatch> = {}
): ViewerMatch => ({
  id,
  stage_id: 1,
  group_id: 1,
  round_id,
  number,
  status: 'ready',
  opponent1,
  opponent2,
  ...overrides,
});

const makeParticipant = (id: number, name: string, position?: number): ViewerParticipant => ({
  id,
  tournament_id: 1,
  name,
  ...(position !== undefined ? { position } : {}),
});

// ─── Data fixture: 4-team single elim (two semis feeding a final) ────────────

const groups: BracketGroupRow[] = [{ id: 1, stage_id: 1, number: 1 }];
const rounds: BracketRoundRow[] = [
  { id: 1, group_id: 1, number: 1 },
  { id: 2, group_id: 1, number: 2 },
];

const makeData = (overrides: Partial<BracketDecorationData> = {}): BracketDecorationData => ({
  matches: [
    makeMatch(1, 1, 1, makeOpponent(101), makeOpponent(102)),
    makeMatch(2, 1, 2, makeOpponent(103), makeOpponent(104)),
    makeMatch(
      3,
      2,
      1,
      makeOpponent(null, { source_node_id: '1', source_type: 'winner' }),
      makeOpponent(null, { source_node_id: '2', source_type: 'winner' }),
      { status: 'locked' }
    ),
  ],
  groups,
  rounds,
  participants: [
    makeParticipant(101, 'Team A', 1),
    makeParticipant(102, 'Team B', 4),
    makeParticipant(103, 'Team C', 2),
    makeParticipant(104, 'Team D', 3),
  ],
  stageType: 'single_elimination',
  ...overrides,
});

// ─── DOM fixture mirroring brackets-viewer output ────────────────────────────

interface SlotSpec {
  participantId?: number;
  name?: string;
  nameClass?: string;
  slotClass?: string;
  /** The library's score cell. Left out: no cell. */
  result?: string;
}

let container: HTMLElement;

const appendMatchDom = (matchId: number | string, slots: SlotSpec[]): HTMLElement => {
  const match = document.createElement('div');
  match.className = 'match';
  match.setAttribute('data-match-id', String(matchId));

  for (const slot of slots) {
    const participant = document.createElement('div');
    participant.className = `participant${slot.slotClass ? ` ${slot.slotClass}` : ''}`;
    if (slot.participantId !== undefined) {
      participant.setAttribute('data-participant-id', String(slot.participantId));
    }
    const name = document.createElement('div');
    name.className = `name${slot.nameClass ? ` ${slot.nameClass}` : ''}`;
    if (slot.name) name.textContent = slot.name;
    participant.appendChild(name);
    if (slot.result !== undefined) {
      const result = document.createElement('div');
      result.className = 'result';
      result.textContent = slot.result;
      participant.appendChild(result);
    }
    match.appendChild(participant);
  }

  container.appendChild(match);
  return match;
};

const namesOf = (matchEl: HTMLElement): HTMLElement[] =>
  Array.from(matchEl.querySelectorAll<HTMLElement>('.name'));

beforeEach(() => {
  container = document.createElement('div');
});

afterEach(() => {
  container.remove();
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('hideParticipantImagesFromA11y', () => {
  /** brackets-viewer puts the logo inside the name element it builds itself. */
  const appendLogo = (matchEl: HTMLElement, src: string) => {
    const image = document.createElement('img');
    image.src = src;
    matchEl.querySelector('.name')?.appendChild(image);
    return image;
  };

  it('marks participant logos decorative, so nothing is left unnamed', () => {
    const matchEl = appendMatchDom(3, [{ participantId: 1, name: 'Wolves' }, {}]);
    const logo = appendLogo(matchEl, 'wolves.png');

    hideParticipantImagesFromA11y(container);

    expect(logo.getAttribute('alt')).toBe('');
    expect(logo.getAttribute('aria-hidden')).toBe('true');
  });

  it('can run twice, because the renderer decorates twice', () => {
    const matchEl = appendMatchDom(3, [{ participantId: 1, name: 'Wolves' }, {}]);
    const logo = appendLogo(matchEl, 'wolves.png');

    hideParticipantImagesFromA11y(container);
    hideParticipantImagesFromA11y(container);

    expect(logo.getAttribute('alt')).toBe('');
  });

  // decorateBracketDom gives up on a dataset with no groups or rounds, which is
  // how legacy and JSONB brackets arrive. Their logos still need naming.
  it('works on a bracket the flow-hint pass gives up on', () => {
    const matchEl = appendMatchDom(3, [{ participantId: 1, name: 'Wolves' }, {}]);
    const logo = appendLogo(matchEl, 'wolves.png');

    decorateBracketDom(container, { ...makeData(), groups: [], rounds: [] });
    hideParticipantImagesFromA11y(container);

    expect(logo.getAttribute('alt')).toBe('');
    expect(matchEl).toBeTruthy();
  });

  it('leaves axe with nothing to report about the images', async () => {
    const matchEl = appendMatchDom(3, [{ participantId: 1, name: 'Wolves' }, {}]);
    appendLogo(matchEl, 'wolves.png');
    // axe needs the nodes in the document to judge them.
    document.body.appendChild(container);

    hideParticipantImagesFromA11y(container);

    await expectNoAxeViolations(container);
  });
});

describe('decorateBracketDom', () => {
  it('injects hint class, title and text into empty TBD slots', () => {
    const finalEl = appendMatchDom(3, [{}, {}]);

    decorateBracketDom(container, makeData());

    const [top, bottom] = namesOf(finalEl);
    expect(top.textContent).toBe('Winner of Semi 1');
    expect(top.classList.contains('hint')).toBe(true);
    expect(top.title).toBe('Winner of Semi 1');
    expect(bottom.textContent).toBe('Winner of Semi 2');
  });

  it('adds a seed badge to filled slots without a native origin badge', () => {
    const semiEl = appendMatchDom(1, [
      { participantId: 101, name: 'Team A' },
      { participantId: 102, name: 'Team B' },
    ]);

    decorateBracketDom(container, makeData());

    const [top, bottom] = namesOf(semiEl);
    expect(top.textContent).toBe('#1 Team A');
    expect(top.querySelector(`.${SEED_BADGE_CLASS}`)?.textContent).toBe('#1 ');
    expect(bottom.textContent).toBe('#4 Team B');
  });

  it('is idempotent across repeated runs', () => {
    const finalEl = appendMatchDom(3, [{}, {}]);
    const semiEl = appendMatchDom(1, [
      { participantId: 101, name: 'Team A' },
      { participantId: 102, name: 'Team B' },
    ]);

    const data = makeData();
    decorateBracketDom(container, data);
    decorateBracketDom(container, data);

    expect(namesOf(finalEl)[0].textContent).toBe('Winner of Semi 1');
    expect(namesOf(semiEl)[0].querySelectorAll(`.${SEED_BADGE_CLASS}`)).toHaveLength(1);
    expect(namesOf(semiEl)[0].textContent).toBe('#1 Team A');
  });

  it('skips slots whose data opponent carries a position (native WB R1 badge)', () => {
    const data = makeData({
      matches: [
        makeMatch(1, 1, 1, makeOpponent(101, { position: 1 }), makeOpponent(102, { position: 4 })),
        makeMatch(2, 1, 2, makeOpponent(103), makeOpponent(104)),
        makeMatch(3, 2, 1, makeOpponent(null), makeOpponent(null), { status: 'locked' }),
      ],
    });
    const semiEl = appendMatchDom(1, [
      { participantId: 101, name: '#1 Team A' },
      { participantId: 102, name: '#4 Team B' },
    ]);

    decorateBracketDom(container, data);

    expect(namesOf(semiEl)[0].querySelector(`.${SEED_BADGE_CLASS}`)).toBeNull();
    expect(namesOf(semiEl)[0].textContent).toBe('#1 Team A');
  });

  it('leaves native hints, byes, and non-empty name cells untouched', () => {
    const nativeHintEl = appendMatchDom(3, [
      { nameClass: 'hint', name: 'Seed 3' },
      { slotClass: 'bye', name: '' },
    ]);

    decorateBracketDom(container, makeData());

    const [hinted, bye] = namesOf(nativeHintEl);
    expect(hinted.textContent).toBe('Seed 3');
    expect(bye.textContent).toBe('');
    expect(bye.classList.contains('hint')).toBe(false);
  });

  describe('byes', () => {
    const TEAM: SlotSpec = { participantId: 101, name: 'Team A', slotClass: 'win', result: 'W' };
    const EMPTY: SlotSpec = { result: '-' };
    const resultsOf = (matchEl: HTMLElement) =>
      Array.from(matchEl.querySelectorAll('.result')).map((el) => el.textContent);

    /** Draws match 1 with these stored sides and these library rows, then decorates twice. */
    const draw = (
      opponents: [ViewerMatch['opponent1'], ViewerMatch['opponent2']],
      status: ViewerMatch['status'],
      slots: [SlotSpec, SlotSpec]
    ) => {
      const matchEl = appendMatchDom(1, slots);
      const [, ...others] = makeData().matches;
      const data = makeData({ matches: [makeMatch(1, 1, 1, ...opponents, { status }), ...others] });
      decorateBracketDom(container, data);
      decorateBracketDom(container, data);
      return matchEl;
    };

    it.each(['locked', 'ready', 'completed', 'archived'] as const)(
      'says Bye for the stored marker in a %s match, with no W and no dash',
      (status) => {
        const matchEl = draw(
          [makeOpponent(101, { result: 'win' }), makeOpponent(null, { result: 'bye' })],
          status,
          [TEAM, EMPTY]
        );

        const [team, bye] = namesOf(matchEl);
        expect(team.textContent).toBe('#1 Team A');
        expect(bye.textContent).toBe('Bye');
        expect(bye).toHaveClass('hint');
        expect(resultsOf(matchEl)).toEqual(['', '']);
        expect(matchEl.querySelector('.win')).toBeNull();
      }
    );

    it.each([
      [undefined, undefined, 'W', '-'],
      ['loss', undefined, 'W', 'L'],
      [undefined, 2, '2', '-'],
      ['loss', 0, '0', 'L'],
    ] as const)(
      'says Bye in an old finished row with no marker (empty side %s, winner score %s)',
      (emptyResult, score, winnerCell, emptyCell) => {
        const matchEl = draw(
          [
            makeOpponent(null, { result: emptyResult }),
            makeOpponent(101, { result: 'win', score }),
          ],
          'archived',
          [
            { slotClass: emptyResult, result: emptyCell },
            { ...TEAM, result: winnerCell },
          ]
        );

        expect(namesOf(matchEl).map((el) => el.textContent)).toEqual(['Bye', '#1 Team A']);
        expect(resultsOf(matchEl)).toEqual(['', '']);
        expect(matchEl.querySelector('.win, .loss')).toBeNull();
      }
    );

    it('says Bye on both sides when both are byes', () => {
      const bye = makeOpponent(null, { result: 'bye' });
      const matchEl = draw([bye, bye], 'archived', [EMPTY, EMPTY]);

      expect(namesOf(matchEl).map((el) => el.textContent)).toEqual(['Bye', 'Bye']);
      expect(resultsOf(matchEl)).toEqual(['', '']);
    });

    it('keeps the hint of a waiting slot that faces a bye, without its early W', () => {
      const matchEl = draw(
        [
          makeOpponent(null, { result: 'win', source_node_id: '2', source_type: 'loser' }),
          makeOpponent(null, { result: 'bye' }),
        ],
        'locked',
        [{ slotClass: 'win', result: 'W' }, EMPTY]
      );

      expect(namesOf(matchEl).map((el) => el.textContent)).toEqual(['Loser of Semi 2', 'Bye']);
      expect(resultsOf(matchEl)).toEqual(['', '']);
      expect(matchEl.querySelector('.win')).toBeNull();
    });

    it('leaves a slot that still waits for a team alone, and a played match too', () => {
      const waiting = draw([makeOpponent(101), makeOpponent(null)], 'waiting', [
        { participantId: 101, name: 'Team A', result: '-' },
        EMPTY,
      ]);
      expect(namesOf(waiting)[1].textContent).toBe('');
      expect(resultsOf(waiting)).toEqual(['-', '-']);

      container.replaceChildren();
      const played = draw(
        [
          makeOpponent(101, { result: 'win', score: 2 }),
          makeOpponent(102, { result: 'loss', score: 0 }),
        ],
        'archived',
        [
          { ...TEAM, result: '2' },
          { participantId: 102, name: 'Team B', slotClass: 'loss', result: '0' },
        ]
      );
      expect(resultsOf(played)).toEqual(['2', '0']);
      expect(played.querySelectorAll('.win, .loss')).toHaveLength(2);
    });
  });

  it('skips filled slots whose participant has no stored seed', () => {
    const semiEl = appendMatchDom(1, [
      { participantId: 101, name: 'Team A' },
      { participantId: 102, name: 'Team B' },
    ]);

    decorateBracketDom(
      container,
      makeData({
        participants: [makeParticipant(101, 'Team A'), makeParticipant(102, 'Team B')],
      })
    );

    expect(namesOf(semiEl)[0].querySelector(`.${SEED_BADGE_CLASS}`)).toBeNull();
    expect(namesOf(semiEl)[0].textContent).toBe('Team A');
  });

  it('no-ops for data missing groups or rounds and for unknown match ids', () => {
    const knownEl = appendMatchDom(3, [{}, {}]);
    decorateBracketDom(container, makeData({ groups: undefined }));
    decorateBracketDom(container, makeData({ rounds: [] }));
    expect(namesOf(knownEl)[0].textContent).toBe('');

    const unknownEl = appendMatchDom(999, [{}, {}]);
    decorateBracketDom(container, makeData());
    expect(namesOf(unknownEl)[0].textContent).toBe('');
    expect(namesOf(unknownEl)[0].classList.contains('hint')).toBe(false);
  });
});

describe('match tag tooltips', () => {
  const finalGroups: BracketGroupRow[] = [
    { id: 1, number: 1 },
    { id: 3, number: 3 },
  ];
  const finalRounds: BracketRoundRow[] = [
    { id: 1, group_id: 1, number: 1 },
    { id: 8, group_id: 3, number: 1 },
    { id: 9, group_id: 3, number: 2 },
  ];

  /** The tooltip after decorating, on the library's own markup and wrong text. */
  const tagTitle = (match: ViewerMatch, isFinished?: boolean): string => {
    container.replaceChildren();
    const matchEl = appendMatchDom(match.id, []);
    const opponents = document.createElement('div');
    opponents.className = 'opponents';
    opponents.innerHTML = '<span title="Unknown status">WB 1.1</span><span>Bo3</span>';
    matchEl.appendChild(opponents);

    decorateBracketDom(container, {
      matches: [match],
      groups: finalGroups,
      rounds: finalRounds,
      participants: [],
      stageType: 'double_elimination',
      isFinished,
    });

    const [tag, bestOf] = Array.from(opponents.children);
    expect(tag.textContent).toBe('WB 1.1');
    expect(bestOf).not.toHaveAttribute('title');
    return tag.getAttribute('title') ?? '';
  };

  it('says Final for a match with a result, also when only one side has it', () => {
    const win = makeOpponent(101, { result: 'win' });
    expect(tagTitle(makeMatch(1, 1, 1, win, makeOpponent(102, { result: 'loss' })))).toBe('Final');
    expect(tagTitle(makeMatch(1, 1, 1, makeOpponent(102), win))).toBe('Final');
  });

  it('says Bye for a bye, not Final, although the engine stores a win', () => {
    const win = makeOpponent(101, { result: 'win' });
    const bye = makeOpponent(null, { result: 'bye' });
    expect(tagTitle(makeMatch(1, 1, 1, win, bye), true)).toBe('Bye');
  });

  it('says Not played yet for an open match', () => {
    expect(tagTitle(makeMatch(1, 1, 1, makeOpponent(101), makeOpponent(102)))).toBe(
      'Not played yet'
    );
  });

  it('says Not needed only for the unplayed reset of a finished bracket', () => {
    const final = { group_id: 3 };
    const reset = makeMatch(7, 9, 1, makeOpponent(null), makeOpponent(null), final);
    expect(tagTitle(reset, true)).toBe('Not needed');
    expect(tagTitle(reset, false)).toBe('Not played yet');

    const firstFinal = makeMatch(6, 8, 1, makeOpponent(101), makeOpponent(102), final);
    expect(tagTitle(firstFinal, true)).toBe('Not played yet');

    const win = makeOpponent(101, { result: 'win' });
    expect(tagTitle(makeMatch(7, 9, 1, win, makeOpponent(102), final), true)).toBe('Final');
  });
});

describe('buildParticipantSeedMap', () => {
  it('maps only participants with a stored position', () => {
    const seeds = buildParticipantSeedMap([
      makeParticipant(101, 'Team A', 1),
      makeParticipant(102, 'Team B'),
      makeParticipant(103, 'Team C', 3),
    ]);

    expect(seeds.get(101)).toBe(1);
    expect(seeds.has(102)).toBe(false);
    expect(seeds.get(103)).toBe(3);
  });

  it('returns an empty map for missing participant data', () => {
    expect(buildParticipantSeedMap().size).toBe(0);
  });
});
