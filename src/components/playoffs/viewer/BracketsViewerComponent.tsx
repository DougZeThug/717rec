import React, { useCallback, useRef, useState } from 'react';

import { LoadingState } from '@/components/ui/loading-state';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { cn } from '@/lib/utils';
import { PlayoffBracket, PlayoffTeam } from '@/types/playoffTypes';
import { bracketLog, errorLog, warnLog } from '@/utils/logger';

import { BracketsManagerMatchEditor } from '../match-score-editor/BracketsManagerMatchEditor';
import { IncompleteDrawingNote } from './IncompleteDrawingNote';
import type { BracketsViewerMatchClick } from './useBracketsViewerRenderer';
import { useBracketsViewerRenderer } from './useBracketsViewerRenderer';
import { useBracketsViewerScript } from './useBracketsViewerScript';
import { useSwipeHint } from './useSwipeHint';

interface BracketsViewerComponentProps {
  bracket: PlayoffBracket;
  teams: PlayoffTeam[];
  /**
   * External signal that should trigger a re-render of the viewer (e.g. a
   * realtime 'lastUpdate' timestamp). When this value changes, the viewer
   * re-runs its SQL transform so newly populated opponent slots (Grand
   * Final, etc.) appear without requiring a page refresh.
   */
  refreshSignal?: number | string | null;
  /**
   * Whether a realtime subscription is actively delivering refresh signals.
   * When true, the editor's onSaved callback should not bump the refresh
   * counter because the realtime signal already triggers the update.
   */
  realtimeEnabled?: boolean;
}

const CONTAINER_ID = 'brackets-viewer-container';

const DrawingErrorCover: React.FC<{ error: string }> = ({ error }) => (
  <div
    role="alert"
    className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-background text-center p-8"
  >
    <p className="text-lg text-destructive-text">Error loading bracket: {error}</p>
    <p className="text-sm text-muted-foreground mt-2">
      Please ensure brackets-viewer is properly installed and loaded.
    </p>
  </div>
);

const BracketsViewerComponentInner: React.FC<BracketsViewerComponentProps> = ({
  bracket,
  teams,
  refreshSignal,
  realtimeEnabled = false,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);

  // State for brackets-manager match editor
  const [selectedBMMatchId, setSelectedBMMatchId] = useState<number | null>(null);
  const [isBMEditorOpen, setIsBMEditorOpen] = useState(false);

  const { isAdminAccessGranted } = useAdminAccess();

  // Load brackets-viewer script and CSS
  const { isReady: isScriptReady, error: scriptError } = useBracketsViewerScript();

  // Include the external refresh signal in the renderer key so realtime
  // 'match' table updates flow into the viewer without a synchronous effect
  // state update. Internal editor saves still bump refreshCounter below.
  const refreshKey = `${refreshCounter}:${refreshSignal ?? 'initial'}`;

  // Match click handler: opens the brackets-manager score editor. A legacy
  // bracket (no brackets-manager) opens nothing, so a click can never reach
  // the editor for a bracket it cannot save to.
  const handleMatchClicked = useCallback(
    (match: BracketsViewerMatchClick) => {
      bracketLog('Match clicked', { matchId: match.id });

      // Block if BOTH opponents are missing (match not yet determined)
      if (!match.opponent1?.id && !match.opponent2?.id) {
        warnLog('Match clicked but no participants determined yet');
        return;
      }

      if (bracket?.uses_brackets_manager) {
        bracketLog('Opening brackets-manager match editor for match:', match.id);
        setSelectedBMMatchId(Number(match.id));
        setIsBMEditorOpen(true);
      }
    },
    [bracket?.uses_brackets_manager]
  );

  // Render the bracket visualization
  const {
    isInitialized,
    error: renderError,
    isIncomplete,
  } = useBracketsViewerRenderer({
    bracket,
    containerRef,
    containerId: CONTAINER_ID,
    isScriptReady,
    refreshKey,
    onMatchClicked: handleMatchClicked,
    // Only a completed bracket can be incomplete, so no other bracket is read
    // again when the admin check comes in.
    drawIncomplete: isAdminAccessGranted && bracket?.state === 'completed',
  });

  const { isWider, hasScrolled } = useSwipeHint(
    scrollerRef,
    containerRef,
    refreshKey,
    isInitialized
  );

  // Guard: Require valid bracket with ID — moved AFTER all hooks to comply with
  // the Rules of Hooks (hooks must always be called in the same order).
  if (!bracket || !bracket.id) {
    errorLog('BracketsViewerComponent: Invalid bracket prop');
    return (
      <div className="text-center p-8 text-red-500">
        <p>Cannot render bracket: Invalid data</p>
      </div>
    );
  }

  if (!teams.length) {
    return (
      <div className="text-center p-8">
        <p className="text-lg text-muted-foreground">No bracket data available</p>
      </div>
    );
  }

  // Deliberately NOT an early return. An error-only branch would unmount the
  // container below, and useBracketsViewerRenderer's opening guard bails while
  // containerRef.current is null — so the render that clears the error could
  // never run, and the error stuck until the whole component unmounted. The
  // message is laid over the container instead, which stays mounted and keeps
  // its real geometry, so the next refresh redraws and clears the error itself.
  const error = scriptError || renderError;

  // Hidden, not unmounted, for the same reason as above. An error is shown
  // inside the hidden box, so it brings the box back.
  const isDrawingLeftOut = isIncomplete && !isAdminAccessGranted && !error;

  return (
    <>
      {isIncomplete && (
        <IncompleteDrawingNote seasonId={bracket.seasonId} replacesDrawing={isDrawingLeftOut} />
      )}
      {/*
        Outside the scrolling box, so it stays put instead of sliding away with
        round one. The line keeps its height after the first scroll, also when
        large text gives it two, or the drawing would jump under the finger.
        Hidden from screen readers: the instruction is already in the region's
        name.
      */}
      {isWider && (
        <p
          aria-hidden="true"
          className={cn(
            'min-h-9 px-4 pt-3 text-sm font-semibold sm:px-6',
            hasScrolled && 'invisible'
          )}
        >
          Swipe<span className="hidden md:inline"> or scroll</span> to see later rounds →
        </p>
      )}
      <div
        ref={scrollerRef}
        hidden={isDrawingLeftOut}
        className="paper-bracket-scroll size-full min-h-[350px] overflow-x-auto overflow-y-visible bg-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        role="region"
        // Focusable so the bracket can be scrolled with the arrow keys, which is
        // the only way to reach the later rounds without a pointer.
        tabIndex={0}
        aria-label={`Playoff Bracket: ${bracket?.name || 'Tournament'}. Scroll sideways to see later rounds.`}
      >
        <div
          ref={wrapperRef}
          id="brackets-wrapper"
          style={{ position: 'relative', height: '100%', minHeight: '350px' }}
        >
          <div
            key={`${bracket.id}-${refreshKey}`}
            ref={containerRef}
            id={CONTAINER_ID}
            className="brackets-viewer p-4 md:p-8 font-bebas bg-background"
            style={{
              position: 'relative',
              minWidth: 'fit-content',
              width: 'max-content',
              overflow: 'visible',
              pointerEvents: 'auto',
              transform: 'scale(1)',
              transformOrigin: 'top left',
            }}
          />
          {/*
            Covers the container rather than replacing it — see the note above
            the `error` declaration. The wrapper is already position: relative,
            so this needs no extra element and changes no layout.
          */}
          {error && <DrawingErrorCover error={error} />}
        </div>
        {/* Not under the error cover: it would announce "Loading" over the alert. */}
        {!isInitialized && !error && (
          <LoadingState variant="section" message="Loading bracket..." />
        )}
      </div>

      {/* Brackets-manager match editor */}
      <BracketsManagerMatchEditor
        matchId={selectedBMMatchId}
        bracketId={bracket.id}
        isOpen={isBMEditorOpen}
        onClose={() => {
          setIsBMEditorOpen(false);
          setSelectedBMMatchId(null);
        }}
        onSaved={() => {
          // When realtime is active, the refreshSignal effect already bumps the
          // counter, so a direct increment here would trigger redundant SQL
          // queries. Only fall back to manual refresh when realtime is disabled.
          if (!realtimeEnabled) {
            setRefreshCounter((c) => c + 1);
          }
        }}
      />
    </>
  );
};

export const BracketsViewerComponent = React.memo(BracketsViewerComponentInner);
