import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

vi.mock('@/services/brackets/viewer', () => ({
  BracketsViewerAdapter: {
    transformFromSql: vi.fn(),
  },
}));

vi.mock('@/utils/logger', () => ({
  bracketLog: vi.fn(),
  errorLog: vi.fn(),
  warnLog: vi.fn(),
}));

// ─── Import after mocks ───────────────────────────────────────────────────────

import type { ViewerDataWithMapping, ViewerMatch } from '@/services/brackets/viewer';
import { BracketsViewerAdapter } from '@/services/brackets/viewer';
import type { PlayoffBracket } from '@/types/playoffTypes';
import { bracketLog, errorLog, warnLog } from '@/utils/logger';

import type { BracketsViewerMatchClick } from '../useBracketsViewerRenderer';
import { useBracketsViewerRenderer } from '../useBracketsViewerRenderer';

const mockedAdapter = vi.mocked(BracketsViewerAdapter);

// ─── document.fonts stub (jsdom does not implement FontFaceSet) ──────────────

let fontsReady: Promise<unknown> = Promise.resolve();

beforeAll(() => {
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    get: () => ({ ready: fontsReady }),
  });
});

// ─── window.bracketsViewer stub ───────────────────────────────────────────────

const renderMock = vi.fn();
const setParticipantImagesMock = vi.fn();

// ─── Fixtures ────────────────────────────────────────────────────────────────

type Opponent = NonNullable<ViewerMatch['opponent1']>;

const makeOpponent = (id: number | null, extra: Partial<Opponent> = {}): Opponent => ({
  id,
  source_node_id: 'src',
  ...extra,
});

const makeMatch = (
  id: number,
  opponent1: ViewerMatch['opponent1'],
  opponent2: ViewerMatch['opponent2'],
  overrides: Partial<ViewerMatch> = {}
): ViewerMatch => ({
  id,
  stage_id: 1,
  group_id: 1,
  round_id: 1,
  number: 1,
  status: 'ready',
  opponent1,
  opponent2,
  ...overrides,
});

const makeParticipant = (id: number, name: string, image?: string) => ({
  id,
  tournament_id: 0,
  name,
  ...(image ? { image } : {}),
});

/** A small 4-team bracket: two semifinals feeding a final. */
const makeResult = (
  overrides: Partial<ViewerDataWithMapping['data']> = {}
): ViewerDataWithMapping => ({
  data: {
    stages: [
      {
        id: 1,
        tournament_id: 0,
        name: 'Playoffs',
        type: 'single_elimination',
        number: 1,
        settings: {},
      },
    ],
    groups: [{ id: 1, stage_id: 1, number: 1 }],
    rounds: [
      { id: 1, stage_id: 1, group_id: 1, number: 1 },
      { id: 2, stage_id: 1, group_id: 1, number: 2 },
    ],
    matches: [
      makeMatch(1, makeOpponent(1), makeOpponent(2)),
      makeMatch(2, makeOpponent(3), makeOpponent(4)),
      // Final: participants not yet determined (TBD)
      makeMatch(3, makeOpponent(null), makeOpponent(null), { round_id: 2, status: 'locked' }),
    ],
    matchGames: [],
    participants: [
      makeParticipant(1, 'Team A'),
      makeParticipant(2, 'Team B'),
      makeParticipant(3, 'Team C'),
      makeParticipant(4, 'Team D'),
    ],
    ...overrides,
  },
  getPlayoffMatchId: vi.fn(),
});

const makeBracket = (overrides: Partial<PlayoffBracket> = {}): PlayoffBracket =>
  ({
    id: 'bracket-1',
    name: 'Championship',
    format: 'single_elimination',
    state: 'in_progress',
    uses_brackets_manager: true,
    ...overrides,
  }) as PlayoffBracket;

// ─── Test harness ────────────────────────────────────────────────────────────

let container: HTMLDivElement;
let containerRef: { current: HTMLDivElement | null };
const onMatchClicked = vi.fn();

interface HookProps {
  bracket: ReturnType<typeof makeBracket>;
  isScriptReady?: boolean;
  refreshKey?: string | number;
  onMatchClicked?: (match: BracketsViewerMatchClick) => void;
  drawIncomplete?: boolean;
}

const renderRenderer = (initial: HookProps) =>
  renderHook(
    ({
      bracket,
      isScriptReady = true,
      refreshKey = '0:initial',
      onMatchClicked: clickHandler = onMatchClicked,
      drawIncomplete,
    }: HookProps) =>
      useBracketsViewerRenderer({
        bracket,
        containerRef,
        containerId: 'test-container',
        isScriptReady,
        refreshKey,
        onMatchClicked: clickHandler,
        drawIncomplete,
      }),
    { initialProps: initial }
  );

// Flush the microtask chain of the async render (fonts.ready -> transform ->
// render). Fake timers do not fake Promises, so plain awaits drain them.
const flushAsync = async () => {
  await act(async () => {
    for (let i = 0; i < 8; i++) {
      await Promise.resolve();
    }
  });
};

/** Append a brackets-viewer-shaped match skeleton to the test container. */
const appendMatchDom = (
  matchId: number | string,
  slots: Array<{ participantId?: number; name?: string }>
): HTMLElement => {
  const match = document.createElement('div');
  match.className = 'match';
  match.setAttribute('data-match-id', String(matchId));
  for (const slot of slots) {
    const participant = document.createElement('div');
    participant.className = 'participant';
    if (slot.participantId !== undefined) {
      participant.setAttribute('data-participant-id', String(slot.participantId));
    }
    const name = document.createElement('div');
    name.className = 'name';
    if (slot.name) name.textContent = slot.name;
    participant.appendChild(name);
    match.appendChild(participant);
  }
  container.appendChild(match);
  return match;
};

beforeEach(() => {
  // resetAllMocks (not clearAllMocks) so mockImplementations from previous
  // tests (e.g. a throwing render) do not leak forward.
  vi.resetAllMocks();
  fontsReady = Promise.resolve();
  container = document.createElement('div');
  container.id = 'test-container';
  document.body.appendChild(container);
  containerRef = { current: container };
  (window as unknown as { bracketsViewer: unknown }).bracketsViewer = {
    render: renderMock,
    setParticipantImages: setParticipantImagesMock,
  };
  mockedAdapter.transformFromSql.mockResolvedValue(makeResult());
});

afterEach(() => {
  vi.useRealTimers();
  container.remove();
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('useBracketsViewerRenderer', () => {
  describe('data transformation routing', () => {
    it('uses the SQL transform for brackets-manager brackets', async () => {
      const { result } = renderRenderer({ bracket: makeBracket() });

      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      expect(mockedAdapter.transformFromSql).toHaveBeenCalledWith('bracket-1');
    });
  });

  describe('render invocation', () => {
    it('passes the full normalized dataset (including groups and rounds) to bracketsViewer.render', async () => {
      const transformed = makeResult();
      mockedAdapter.transformFromSql.mockResolvedValue(transformed);
      const { result } = renderRenderer({ bracket: makeBracket() });

      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      expect(renderMock).toHaveBeenCalledTimes(1);
      const [viewerData, config] = renderMock.mock.calls[0];
      expect(viewerData).toEqual({
        stages: transformed.data.stages,
        groups: transformed.data.groups,
        rounds: transformed.data.rounds,
        matches: transformed.data.matches,
        matchGames: transformed.data.matchGames,
        participants: transformed.data.participants,
      });
      expect(config).toMatchObject({
        selector: '#test-container',
        clear: true,
        participantOriginPlacement: 'before',
        separatedChildCountLabel: true,
        showSlotsOrigin: true,
        showLowerBracketSlotsOrigin: true,
        highlightParticipantOnHover: true,
      });
      // A stable wrapper, so it must forward to the handler it was given.
      const match = { id: 1 };
      config.onMatchClick(match);
      expect(onMatchClicked).toHaveBeenCalledWith(match);
      expect(typeof config.customRoundName).toBe('function');
    });

    it('dispatches a window resize event after a successful render', async () => {
      const resizeListener = vi.fn();
      window.addEventListener('resize', resizeListener);

      const { result } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      expect(resizeListener).toHaveBeenCalled();
      window.removeEventListener('resize', resizeListener);
    });
  });

  describe('guard conditions', () => {
    it('does nothing when the script is not ready', async () => {
      renderRenderer({ bracket: makeBracket(), isScriptReady: false });
      await flushAsync();

      expect(mockedAdapter.transformFromSql).not.toHaveBeenCalled();
      expect(renderMock).not.toHaveBeenCalled();
    });

    it('does nothing when the container ref is empty', async () => {
      containerRef = { current: null };
      renderRenderer({ bracket: makeBracket() });
      await flushAsync();

      expect(mockedAdapter.transformFromSql).not.toHaveBeenCalled();
      expect(renderMock).not.toHaveBeenCalled();
    });

    it('does nothing when the bracket has no id', async () => {
      renderRenderer({ bracket: makeBracket({ id: '' }) });
      await flushAsync();

      expect(mockedAdapter.transformFromSql).not.toHaveBeenCalled();
      expect(renderMock).not.toHaveBeenCalled();
    });

    it('skips rendering when the transform returns no matches', async () => {
      mockedAdapter.transformFromSql.mockResolvedValue(makeResult({ matches: [] }));
      const { result } = renderRenderer({ bracket: makeBracket() });
      await flushAsync();

      expect(warnLog).toHaveBeenCalledWith('Skipping render: matches or stages not ready');
      expect(renderMock).not.toHaveBeenCalled();
      expect(result.current.isInitialized).toBe(false);
      expect(result.current.error).toBeNull();
    });

    it('skips rendering when the transform returns no stages', async () => {
      mockedAdapter.transformFromSql.mockResolvedValue(makeResult({ stages: [] }));
      renderRenderer({ bracket: makeBracket() });
      await flushAsync();

      expect(warnLog).toHaveBeenCalledWith('Skipping render: matches or stages not ready');
      expect(renderMock).not.toHaveBeenCalled();
    });
  });

  describe('participant images', () => {
    it('forwards only participants that have an image', async () => {
      mockedAdapter.transformFromSql.mockResolvedValue(
        makeResult({
          participants: [
            makeParticipant(1, 'Team A', 'https://cdn/a.png'),
            makeParticipant(2, 'Team B'),
            makeParticipant(3, 'Team C', 'https://cdn/c.png'),
          ],
        })
      );
      const { result } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      expect(setParticipantImagesMock).toHaveBeenCalledWith([
        { participantId: 1, imageUrl: 'https://cdn/a.png' },
        { participantId: 3, imageUrl: 'https://cdn/c.png' },
      ]);
    });

    it('does not call setParticipantImages when no participant has an image', async () => {
      const { result } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      expect(setParticipantImagesMock).not.toHaveBeenCalled();
    });

    it('still renders when setParticipantImages is not provided by the viewer', async () => {
      (window as unknown as { bracketsViewer: unknown }).bracketsViewer = {
        render: renderMock,
      };
      const { result } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      expect(renderMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('fingerprint deduplication and late-round updates', () => {
    it('skips a re-render when the data is identical', async () => {
      const transformed = makeResult();
      mockedAdapter.transformFromSql.mockResolvedValue(transformed);
      const { result, rerender } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      // New bracket object identity with the same data re-runs the effect
      rerender({ bracket: makeBracket() });
      await flushAsync();

      expect(renderMock).toHaveBeenCalledTimes(1);
      expect(bracketLog).toHaveBeenCalledWith('No-op: identical fingerprint, skipping render');
    });

    it('sends a click to the latest onMatchClicked after a no-op re-render', async () => {
      // The library keeps the handler it was given at render() and the no-op
      // path never calls render() again, so the handler it holds must read the
      // current one rather than the one from the first render.
      const libraryHandlers: Array<(m: BracketsViewerMatchClick) => void> = [];
      renderMock.mockImplementation((_data, config) => {
        libraryHandlers.push(config.onMatchClick);
      });
      mockedAdapter.transformFromSql.mockResolvedValue(makeResult());

      const handlerV1 = vi.fn();
      const handlerV2 = vi.fn();
      const { result, rerender } = renderRenderer({
        bracket: makeBracket(),
        onMatchClicked: handlerV1,
      });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      // Same data, new handler: what happens when the admin profile resolves.
      rerender({ bracket: makeBracket(), onMatchClicked: handlerV2 });
      await flushAsync();
      expect(renderMock).toHaveBeenCalledTimes(1);

      libraryHandlers[0]({ id: 1 });

      expect(handlerV2).toHaveBeenCalledTimes(1);
      expect(handlerV1).not.toHaveBeenCalled();
    });

    it('logs low source coverage and still renders', async () => {
      // Opponents with no source node: a new or bye-heavy bracket.
      mockedAdapter.transformFromSql.mockResolvedValue(
        makeResult({
          matches: [
            makeMatch(
              1,
              makeOpponent(1, { source_node_id: undefined }),
              makeOpponent(2, { source_node_id: undefined })
            ),
          ],
        })
      );

      const { result } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      expect(bracketLog).toHaveBeenCalledWith(
        expect.stringContaining('Low source coverage'),
        expect.objectContaining({ matches: 1, sourced: 0 })
      );
      expect(renderMock).toHaveBeenCalledTimes(1);
    });

    it('renders a different bracket even when its data fingerprints the same', async () => {
      // The legacy transform numbers matches locally per bracket, so two
      // brackets of the same size at the same stage fingerprint identically.
      // BracketsViewerComponent keys the container on the bracket id, so
      // switching mounts a fresh empty node — skipping the render there used to
      // leave it blank, and once the no-op path reported initialised, blank with
      // no loading state either.
      const transformed = makeResult();
      mockedAdapter.transformFromSql.mockResolvedValue(transformed);
      const { result, rerender } = renderRenderer({ bracket: makeBracket({ id: 'bracket-1' }) });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));
      expect(renderMock).toHaveBeenCalledTimes(1);

      rerender({ bracket: makeBracket({ id: 'bracket-2' }) });
      await flushAsync();

      expect(renderMock).toHaveBeenCalledTimes(2);
      expect(result.current.isInitialized).toBe(true);
    });

    it('stays initialised through a no-op re-render, so no spinner appears', async () => {
      const transformed = makeResult();
      mockedAdapter.transformFromSql.mockResolvedValue(transformed);
      const { result, rerender } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      // A debounced realtime refetch hands back a new bracket object carrying
      // the same match data, at an unchanged refreshKey. The effect re-runs, so
      // its cleanup clears isInitialized — and the no-op path used to return
      // before restoring it, leaving "Loading bracket..." under a drawn bracket.
      rerender({ bracket: makeBracket() });
      await flushAsync();

      expect(bracketLog).toHaveBeenCalledWith('No-op: identical fingerprint, skipping render');
      expect(result.current.isInitialized).toBe(true);

      // It never recovered on its own either: every later no-op stayed stuck.
      rerender({ bracket: makeBracket() });
      await flushAsync();

      expect(result.current.isInitialized).toBe(true);
      expect(renderMock).toHaveBeenCalledTimes(1);
    });

    it('re-renders when a previously TBD final receives its finalists (late-round regression)', async () => {
      const tbdFinal = makeResult();
      const populatedFinal = makeResult({
        matches: [
          makeMatch(1, makeOpponent(1, { result: 'win', score: 2 }), makeOpponent(2)),
          makeMatch(2, makeOpponent(3, { result: 'win', score: 2 }), makeOpponent(4)),
          // Same match IDs, but the final's opponents are now populated
          makeMatch(3, makeOpponent(1), makeOpponent(3), { round_id: 2, status: 'ready' }),
        ],
      });
      mockedAdapter.transformFromSql
        .mockResolvedValueOnce(tbdFinal)
        .mockResolvedValueOnce(populatedFinal);

      const { result, rerender } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));
      expect(renderMock).toHaveBeenCalledTimes(1);

      rerender({ bracket: makeBracket() });
      await waitFor(() => expect(renderMock).toHaveBeenCalledTimes(2));

      // The second render must include the populated final, not the stale TBD one
      const [secondData] = renderMock.mock.calls[1];
      const finalMatch = secondData.matches.find((m: ViewerMatch) => m.id === 3);
      expect(finalMatch.opponent1.id).toBe(1);
      expect(finalMatch.opponent2.id).toBe(3);
    });

    it('re-renders when only a score changes on the same participants', async () => {
      const before = makeResult();
      const after = makeResult({
        matches: [
          makeMatch(1, makeOpponent(1, { score: 5 }), makeOpponent(2, { score: 3 })),
          makeMatch(2, makeOpponent(3), makeOpponent(4)),
          makeMatch(3, makeOpponent(null), makeOpponent(null), { round_id: 2, status: 'locked' }),
        ],
      });
      mockedAdapter.transformFromSql.mockResolvedValueOnce(before).mockResolvedValueOnce(after);

      const { result, rerender } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      rerender({ bracket: makeBracket() });
      await waitFor(() => expect(renderMock).toHaveBeenCalledTimes(2));
    });

    it('re-renders when only a match status changes', async () => {
      const before = makeResult();
      const after = makeResult({
        matches: [
          makeMatch(1, makeOpponent(1), makeOpponent(2), { status: 'completed' }),
          makeMatch(2, makeOpponent(3), makeOpponent(4)),
          makeMatch(3, makeOpponent(null), makeOpponent(null), { round_id: 2, status: 'locked' }),
        ],
      });
      mockedAdapter.transformFromSql.mockResolvedValueOnce(before).mockResolvedValueOnce(after);

      const { result, rerender } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      rerender({ bracket: makeBracket() });
      await waitFor(() => expect(renderMock).toHaveBeenCalledTimes(2));
    });

    it('forces a re-render on a refreshKey change even with identical data', async () => {
      const transformed = makeResult();
      mockedAdapter.transformFromSql.mockResolvedValue(transformed);

      const { result, rerender } = renderRenderer({
        bracket: makeBracket(),
        refreshKey: '0:initial',
      });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));
      expect(renderMock).toHaveBeenCalledTimes(1);

      rerender({ bracket: makeBracket(), refreshKey: '0:1700000000' });
      await waitFor(() => expect(renderMock).toHaveBeenCalledTimes(2));
    });
  });

  describe('edge cases during the async render', () => {
    it('does not draw when the container is gone by the time the data arrives', async () => {
      // The component unmounted while the transform was in flight.
      mockedAdapter.transformFromSql.mockImplementation(() => {
        containerRef.current = null;
        return Promise.resolve(makeResult());
      });

      const { result } = renderRenderer({ bracket: makeBracket() });
      await flushAsync();

      expect(warnLog).toHaveBeenCalledWith(
        'Container element not found (component likely unmounted during async render)'
      );
      expect(renderMock).not.toHaveBeenCalled();
      expect(result.current.isInitialized).toBe(false);
    });

    it('treats a failing decoration pass as non-fatal', async () => {
      const failure = new Error('decoration blew up');
      renderMock.mockImplementation(() => {
        // The decorations read the container first, so this makes them throw.
        vi.spyOn(container, 'querySelectorAll').mockImplementation(() => {
          throw failure;
        });
      });

      const { result } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      expect(warnLog).toHaveBeenCalledWith('Bracket decoration failed (non-fatal):', failure);
      expect(result.current.error).toBeNull();
    });
  });

  describe('error handling', () => {
    it('surfaces the message when the transform throws an Error', async () => {
      mockedAdapter.transformFromSql.mockRejectedValue(new Error('SQL transform blew up'));
      const { result } = renderRenderer({ bracket: makeBracket() });

      await waitFor(() => expect(result.current.error).toBe('SQL transform blew up'));
      expect(result.current.isInitialized).toBe(false);
      expect(renderMock).not.toHaveBeenCalled();
      expect(errorLog).toHaveBeenCalledWith('Error rendering brackets-viewer:', expect.any(Error));
    });

    it('reports "Unknown error" for non-Error rejections', async () => {
      mockedAdapter.transformFromSql.mockRejectedValue('boom');
      const { result } = renderRenderer({ bracket: makeBracket() });

      await waitFor(() => expect(result.current.error).toBe('Unknown error'));
    });

    it('sets a render-specific error when bracketsViewer.render throws', async () => {
      renderMock.mockImplementation(() => {
        throw new Error('viewer exploded');
      });
      const { result } = renderRenderer({ bracket: makeBracket() });

      await waitFor(() =>
        expect(result.current.error).toBe('Failed to render bracket visualization')
      );
      expect(result.current.isInitialized).toBe(false);
      expect(errorLog).toHaveBeenCalledWith(
        'brackets-viewer.render() threw an error:',
        expect.any(Error)
      );
    });

    // render() returns a promise. Left unawaited, a rejection sails past the
    // synchronous catch and the code below it reports a success for a draw that
    // never landed — fingerprint recorded, error cleared, spinner gone.
    it('catches a render that rejects, not just one that throws', async () => {
      renderMock.mockRejectedValue(new Error('viewer exploded later'));
      const { result } = renderRenderer({ bracket: makeBracket() });

      await waitFor(() =>
        expect(result.current.error).toBe('Failed to render bracket visualization')
      );
      expect(result.current.isInitialized).toBe(false);
    });

    // A draw that threw left nothing on screen, so it must not be remembered as
    // the drawing that is up. It used to be: the fingerprint was recorded before
    // the draw was attempted, so the retry below took the "nothing changed" path
    // and the reader kept an empty bracket.
    it('draws again after a failed draw rather than trusting it', async () => {
      renderMock.mockImplementation(() => {
        throw new Error('viewer exploded');
      });
      const { result, rerender } = renderRenderer({ bracket: makeBracket() });

      await waitFor(() =>
        expect(result.current.error).toBe('Failed to render bracket visualization')
      );
      expect(renderMock).toHaveBeenCalledTimes(1);

      // Same data and same refreshKey — only the bracket object identity
      // changes, so the fingerprint reset effect does not fire.
      renderMock.mockImplementation(() => undefined);
      rerender({ bracket: makeBracket() });

      await waitFor(() => expect(result.current.isInitialized).toBe(true));
      expect(renderMock).toHaveBeenCalledTimes(2);
      expect(result.current.error).toBeNull();
    });

    it('warns (but proceeds) when opponent identity tags are missing', async () => {
      const { result } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      // Plain-object opponents carry no symbols, so all populated slots are flagged
      expect(warnLog).toHaveBeenCalledWith('Identity tags missing - proceeding anyway', {
        tagsMissing: 3,
      });
      expect(renderMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('customRoundName (late-round labels)', () => {
    const getCustomRoundName = async (): Promise<
      (info: { groupType?: string; roundNumber: number; roundCount: number }) => string
    > => {
      const { result } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));
      return renderMock.mock.calls[0][1].customRoundName;
    };

    it('labels the final group as Grand Final rounds', async () => {
      const name = await getCustomRoundName();
      expect(name({ groupType: 'final-group', roundNumber: 1, roundCount: 2 })).toBe('Grand Final');
      expect(name({ groupType: 'final-group', roundNumber: 2, roundCount: 2 })).toBe(
        'Grand Final - Round 2'
      );
    });

    it('labels the last two winner-bracket rounds as Final and Semi-Final', async () => {
      const name = await getCustomRoundName();
      expect(name({ groupType: 'winner-bracket', roundNumber: 3, roundCount: 3 })).toBe(
        'Winners Final'
      );
      expect(name({ groupType: 'winner-bracket', roundNumber: 2, roundCount: 3 })).toBe(
        'Winners Semi-Final'
      );
      expect(name({ groupType: 'winner-bracket', roundNumber: 1, roundCount: 3 })).toBe(
        'Winners Round 1'
      );
    });

    it('labels the last two loser-bracket rounds as Final and Semi-Final', async () => {
      const name = await getCustomRoundName();
      expect(name({ groupType: 'loser-bracket', roundNumber: 4, roundCount: 4 })).toBe(
        'Losers Final'
      );
      expect(name({ groupType: 'loser-bracket', roundNumber: 3, roundCount: 4 })).toBe(
        'Losers Semi-Final'
      );
      expect(name({ groupType: 'loser-bracket', roundNumber: 2, roundCount: 4 })).toBe(
        'Losers Round 2'
      );
    });

    it('labels the last single-elimination round as Final Round', async () => {
      const name = await getCustomRoundName();
      // 4, 8 and 16 teams: 2, 3 and 4 rounds.
      for (const roundCount of [2, 3, 4]) {
        expect(name({ groupType: 'single-bracket', roundNumber: roundCount, roundCount })).toBe(
          'Final Round'
        );
      }
      expect(name({ groupType: 'single-bracket', roundNumber: 1, roundCount: 3 })).toBe('Round 1');
      expect(name({ groupType: 'single-bracket', roundNumber: 2, roundCount: 3 })).toBe('Round 2');
    });

    it('falls back to a plain round label for unknown group types', async () => {
      const name = await getCustomRoundName();
      expect(name({ roundNumber: 2, roundCount: 3 })).toBe('Round 2');
      expect(name({ groupType: 'round-robin', roundNumber: 1, roundCount: 1 })).toBe('Round 1');
    });
  });

  describe('post-render DOM cleanup', () => {
    it('hides UUID text nodes one second after rendering', async () => {
      vi.useFakeTimers();
      const uuidNode = document.createElement('span');
      uuidNode.textContent = 'A1B2C3D4-1111-2222-3333-444455556666';
      const normalNode = document.createElement('span');
      normalNode.textContent = 'Team A';
      renderMock.mockImplementation(() => {
        const match = document.createElement('div');
        match.className = 'match';
        container.append(match, uuidNode, normalNode);
      });

      renderRenderer({ bracket: makeBracket() });
      await flushAsync();
      expect(renderMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      expect(uuidNode.style.display).toBe('none');
      expect(normalNode.style.display).not.toBe('none');
    });

    // PO-04: the stage is named with the bracket id. Waiting for the 1s pass
    // let that raw id flash as a heading over the bracket.
    it('hides UUID text nodes as soon as the render resolves, before the delayed pass', async () => {
      vi.useFakeTimers();
      const uuidNode = document.createElement('h1');
      uuidNode.textContent = '00000000-0000-4000-8000-000000002000';
      renderMock.mockImplementation(() => {
        const match = document.createElement('div');
        match.className = 'match';
        container.append(match, uuidNode);
      });

      renderRenderer({ bracket: makeBracket() });
      await flushAsync();
      expect(renderMock).toHaveBeenCalledTimes(1);

      expect(uuidNode.style.display).toBe('none');
    });

    it('logs an error when brackets-viewer silently rendered no matches', async () => {
      vi.useFakeTimers();
      renderRenderer({ bracket: makeBracket() });
      await flushAsync();
      expect(renderMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      expect(errorLog).toHaveBeenCalledWith(
        'No matches rendered - brackets-viewer failed silently'
      );
    });

    it('cancels the cleanup timer on unmount', async () => {
      vi.useFakeTimers();
      const { unmount } = renderRenderer({ bracket: makeBracket() });
      await flushAsync();
      expect(renderMock).toHaveBeenCalledTimes(1);

      unmount();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      expect(errorLog).not.toHaveBeenCalled();
    });
  });

  describe('post-render decorations', () => {
    // Same 4-team shape as makeResult, but the final's TBD slots carry real
    // source references (round 1 of a 2-round bracket renders as semis).
    const withHintableFinal = () =>
      makeResult({
        matches: [
          makeMatch(1, makeOpponent(1), makeOpponent(2)),
          makeMatch(2, makeOpponent(3), makeOpponent(4), { number: 2 }),
          makeMatch(
            3,
            makeOpponent(null, { source_node_id: '1', source_type: 'winner' }),
            makeOpponent(null, { source_node_id: '2', source_type: 'winner' }),
            { round_id: 2, status: 'locked' }
          ),
        ],
      });

    it('adds flow hints to empty slots after a successful render', async () => {
      mockedAdapter.transformFromSql.mockResolvedValue(withHintableFinal());
      renderMock.mockImplementation(() => {
        appendMatchDom(3, [{}, {}]);
      });

      const { result } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      const names = container.querySelectorAll('.match[data-match-id="3"] .name');
      expect(names[0].textContent).toBe('Winner of Semi 1');
      expect(names[0].classList.contains('hint')).toBe(true);
      expect((names[0] as HTMLElement).title).toBe('Winner of Semi 1');
      expect(names[1].textContent).toBe('Winner of Semi 2');
    });

    it('adds persistent seed badges to filled slots', async () => {
      mockedAdapter.transformFromSql.mockResolvedValue(
        makeResult({
          participants: [
            { ...makeParticipant(1, 'Team A'), position: 1 },
            { ...makeParticipant(2, 'Team B'), position: 4 },
            makeParticipant(3, 'Team C'),
            makeParticipant(4, 'Team D'),
          ],
        })
      );
      renderMock.mockImplementation(() => {
        appendMatchDom(1, [
          { participantId: 1, name: 'Team A' },
          { participantId: 2, name: 'Team B' },
        ]);
      });

      const { result } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      const names = container.querySelectorAll('.match[data-match-id="1"] .name');
      expect(names[0].textContent).toBe('#1 Team A');
      expect(names[0].querySelector('.seed-badge')?.textContent).toBe('#1 ');
      expect(names[1].textContent).toBe('#4 Team B');
    });

    // The library builds the logo <img> itself and has nowhere to put alt text,
    // so it has to be marked decorative after the fact — on both passes, since
    // late-arriving DOM only gets the second one.
    it('takes participant logos out of the accessibility tree', async () => {
      renderMock.mockImplementation(() => {
        const matchEl = appendMatchDom(1, [{ participantId: 1, name: 'Team A' }]);
        matchEl.querySelector('.name')?.appendChild(document.createElement('img'));
      });

      const { result } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      const logo = container.querySelector('img');
      expect(logo?.getAttribute('alt')).toBe('');
      expect(logo?.getAttribute('aria-hidden')).toBe('true');
    });

    it('names logos that appear only after render (cleanup pass)', async () => {
      vi.useFakeTimers();
      renderMock.mockImplementation(() => undefined);

      renderRenderer({ bracket: makeBracket() });
      await flushAsync();

      const matchEl = appendMatchDom(1, [{ participantId: 1, name: 'Team A' }]);
      matchEl.querySelector('.name')?.appendChild(document.createElement('img'));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      expect(container.querySelector('img')?.getAttribute('alt')).toBe('');
    });

    it('does not duplicate decorations when the cleanup pass re-runs', async () => {
      vi.useFakeTimers();
      mockedAdapter.transformFromSql.mockResolvedValue(withHintableFinal());
      renderMock.mockImplementation(() => {
        appendMatchDom(3, [{}, {}]);
      });

      renderRenderer({ bracket: makeBracket() });
      await flushAsync();
      expect(renderMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      const names = container.querySelectorAll('.match[data-match-id="3"] .name');
      expect(names[0].textContent).toBe('Winner of Semi 1');
      expect(names[0].querySelectorAll('*')).toHaveLength(0);
    });

    it('decorates matches whose DOM appears only after render (cleanup pass)', async () => {
      vi.useFakeTimers();
      mockedAdapter.transformFromSql.mockResolvedValue(withHintableFinal());
      renderMock.mockImplementation(() => undefined);

      renderRenderer({ bracket: makeBracket() });
      await flushAsync();
      expect(renderMock).toHaveBeenCalledTimes(1);

      appendMatchDom(3, [{}, {}]);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      const names = container.querySelectorAll('.match[data-match-id="3"] .name');
      expect(names[0].textContent).toBe('Winner of Semi 1');
      expect(names[0].classList.contains('hint')).toBe(true);
    });

    it('still initializes when rendered match ids are unknown to the dataset', async () => {
      renderMock.mockImplementation(() => {
        appendMatchDom(999, [{}, {}]);
      });

      const { result } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      expect(warnLog).not.toHaveBeenCalledWith(
        'Bracket decoration failed (non-fatal):',
        expect.anything()
      );
      const names = container.querySelectorAll('.match[data-match-id="999"] .name');
      expect(names[0].classList.contains('hint')).toBe(false);
      expect(names[0].textContent).toBe('');
    });
  });

  // makeResult's two semifinals have two teams and no result.
  describe('a finished bracket with unplayed matches', () => {
    const finished = () => makeBracket({ state: 'completed' });
    const drawOneMatch = () => {
      renderMock.mockImplementation(() => {
        container.replaceChildren();
        appendMatchDom(1, [{}, {}]);
      });
    };
    const playedResult = () =>
      makeResult({
        matches: [
          makeMatch(1, makeOpponent(1, { result: 'win' }), makeOpponent(2, { result: 'loss' })),
        ],
      });

    it('is not drawn, and stops the loading message', async () => {
      const { result } = renderRenderer({ bracket: finished() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      expect(renderMock).not.toHaveBeenCalled();
      expect(result.current.isIncomplete).toBe(true);
      expect(result.current.error).toBeNull();
    });

    it('is drawn for an admin, and still reported', async () => {
      const { result } = renderRenderer({ bracket: finished(), drawIncomplete: true });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      expect(renderMock).toHaveBeenCalledTimes(1);
      expect(result.current.isIncomplete).toBe(true);
    });

    it('is drawn once the admin check comes in, and taken away again after it', async () => {
      drawOneMatch();
      const bracket = finished();
      const { result, rerender } = renderRenderer({ bracket });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));
      expect(container.querySelector('.match')).toBeNull();

      rerender({ bracket, drawIncomplete: true });
      await flushAsync();
      expect(container.querySelector('.match')).not.toBeNull();

      rerender({ bracket, drawIncomplete: false });
      await flushAsync();
      expect(container.querySelector('.match')).toBeNull();
      expect(result.current.isInitialized).toBe(true);
    });

    it('takes the drawing away when the bracket finishes with the same matches', async () => {
      drawOneMatch();
      const { result, rerender } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));
      expect(result.current.isIncomplete).toBe(false);
      expect(container.querySelector('.match')).not.toBeNull();

      rerender({ bracket: finished() });
      await flushAsync();

      expect(result.current.isIncomplete).toBe(true);
      expect(container.querySelector('.match')).toBeNull();
    });

    it('is drawn when the missing results arrive', async () => {
      const { result, rerender } = renderRenderer({ bracket: finished() });
      await waitFor(() => expect(result.current.isIncomplete).toBe(true));

      mockedAdapter.transformFromSql.mockResolvedValue(playedResult());
      rerender({ bracket: finished() });
      await waitFor(() => expect(result.current.isIncomplete).toBe(false));

      expect(renderMock).toHaveBeenCalledTimes(1);
    });

    it('does not carry over to the next bracket while that one loads', async () => {
      const { result, rerender } = renderRenderer({ bracket: finished() });
      await waitFor(() => expect(result.current.isIncomplete).toBe(true));

      mockedAdapter.transformFromSql.mockReturnValue(new Promise(() => undefined));
      rerender({ bracket: makeBracket({ id: 'bracket-2', state: 'completed' }) });

      expect(result.current.isIncomplete).toBe(false);
    });

    it('redraws a complete bracket when only its state changes', async () => {
      mockedAdapter.transformFromSql.mockResolvedValue(playedResult());
      const { result, rerender } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));

      rerender({ bracket: finished() });
      await flushAsync();

      expect(renderMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('unmount cancellation', () => {
    it('does not transform or render when unmounted before fonts are ready', async () => {
      let resolveFonts: () => void = vi.fn();
      fontsReady = new Promise<void>((resolve) => {
        resolveFonts = resolve as () => void;
      });

      const { unmount } = renderRenderer({ bracket: makeBracket() });
      unmount();

      resolveFonts();
      await flushAsync();

      expect(mockedAdapter.transformFromSql).not.toHaveBeenCalled();
      expect(renderMock).not.toHaveBeenCalled();
    });

    it('resets isInitialized when the effect re-runs', async () => {
      // First render initializes; unmounting flips isInitialized back via cleanup
      const { result, unmount } = renderRenderer({ bracket: makeBracket() });
      await waitFor(() => expect(result.current.isInitialized).toBe(true));
      unmount();
      // Unmount cleanup ran without errors; nothing further to observe on an
      // unmounted hook, but the cancelled flag must prevent late errors.
      expect(errorLog).not.toHaveBeenCalled();
    });
  });
});
