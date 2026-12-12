import { BracketsManager } from 'brackets-manager';

import { matchUpdateQueue } from './MatchUpdateQueue';
import { adminCompleteByeMatch } from './services/BracketAdmin/byeCompletion';
import { editMatchTeams } from './services/BracketAdmin/editTeams/apply';
import {
  checkEditTeamsEligibility,
  getEditTeamsOptions,
} from './services/BracketAdmin/editTeams/options';
import { previewEditMatchTeams } from './services/BracketAdmin/editTeams/preview';
import type { EditMatchTeamsParams } from './services/BracketAdmin/editTeams/types';
import { isLosersByeMatch } from './services/BracketAdmin/eligibility';
import { adminToggleByeReady } from './services/BracketAdmin/lifecycle';
import { applyLoserBracketRearrange } from './services/BracketAdmin/rearrange/apply';
import { loadRearrangeBoard } from './services/BracketAdmin/rearrange/board';
import type { SlotAssignment } from './services/BracketAdmin/rearrange/types';
import type { SwapLoserSlotsParams } from './services/BracketAdmin/swap';
import {
  adminSwapLoserBracketSlots,
  checkLoserSwapEligibility,
} from './services/BracketAdmin/swap';
import { BracketCreationService } from './services/BracketCreationService';
import { BracketNormalizationService } from './services/BracketNormalizationService';
import type { BracketRepairSummary } from './services/BracketRepairService';
import { BracketRepairService } from './services/BracketRepairService';
import { BracketSeedingService } from './services/BracketSeedingService';
import { BracketStandingsService } from './services/BracketStandingsService';
import { BracketUpdateService } from './services/BracketUpdateService';
import { SupabaseSqlStorage } from './SupabaseSqlStorage';
import type {
  CreateBracketOptions,
  UpdateMatchOptions,
  UpdateSeedingOptions,
} from './types/BracketServiceTypes';

/**
 * Facade for bracket management operations
 *
 * This service delegates to specialized services while maintaining backward compatibility.
 * All operations use brackets-manager.js with SQL Storage and automatically persist to database.
 *
 * Uses SQL tables: stage, group, round, match, match_game, participant
 *
 * @example
 * // Create a new bracket
 * await bracketManagerService.createBracket({
 *   bracketId: 'playoff-2024',
 *   format: 'double_elimination',
 *   teams: [{ id: '1', name: 'Team A', seed: 1 }, ...],
 * });
 *
 * @example
 * // Update a match result
 * await bracketManagerService.updateMatch({
 *   matchId: 42,
 *   scores: {
 *     opponent1: { score: 21, result: 'win' },
 *     opponent2: { score: 19, result: 'loss' },
 *   },
 * });
 */
export class BracketManagerService {
  private storage: SupabaseSqlStorage;
  private manager: BracketsManager;
  private normalizationService: BracketNormalizationService;
  private standingsService: BracketStandingsService;
  private seedingService: BracketSeedingService;
  private creationService: BracketCreationService;
  private updateService: BracketUpdateService;
  private repairService: BracketRepairService;

  constructor() {
    this.storage = new SupabaseSqlStorage();
    // Enable verbose logging for brackets-manager operations
    const VERBOSE = true;
    this.manager = new BracketsManager(this.storage, VERBOSE);
    this.normalizationService = new BracketNormalizationService(this.storage);
    this.standingsService = new BracketStandingsService(this.storage);
    this.seedingService = new BracketSeedingService(this.storage, this.manager);
    this.creationService = new BracketCreationService(this.storage, this.manager);
    this.updateService = new BracketUpdateService(
      this.storage,
      this.manager,
      this.normalizationService
    );
    this.repairService = new BracketRepairService(
      this.storage,
      this.manager,
      this.normalizationService
    );
  }

  /**
   * Admin-only: run a single explicit repair pass over a bracket.
   *
   * Consolidates the normalization/propagation machinery (losers-round slot
   * fixes, grand-final population, stuck-winner propagation, losers-bracket
   * feeder-marker restoration, readying fully populated matches) into one
   * gated action for older/corrupted brackets,
   * then re-evaluates bracket completion. Returns an auditable summary of
   * what changed.
   *
   * @param bracketId - Bracket ID (stage.tournament_id) to repair
   *
   * @throws {NotFoundError} If the bracket has no stages
   * @throws {DatabaseError} If any repair write fails
   *
   * @example
   * const summary = await bracketManagerService.repairBracket('bracket-uuid');
   * // { stagesRepaired: 1, matchesChanged: 2, statusesNormalized: 1, bracketMarkedCompleted: false }
   */
  repairBracket(bracketId: string): Promise<BracketRepairSummary> {
    return this.repairService.repairBracket(bracketId);
  }

  /**
   * Create a new bracket using brackets-manager with SQL storage
   *
   * Calculates required bracket size (next power of 2), sorts teams by seed,
   * creates seeding array with BYE slots, and automatically handles BYE propagation.
   *
   * @param options - Bracket creation options
   * @param options.bracketId - Unique identifier for the bracket (stored in stage.tournament_id)
   * @param options.format - Tournament format ('single_elimination' or 'double_elimination')
   * @param options.teams - Array of teams with id, name, and seed (sorted by seed ascending)
   * @param options.grandFinalType - Grand final type for double elimination ('simple' or 'double')
   *
   * @returns Promise that resolves when bracket is created
   *
   * @throws {Error} If participant insertion fails or bracket creation fails
   *
   * @example
   * await bracketManagerService.createBracket({
   *   bracketId: 'playoffs-2024-division-a',
   *   format: 'double_elimination',
   *   teams: [
   *     { id: 'team-1', name: 'Thunder', seed: 1 },
   *     { id: 'team-2', name: 'Lightning', seed: 2 },
   *     { id: 'team-3', name: 'Storm', seed: 3 },
   *     { id: 'team-4', name: 'Cyclone', seed: 4 },
   *   ],
   *   grandFinalType: 'simple',
   * });
   */
  createBracket(options: CreateBracketOptions): Promise<void> {
    return this.creationService.createBracket(options);
  }

  /**
   * Update a match result using brackets-manager with SQL storage.
   *
   * The library's own state machine performs the score write, winner/loser
   * propagation, BYE resolution, and archival. Updates are serialized via
   * matchUpdateQueue; errors are thrown loudly (no automatic repair — see
   * repairBracket for the explicit admin action). A same-winner correction on
   * an Archived or Completed match is written directly to the score/result
   * columns (the match is not re-propagated); a winner flip still goes through
   * the library, temporarily unlocking Archived to Completed first, and is
   * refused when later rounds have already been played. With a double grand
   * final, the unneeded reset match is archived when the first grand-final
   * match is decisive. Bracket completion is re-evaluated after every update.
   *
   * @param options - Match update options
   * @param options.matchId - Match ID in the brackets-manager database
   * @param options.scores - Score data for both opponents
   * @param options.scores.opponent1 - Score and result for opponent 1
   * @param options.scores.opponent2 - Score and result for opponent 2
   *
   * @returns Promise that resolves when the match is updated and winners propagated
   *
   * @throws {ValidationError} For one-sided matches (BYE/TBD) — not scoreable here
   * @throws {BusinessLogicError} If the library refuses the update or a write fails
   *
   * @example
   * await bracketManagerService.updateMatch({
   *   matchId: 42,
   *   scores: {
   *     opponent1: { score: 21, result: 'win' },
   *     opponent2: { score: 19, result: 'loss' },
   *   },
   * });
   *
   * @remarks
   * Both win and loss must be explicitly set for proper loser propagation in double elimination.
   */
  updateMatch(options: UpdateMatchOptions): Promise<void> {
    return this.updateService.updateMatch(options);
  }

  /**
   * Update the seeding of an existing bracket stage
   *
   * Gets stage ID, sorts teams by seed, calculates bracket size and BYEs needed,
   * creates seeding array in seed order, and updates stage seeding and participant positions.
   *
   * @param options - Seeding update options
   * @param options.bracketId - Bracket ID to update
   * @param options.newSeeding - New seeding array with id, name, and seed for each team
   * @param options.keepSameSize - If true, maintains current bracket size
   *
   * @returns Promise that resolves when seeding is updated
   *
   * @throws {Error} If no stage found for bracket
   * @throws {Error} If changes would affect existing match results
   * @throws {Error} If seeding update fails
   *
   * @example
   * await bracketManagerService.updateSeeding({
   *   bracketId: 'playoffs-2024',
   *   newSeeding: [
   *     { id: 'team-1', name: 'Thunder', seed: 1 },
   *     { id: 'team-2', name: 'Lightning', seed: 2 },
   *   ],
   *   keepSameSize: false,
   * });
   *
   * @remarks
   * Only allowed if changes don't impact existing match results.
   */
  updateSeeding(options: UpdateSeedingOptions): Promise<void> {
    return this.seedingService.updateSeeding(options);
  }

  /**
   * Calculate and store final standings for a completed bracket
   *
   * Gets all stages for bracket, calls manager.get.finalStandings(), maps participant IDs
   * to team IDs, and upserts final standings to playoff_team_records table.
   *
   * @param bracketId - Bracket ID to calculate standings for
   *
   * @returns Promise that resolves when standings are calculated and stored
   *
   * @throws {Error} If database upsert fails
   * @throws {Error} If final standings calculation fails
   *
   * @example
   * await bracketManagerService.calculateFinalStandings('playoffs-2024');
   *
   * @remarks
   * - Returns early with warning if no stages found
   * - Returns early with error log if no participants found
   * - Uses upsert with conflict resolution on team_id, bracket_id
   */
  calculateFinalStandings(
    bracketId: string
  ): ReturnType<typeof this.standingsService.calculateFinalStandings> {
    return this.standingsService.calculateFinalStandings(bracketId);
  }

  /**
   * Check if a match is eligible for BYE status toggle
   *
   * Checks if match is in Losers Bracket (group number === 2), has exactly one real team
   * (other slot is null or BYE), and is not Archived (5). Locked (0) and Waiting (1)
   * unlock to Ready, Ready (2) and Running (3) revert to Waiting, Completed (4) reopens.
   *
   * @param matchId - Match ID to check
   *
   * @returns Promise resolving to eligibility result
   * @returns result.ok - Whether match is eligible for BYE toggle
   * @returns result.reason - Reason if not eligible
   * @returns result.meta - Match metadata including status, opponents, and bracket info
   *
   * @example
   * const result = await bracketManagerService.checkByeEligibility(42);
   * if (result.ok) {
   *   console.log('Match is eligible for BYE toggle');
   * } else {
   *   console.log('Not eligible:', result.reason);
   * }
   */
  checkByeEligibility(matchId: number) {
    return isLosersByeMatch({ storage: this.storage }, matchId);
  }

  /**
   * Admin-only: Toggle BYE match status between Waiting, Ready, and Completed
   *
   * Supports reopening completed matches with downstream cascade clearing.
   *
   * For reopening completed matches (status 4, makeReady = false):
   * - If clearDownstream = false, checks if downstream matches populated and throws if they are
   * - If clearDownstream = true, nullifies all downstream matches
   * - Clears current match results and sets status to 2 (Ready)
   *
   * For normal toggle to Ready (makeReady = true):
   * - Validates eligibility via isLosersByeMatch()
   * - Sets status to 2 (Ready)
   *
   * For normal revert to Waiting (makeReady = false):
   * - Validates status is not >= 4
   * - Sets status to 1 (Waiting)
   *
   * @param matchId - Match ID in the brackets-manager database
   * @param makeReady - If true, set to Ready (2). If false, revert to Waiting (1) or reopen from Completed (4)
   * @param clearDownstream - If true, clear downstream matches when reopening completed match (default: false)
   *
   * @returns Promise resolving to status update result
   * @returns result.matchId - The match ID that was updated
   * @returns result.status - New status code
   * @returns result.statusName - Human-readable status name
   * @returns result.message - Success message
   *
   * @throws {Error} If cannot set to Ready due to eligibility check failure
   * @throws {Error} If cannot reopen completed match with downstream populated (when clearDownstream = false)
   * @throws {Error} If match data unavailable
   * @throws {Error} If cannot revert due to invalid status
   * @throws {Error} If toggle operation fails
   *
   * @example
   * // Toggle match to Ready status
   * const result = await bracketManagerService.adminToggleByeReady(42, true);
   * console.log(result.message); // "Match 42 set to Ready"
   *
   * @example
   * // Reopen completed match and clear downstream
   * const result = await bracketManagerService.adminToggleByeReady(42, false, true);
   * console.log(result.message); // "Match 42 reopened to Ready (downstream cleared)"
   */
  adminToggleByeReady(matchId: number, makeReady: boolean, clearDownstream = false) {
    return adminToggleByeReady({ storage: this.storage }, matchId, makeReady, clearDownstream);
  }

  /**
   * Admin-only: complete a one-sided (BYE-side) match by advancing its sole
   * real participant. Legacy-bracket tool — new brackets resolve BYEs
   * automatically inside brackets-manager.
   *
   * @param matchId - Match ID in the brackets-manager database
   * @param score - Score to record for the advancing team (default 0)
   *
   * @throws {ValidationError} If the match has zero or two real teams
   * @throws {BusinessLogicError} If the match is archived or the next-round slot is occupied
   *
   * @example
   * await bracketManagerService.adminCompleteByeMatch(42, 21);
   */
  adminCompleteByeMatch(matchId: number, score = 0) {
    return adminCompleteByeMatch({ storage: this.storage }, matchId, score);
  }

  /**
   * Admin-only: change who plays in an unplayed winners-bracket round 1
   * match — a team, a BYE (the other team walks over), or a team from another
   * unplayed round 1 match (the two trade places). Round 2 and, in double
   * elimination, the losers bracket are updated to match.
   *
   * Use case: fixing a seeding decision after the bracket has started. Refuses
   * any other match, a match being played or already played, a team playing
   * somewhere it can't leave, a change reaching a played match, and a screen
   * opened before the bracket changed (the expected ids). Serialized through
   * matchUpdateQueue so it cannot interleave with score saves.
   *
   * @throws {ValidationError} For a match outside winners round 1 or an invalid pick
   * @throws {BusinessLogicError} If the match or a knock-on match can't change,
   *   a team can't move, the screen is stale, or a write reached no row
   *
   * @example
   * await bracketManagerService.editMatchParticipants({
   *   matchId: 42,
   *   opponent1: { kind: 'team', teamId: 'team-uuid-a' },
   *   opponent2: { kind: 'team', teamId: 'team-uuid-b' },
   *   expectedOpponent1Id: 7,
   *   expectedOpponent2Id: 9,
   * });
   */
  editMatchParticipants(params: EditMatchTeamsParams) {
    return matchUpdateQueue.enqueue(() => editMatchTeams({ storage: this.storage }, params));
  }

  /**
   * Can Edit teams change this match, and if not, why not (plain language).
   * Read-only; drives whether the Edit teams button is enabled.
   */
  checkEditTeamsEligibility(matchId: number) {
    return checkEditTeamsEligibility({ storage: this.storage }, matchId);
  }

  /**
   * Everything the Edit teams screen needs: the match's two sides, every
   * league team grouped by how it can be picked, and the concurrency token
   * the save sends back. Read-only.
   */
  getEditTeamsOptions(matchId: number) {
    return getEditTeamsOptions({ storage: this.storage }, matchId);
  }

  /**
   * What saving an Edit teams change would do — the same checks and plan as
   * the save, with nothing written. A refused edit returns its reason.
   */
  previewEditMatchTeams(params: EditMatchTeamsParams) {
    return previewEditMatchTeams({ storage: this.storage }, params);
  }

  /**
   * Check whether a losers-bracket match can take part in a same-round team swap,
   * and list the movable teams and the sibling slots they could trade with.
   *
   * Requires a double-elimination stage, group number 2 (losers bracket), every
   * slot of the match resolved (a real team or a stored BYE), and the match not
   * played/archived. Never throws — the UI shows or hides the swap action off
   * this result.
   *
   * @param matchId - Match ID to check
   *
   * @example
   * const result = await bracketManagerService.checkLoserSwapEligibility(42);
   * if (result.ok) console.log(result.candidates);
   */
  checkLoserSwapEligibility(matchId: number) {
    return checkLoserSwapEligibility({ storage: this.storage }, matchId);
  }

  /**
   * Admin-only: swap two opponent slots between two losers-bracket matches in
   * the same round — for leagues that hand-seed the losers bracket differently
   * than the library's automatic pairing.
   *
   * Moves each occupant (team id or BYE sentinel) while every slot keeps its
   * own feeder-position marker, and recomputes walkover state: a team newly
   * facing a BYE advances
   * automatically; a team pulled off a BYE has its automatic advancement undone.
   * Serialized through matchUpdateQueue so it cannot interleave with score saves.
   *
   * @throws {ValidationError} For wrong bracket type/group, cross-round swaps,
   *   TBD slots, or swaps that would create a match with two BYEs
   * @throws {BusinessLogicError} If a match was played/archived or a downstream
   *   match already built on the advancement being undone
   *
   * @example
   * await bracketManagerService.adminSwapLoserBracketSlots({
   *   sourceMatchId: 42, sourceSide: 'opponent1',
   *   targetMatchId: 43, targetSide: 'opponent1',
   * });
   */
  adminSwapLoserBracketSlots(params: SwapLoserSlotsParams) {
    return matchUpdateQueue.enqueue(() =>
      adminSwapLoserBracketSlots({ storage: this.storage }, params)
    );
  }

  /**
   * Load the "Rearrange Teams" board for a bracket's losers bracket: every
   * match classified as rearrangeable or locked (with a plain-language
   * reason), every slot classified as movable team / BYE destination /
   * automatically-filled, and the snapshot the pure simulation runs against.
   *
   * Read-only — the UI calls simulateRearrange on the returned snapshot for
   * live validation as the admin drags teams around.
   *
   * @throws {NotFoundError} If the bracket has no stage
   * @throws {ValidationError} If the bracket is not double elimination
   *
   * @example
   * const board = await bracketManagerService.getLoserRearrangeBoard('bracket-uuid');
   */
  getLoserRearrangeBoard(bracketId: string) {
    return loadRearrangeBoard({ storage: this.storage }, bracketId);
  }

  /**
   * Admin-only: apply a whole losers-bracket rearrangement in one batch — any
   * round, BYE spots included. The desired occupancy of every movable spot is
   * validated and simulated against a fresh read (walkovers recomputed, BYEs
   * passed on, stale automatic advancements undone), then written match by
   * match. Refused outright when it would touch a match that has really been
   * played. Serialized through matchUpdateQueue so it cannot interleave with
   * score saves.
   *
   * Pass the occupancy the screen was LOADED with as expectedBaseline: it is
   * the optimistic-concurrency token, and the save is refused if another
   * admin rearranged the bracket in the meantime — even a permutation that
   * keeps the same movable spots and teams. Omitting it skips that check
   * (last write wins).
   *
   * @throws {BusinessLogicError} When the arrangement is invalid, the bracket
   *   changed since the board was loaded, or a played match would be affected
   *
   * @example
   * await bracketManagerService.applyLoserBracketRearrange('bracket-uuid', [
   *   { matchId: 42, side: 'opponent1', participantId: 7 },
   *   { matchId: 43, side: 'opponent2', participantId: null }, // leave as BYE
   * ], boardBaseline);
   */
  applyLoserBracketRearrange(
    bracketId: string,
    assignments: SlotAssignment[],
    expectedBaseline?: SlotAssignment[]
  ) {
    return matchUpdateQueue.enqueue(() =>
      applyLoserBracketRearrange(
        { storage: this.storage },
        bracketId,
        assignments,
        expectedBaseline
      )
    );
  }
}

// Export singleton instance
export const bracketManagerService = new BracketManagerService();
