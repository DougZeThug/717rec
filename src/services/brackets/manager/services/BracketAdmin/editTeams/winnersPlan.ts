import { helpers } from 'brackets-manager';

import { BusinessLogicError } from '@/types/errors';

import type { StorageMatch } from '../../../types/BracketServiceTypes';
import type { MatchUpdateFields } from '../shapes';
import { destinationBlockReason, idField, slotFields } from '../shapes';
import type { EditTeamsContext } from './context';
import type { WantedMatch } from './occupancy';
import { roundTwoLandingOf } from './occupancy';
import {
  findMatchAt,
  hasBye,
  matchLabel,
  occupantId,
  occupantOf,
  productOf,
  sameOccupant,
  SIDES,
} from './rules';
import type { Occupant } from './types';

/** One match row write: only the columns that change. */
export interface PlannedWrite {
  matchId: number;
  fields: MatchUpdateFields;
}

export interface WinnersPlan {
  /** Rewrites of the round 1 matches being edited. */
  roundOneWrites: PlannedWrite[];
  /** Round 2 slots that gain, lose or swap a walkover winner (siblings combined). */
  roundTwoWrites: PlannedWrite[];
  /** Round 1 matches that gain or lose a BYE, so the losers-bracket slot they feed changes shape. */
  byeChanges: { match: StorageMatch; nowBye: boolean }[];
  /** Plain-language knock-on changes, for the admin. */
  consequences: string[];
}

type LibrarySlot = { id: number | null } | null;

const librarySlotOf = (occupant: Occupant): LibrarySlot =>
  occupant.kind === 'bye' ? null : { id: occupantId(occupant) };

/** The library's status for a match with these slots (brackets-manager's own rule). */
const libraryStatusOf = (opponent1: LibrarySlot, opponent2: LibrarySlot): number =>
  helpers.getMatchStatus({ opponent1, opponent2 } as Parameters<typeof helpers.getMatchStatus>[0]);

const BYE_SLOT = { id: null, position: null, score: null, result: 'bye' } as const;

/** A stored match in the same column form as a planned write, for diffing. */
function storedFields(match: StorageMatch): MatchUpdateFields {
  const fields: MatchUpdateFields = { status: match.status };
  for (const side of SIDES) {
    const slot = match[side];
    Object.assign(
      fields,
      slot === null
        ? slotFields(side, BYE_SLOT)
        : slotFields(side, {
            id: slot?.id ?? null,
            position: slot?.position ?? null,
            score: slot?.score ?? null,
            result: slot?.result ?? null,
          })
    );
  }
  return fields;
}

function diffFields(wanted: MatchUpdateFields, stored: MatchUpdateFields): MatchUpdateFields {
  const changed: MatchUpdateFields = {};
  for (const key of Object.keys(wanted) as (keyof MatchUpdateFields)[]) {
    if (wanted[key] !== stored[key]) Object.assign(changed, { [key]: wanted[key] });
  }
  return changed;
}

/**
 * The whole wanted row of a round 1 match, the way the library writes one at
 * creation: a walkover is Locked (0) with a 'win' for its team and no score;
 * a real match is Ready (2) with no results. A team's slot keeps the seed
 * number the slot was built for; a BYE slot is the stored sentinel.
 */
function roundOneFields(
  wanted: WantedMatch,
  seedOf: (matchNumber: number, side: 'opponent1' | 'opponent2') => number | null
): MatchUpdateFields {
  const walkover = productOf(wanted.opponent1, wanted.opponent2).kind === 'team';
  const fields: MatchUpdateFields = {
    status: libraryStatusOf(librarySlotOf(wanted.opponent1), librarySlotOf(wanted.opponent2)),
  };
  for (const side of SIDES) {
    const occupant = wanted[side];
    Object.assign(
      fields,
      occupant.kind === 'bye'
        ? slotFields(side, BYE_SLOT)
        : slotFields(side, {
            id: occupantId(occupant),
            position: seedOf(wanted.match.number, side) ?? wanted.match[side]?.position ?? null,
            score: null,
            result: walkover ? 'win' : null,
          })
    );
  }
  return fields;
}

type RoundTwoSlotState = { stored: StorageMatch; working: StorageMatch };

/** A third-place match reads the semi-final losers, so a BYE change there is refused. */
function assertByeChangeSupported(ctx: EditTeamsContext): void {
  const settings = ctx.stage.settings as { consolationFinal?: boolean };
  if (ctx.stage.type === 'single_elimination' && settings.consolationFinal === true) {
    throw new BusinessLogicError(
      'Adding or removing a BYE is not supported in a bracket with a third-place match.'
    );
  }
}

/**
 * Refuse to touch a round 2 slot that holds a team this match could not have
 * put there, or a round 2 match that can no longer change (for example, played).
 */
function assertRoundTwoSlotSafe(
  ctx: EditTeamsContext,
  match: StorageMatch,
  roundTwo: StorageMatch,
  current: Occupant,
  oldProduct: Occupant
): void {
  if (current.kind !== 'tbd' && !sameOccupant(current, oldProduct)) {
    throw new BusinessLogicError(
      `${matchLabel(ctx, roundTwo)} holds a team there that did not come from ` +
        `${matchLabel(ctx, match)}, so this change can't be made safely.`
    );
  }
  const blocked = destinationBlockReason(roundTwo);
  if (blocked) {
    throw new BusinessLogicError(
      `This change needs to update ${matchLabel(ctx, roundTwo)}, but that match ${blocked}.`
    );
  }
}

/** The plain-language knock-on change of a round 2 slot, if any. */
function landingConsequence(
  ctx: EditTeamsContext,
  match: StorageMatch,
  roundTwo: StorageMatch,
  current: Occupant,
  newProduct: Occupant
): string | null {
  if (newProduct.kind === 'team') {
    return (
      `${newProduct.name} has no opponent in ${matchLabel(ctx, match)} and moves on to ` +
      `${matchLabel(ctx, roundTwo)} automatically.`
    );
  }
  if (current.kind === 'team') {
    return (
      `${current.name} is taken back out of ${matchLabel(ctx, roundTwo)}; that spot now ` +
      `waits for ${matchLabel(ctx, match)} to be played.`
    );
  }
  return null;
}

/**
 * Move a round 1 match's new walkover product into its round 2 slot, in the
 * working copy of that round 2 match. Siblings share one working copy, so
 * their changes combine into one write. Returns the knock-on message, if any.
 */
function planRoundTwoLanding(
  ctx: EditTeamsContext,
  match: StorageMatch,
  oldProduct: Occupant,
  newProduct: Occupant,
  roundTwoWorking: Map<number, RoundTwoSlotState>
): string | null {
  assertByeChangeSupported(ctx);
  const landing = roundTwoLandingOf(match.number);
  const roundTwo = findMatchAt(ctx, 1, 2, landing.matchNumber);
  if (!roundTwo) {
    throw new BusinessLogicError(
      `Adding or removing a BYE is not possible in ${matchLabel(ctx, match)}: it has no next round.`
    );
  }
  const slotState = roundTwoWorking.get(roundTwo.id) ?? {
    stored: roundTwo,
    working: structuredClone(roundTwo),
  };
  roundTwoWorking.set(roundTwo.id, slotState);

  const current = occupantOf(ctx, slotState.working[landing.side]);
  if (sameOccupant(current, newProduct)) return null;
  assertRoundTwoSlotSafe(ctx, match, roundTwo, current, oldProduct);

  slotState.working[landing.side] = { id: occupantId(newProduct) };
  return landingConsequence(ctx, match, roundTwo, current, newProduct);
}

/** A stored slot in the library's form: null for a BYE, else just its id. */
const libraryFormOf = (slot: StorageMatch['opponent1']): LibrarySlot =>
  slot === null ? null : { id: slot?.id ?? null };

/** The write a round 2 match needs to match its working copy, or null if none. */
function roundTwoWrite({ stored, working }: RoundTwoSlotState): PlannedWrite | null {
  const fields: MatchUpdateFields = {};
  for (const side of SIDES) {
    const id = working[side]?.id ?? null;
    if (id !== (stored[side]?.id ?? null)) Object.assign(fields, idField(side, id));
  }
  const status = libraryStatusOf(
    libraryFormOf(working.opponent1),
    libraryFormOf(working.opponent2)
  );
  if (status !== stored.status) fields.status = status;
  return Object.keys(fields).length > 0 ? { matchId: stored.id, fields } : null;
}

/**
 * Plan every winners-bracket write an edit of round 1 needs: the round 1
 * rows themselves, and the round 2 slots their walkover winners occupy.
 *
 * Declarative on purpose: each slot is compared with what it should hold
 * after the edit, so a round 2 slot that already holds the wanted team (an
 * interrupted edit being saved again) needs no write. A round 2 slot holding
 * something this match could not have put there is refused rather than
 * overwritten, and so is a round 2 match that has been played.
 */
export function planWinnersChanges(
  ctx: EditTeamsContext,
  wanted: WantedMatch[],
  seedOf: (matchNumber: number, side: 'opponent1' | 'opponent2') => number | null
): WinnersPlan {
  const plan: WinnersPlan = {
    roundOneWrites: [],
    roundTwoWrites: [],
    byeChanges: [],
    consequences: [],
  };
  const roundTwoWorking = new Map<number, RoundTwoSlotState>();

  for (const entry of wanted) {
    const { match } = entry;
    const stored1 = occupantOf(ctx, match.opponent1);
    const stored2 = occupantOf(ctx, match.opponent2);

    const fields = diffFields(roundOneFields(entry, seedOf), storedFields(match));
    if (Object.keys(fields).length > 0) plan.roundOneWrites.push({ matchId: match.id, fields });

    const nowBye = hasBye(entry.opponent1, entry.opponent2);
    if (nowBye !== hasBye(stored1, stored2)) plan.byeChanges.push({ match, nowBye });

    const oldProduct = productOf(stored1, stored2);
    const newProduct = productOf(entry.opponent1, entry.opponent2);
    if (sameOccupant(oldProduct, newProduct)) continue;

    const consequence = planRoundTwoLanding(ctx, match, oldProduct, newProduct, roundTwoWorking);
    if (consequence) plan.consequences.push(consequence);
  }

  for (const state of roundTwoWorking.values()) {
    const write = roundTwoWrite(state);
    if (write) plan.roundTwoWrites.push(write);
  }

  return plan;
}
