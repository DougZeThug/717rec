// Deep imports (not the barrel): the renderer hook's test suite mocks
// '@/services/brackets/viewer', and these decorations must stay real there.
import { isByeSlot } from '@/services/brackets/manager/SupabaseSqlStorage/matchTransforms';
import { buildSlotHints } from '@/services/brackets/viewer/MatchLabelCalculator';
import type {
  BracketGroupRow,
  BracketRoundRow,
  ViewerMatch,
  ViewerParticipant,
} from '@/services/brackets/viewer/types';

import { FINAL_GROUP_NUMBER, hasStoredResult } from './bracketCompleteness';

export const SEED_BADGE_CLASS = 'seed-badge';

export interface BracketDecorationData {
  matches: ViewerMatch[];
  groups?: BracketGroupRow[];
  rounds?: BracketRoundRow[];
  participants: ViewerParticipant[];
  stageType?: string;
  /** The bracket is completed. */
  isFinished?: boolean;
}

/** Map participant id -> stored seed. Legacy bracket paths carry no
 * positions, which yields an empty map and turns badge injection into a no-op. */
export function buildParticipantSeedMap(participants?: ViewerParticipant[]): Map<number, number> {
  const seeds = new Map<number, number>();
  for (const participant of participants ?? []) {
    if (participant.position != null) seeds.set(participant.id, participant.position);
  }
  return seeds;
}

/**
 * Take the participant logos out of the accessibility tree.
 *
 * brackets-viewer builds the `<img>` elements itself from the URLs we hand it,
 * and its API has no place for alt text, so a bracket shipped 48 unnamed images
 * — an axe `image-alt` failure on every playoff page. The team's name is
 * rendered right beside each logo, so the image says nothing new: marking them
 * decorative is both correct and what a screen reader wants.
 *
 * Deliberately separate from `decorateBracketDom`, which returns early for a
 * dataset without groups or rounds. Legacy and JSONB brackets arrive that way,
 * and their logos need naming just as much. Idempotent: it runs on every pass.
 */
export function hideParticipantImagesFromA11y(container: HTMLElement): void {
  container.querySelectorAll('img').forEach((img) => {
    img.setAttribute('alt', '');
    img.setAttribute('aria-hidden', 'true');
  });
}

/**
 * Decorate an already-rendered bracket with flow hints ("Winner of WB 1.1")
 * on TBD slots, "Bye" on slots nobody will fill, persistent "#N" seed badges
 * on filled slots, and a plain tooltip on each match tag.
 *
 * DOM work on top of brackets-viewer's output — the library itself receives
 * unmodified data. Idempotent (safe to run repeatedly on the
 * same DOM) and a graceful no-op when the dataset lacks groups/rounds.
 */
export function decorateBracketDom(container: HTMLElement, data: BracketDecorationData): void {
  const { matches, groups, rounds, participants, stageType, isFinished = false } = data;
  if (!matches?.length || !groups?.length || !rounds?.length) return;

  const slotHints = buildSlotHints(matches, groups, rounds, stageType);
  const seedMap = buildParticipantSeedMap(participants);
  const matchesById = new Map(matches.map((m) => [String(m.id), m]));
  const resetRoundIds = findResetRoundIds(groups, rounds);

  container.querySelectorAll<HTMLElement>('.match[data-match-id]').forEach((matchEl) => {
    const matchId = matchEl.getAttribute('data-match-id');
    const match = matchId ? matchesById.get(matchId) : undefined;
    if (!match || !matchId) return;
    const isOver = match.status === 'completed' || match.status === 'archived';
    const byes = {
      opponent1: isByeSlot(match.opponent1, match.opponent2, isOver),
      opponent2: isByeSlot(match.opponent2, match.opponent1, isOver),
    };

    // The library reads the status as a number and we store a word, so its own
    // tooltip is always "Unknown status".
    matchEl.querySelector<HTMLElement>('.opponents > span[title]')?.setAttribute(
      'title',
      matchTagTitle(match, {
        isBye: byes.opponent1 || byes.opponent2,
        isUnneededReset: isFinished && resetRoundIds.has(match.round_id),
      })
    );

    // brackets-viewer renders slots in [opponent1, opponent2] document order.
    matchEl.querySelectorAll<HTMLElement>('.participant').forEach((slotEl, index) => {
      if (index > 1) return;
      const side = index === 0 ? ('opponent1' as const) : ('opponent2' as const);
      const nameEl = slotEl.querySelector<HTMLElement>('.name');
      if (!nameEl) return;

      if (byes.opponent1 || byes.opponent2) clearResult(slotEl);
      if (byes[side]) {
        nameEl.classList.add('hint');
        nameEl.textContent = 'Bye';
        return;
      }

      if (slotEl.hasAttribute('data-participant-id')) {
        applySeedBadge(nameEl, slotEl, match[side], seedMap);
      } else {
        applyFlowHint(nameEl, slotEl, slotHints.get(matchId)?.[side]);
      }
    });
  });
}

/** The grand final's second round: played only if the losers bracket team wins the first. */
function findResetRoundIds(groups: BracketGroupRow[], rounds: BracketRoundRow[]): Set<number> {
  const finalGroupIds = new Set(
    groups.filter((group) => group.number === FINAL_GROUP_NUMBER).map((group) => group.id)
  );
  return new Set(
    rounds
      .filter((round) => finalGroupIds.has(round.group_id) && round.number > 1)
      .map((round) => round.id)
  );
}

/** The tooltip on a match tag ("WB 1.1"). */
function matchTagTitle(
  match: ViewerMatch,
  { isBye, isUnneededReset }: { isBye: boolean; isUnneededReset: boolean }
): string {
  if (isBye) return 'Bye';
  if (hasStoredResult(match)) return 'Final';
  return isUnneededReset ? 'Not needed' : 'Not played yet';
}

/** A bye is not a win: no "W", no score and no winner's colour on either row. */
function clearResult(slotEl: HTMLElement): void {
  slotEl.classList.remove('win', 'loss');
  slotEl.querySelector('.result')?.replaceChildren();
}

function applySeedBadge(
  nameEl: HTMLElement,
  slotEl: HTMLElement,
  opponent: ViewerMatch['opponent1'],
  seedMap: Map<number, number>
): void {
  // Slots whose data carries a position (Winners R1) already received the
  // library's native "#N " span — adding ours would double-badge them.
  if (opponent?.position !== undefined) return;
  if (nameEl.querySelector(`.${SEED_BADGE_CLASS}`)) return;

  const seed = seedMap.get(Number(slotEl.getAttribute('data-participant-id')));
  if (seed === undefined) return;

  const badge = document.createElement('span');
  badge.className = SEED_BADGE_CLASS;
  badge.textContent = `#${seed} `;
  nameEl.prepend(badge);
}

function applyFlowHint(nameEl: HTMLElement, slotEl: HTMLElement, hint: string | undefined): void {
  if (!hint) return;
  if (slotEl.classList.contains('bye') || nameEl.classList.contains('bye')) return;
  if (nameEl.classList.contains('hint')) return;
  if (nameEl.textContent?.trim()) return;

  // The library's own hint class, so existing --hint-color theming applies.
  nameEl.classList.add('hint');
  nameEl.title = hint;
  nameEl.textContent = hint;
}
