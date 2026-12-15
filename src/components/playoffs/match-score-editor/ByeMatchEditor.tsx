import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Loader2,
  Lock,
  type LucideIcon,
  Play,
  RefreshCw,
  Shuffle,
  Unlock,
} from 'lucide-react';
import React, { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

import { MatchStatusBadge } from './MatchStatusBadge';
import { ReadOnlyByeView } from './ReadOnlyMatchViews';
import type { ByeEligibility } from './useMatchEditorState';

interface ByeMatchEditorProps {
  byeWinner: { name: string; score?: number | null };
  hasOpponent1: boolean;
  opponent1Score: number;
  opponent2Score: number;
  setOpponent1Score: (score: number) => void;
  setOpponent2Score: (score: number) => void;
  byeEligible: ByeEligibility | null;
  isSaving: boolean;
  isTogglingStatus: boolean;
  onSave: () => void;
  onClose: () => void;
  onToggleByeStatus: (clearDownstream: boolean) => void | Promise<void>;
  /** Admin-only, losers bracket only: move the team into a sibling match. */
  onSwapTeams?: () => void;
  /** Admin-only: change who plays in a winners round 1 match (e.g. fill the BYE). */
  onEditTeams?: () => void;
  canEditTeams?: boolean;
  /** Why Edit teams is disabled, shown as text (tooltips don't show on phones). */
  editTeamsBlockedReason?: string | null;
  status?: number;
  /** Only an admin can change a BYE match. Everyone else gets a read-only view. */
  canEdit: boolean;
  accessLoading?: boolean;
  accessCheckFailed?: boolean;
  onRetryAccessCheck?: () => void;
}

interface ByeToggleButtonProps {
  icon: LucideIcon;
  label: string;
  colour: string;
  busy: boolean;
  onClick: () => void;
}

/** One outlined status button: a spinner while busy, otherwise its icon. */
const ByeToggleButton: React.FC<ByeToggleButtonProps> = ({
  icon: Icon,
  label,
  colour,
  busy,
  onClick,
}) => (
  <Button
    variant="outlinePainted"
    size="sm"
    onClick={onClick}
    disabled={busy}
    className={cn(colour, 'w-full sm:w-auto text-xs sm:text-sm')}
  >
    {busy ? (
      <Loader2 className="mr-2 size-4 animate-spin" />
    ) : (
      <Icon className="mr-2 size-4" aria-hidden />
    )}
    {label}
  </Button>
);

interface ByeStatusActionsProps {
  byeEligible: ByeEligibility;
  isRevertable: boolean;
  isTogglingStatus: boolean;
  onToggleByeStatus: (clearDownstream: boolean) => void | Promise<void>;
}

const ByeStatusActions: React.FC<ByeStatusActionsProps> = ({
  byeEligible,
  isRevertable,
  isTogglingStatus,
  onToggleByeStatus,
}) => {
  // Clearing downstream empties every later match this one feeds, so it asks first.
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (byeEligible.currentStatus === 4) {
    return (
      <>
        <ByeToggleButton
          icon={RefreshCw}
          label="Reopen (Safe)"
          colour="border-blue-600 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10"
          busy={isTogglingStatus}
          onClick={() => onToggleByeStatus(false)}
        />
        <ByeToggleButton
          icon={AlertTriangle}
          label="Reopen + Clear Downstream"
          colour="border-destructive text-destructive-text hover:bg-destructive/10"
          busy={isTogglingStatus}
          onClick={() => setConfirmOpen(true)}
        />
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          isPending={isTogglingStatus}
          title="Clear the later matches?"
          description="This reopens this BYE match and empties every later match it feeds. Their teams and scores are removed and they go back to Waiting. Use this only if those results are wrong. This cannot be undone."
          confirmLabel="Reopen and clear"
          pendingLabel="Clearing..."
          onConfirm={async () => {
            await onToggleByeStatus(true);
            setConfirmOpen(false);
          }}
        />
      </>
    );
  }

  if (isRevertable) {
    return (
      <ByeToggleButton
        icon={Lock}
        label="Revert to Waiting"
        colour="border-amber-600 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10"
        busy={isTogglingStatus}
        onClick={() => onToggleByeStatus(false)}
      />
    );
  }

  return (
    <ByeToggleButton
      icon={Unlock}
      label="Unlock to Ready"
      colour="border-green-600 text-green-700 dark:text-green-400 hover:bg-green-500/10"
      busy={isTogglingStatus}
      onClick={() => onToggleByeStatus(false)}
    />
  );
};

/** The sentence under the buttons that says what the current status means. */
const ByeStatusHint: React.FC<{ currentStatus: number; isRevertable: boolean }> = ({
  currentStatus,
  isRevertable,
}) => {
  if (currentStatus === 4) {
    return (
      <div className="space-y-1">
        <p className="flex items-start gap-1.5 text-destructive-text font-medium">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
          This match is marked as Completed but has no winner (zombie state).
        </p>
        <p>
          <strong>Reopen (Safe)</strong>: Only works if downstream matches haven&apos;t been
          populated yet.
        </p>
        <p>
          <strong>Reopen + Clear Downstream</strong>: Nullifies all downstream matches. Use with
          caution!
        </p>
      </div>
    );
  }
  if (currentStatus === 3) {
    return (
      <p className="flex items-start gap-1.5">
        <Play className="size-3.5 shrink-0" aria-hidden />
        This BYE match is in progress. Click &quot;Revert to Waiting&quot; to lock it again.
      </p>
    );
  }
  if (isRevertable) {
    return (
      <p className="flex items-start gap-1.5">
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
        Match is ready. You can now enter scores below or revert if needed.
      </p>
    );
  }
  return (
    <p className="flex items-start gap-1.5">
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
      This BYE match is currently locked. Click &quot;Unlock to Ready&quot; to enable score entry.
    </p>
  );
};

/** Status toggle buttons for BYE matches. */
const ByeStatusControl: React.FC<{
  byeEligible: ByeEligibility;
  isTogglingStatus: boolean;
  onToggleByeStatus: (clearDownstream: boolean) => void | Promise<void>;
}> = ({ byeEligible, isTogglingStatus, onToggleByeStatus }) => {
  // Ready (2) and Running (3) both revert to Waiting — adminToggleByeReady's revert
  // path accepts anything below Completed. Only Locked (0) and Waiting (1) unlock,
  // so Running must not be offered "Unlock to Ready", which would downgrade it.
  const isRevertable = byeEligible.currentStatus === 2 || byeEligible.currentStatus === 3;

  return (
    <div className="bg-muted/50 border border-border rounded-lg p-3 sm:p-4 space-y-3">
      <div className="space-y-1">
        <p className="text-sm font-medium">Match Status Control</p>
        <p className="text-xs text-muted-foreground">
          Current Status: <span className="font-semibold">{byeEligible.statusName}</span>
        </p>
      </div>
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <ByeStatusActions
          byeEligible={byeEligible}
          isRevertable={isRevertable}
          isTogglingStatus={isTogglingStatus}
          onToggleByeStatus={onToggleByeStatus}
        />
      </div>
      <div className="text-xs text-muted-foreground">
        <ByeStatusHint currentStatus={byeEligible.currentStatus} isRevertable={isRevertable} />
      </div>
    </div>
  );
};

interface EditTeamsActionProps {
  onEditTeams: () => void;
  busy: boolean;
  canEditTeams?: boolean;
  blockedReason?: string | null;
}

/** The Edit teams button, with the reason as text when it is disabled. */
const EditTeamsAction: React.FC<EditTeamsActionProps> = ({
  onEditTeams,
  busy,
  canEditTeams,
  blockedReason,
}) => (
  <div className="space-y-1">
    <Button
      variant="ghost"
      size="sm"
      onClick={onEditTeams}
      disabled={busy || !canEditTeams}
      className="w-full sm:w-auto"
      title="Change who plays in this match, for example fill the BYE with a team"
    >
      <ArrowLeftRight className="mr-1 size-4" />
      Edit teams
    </Button>
    {!canEditTeams && blockedReason && (
      <p className="text-xs text-muted-foreground">Edit teams: {blockedReason}</p>
    )}
  </div>
);

interface ByeWinnerScoreFieldProps {
  winnerName: string;
  hasOpponent1: boolean;
  opponent1Score: number;
  opponent2Score: number;
  setOpponent1Score: (score: number) => void;
  setOpponent2Score: (score: number) => void;
  byeEligible: ByeEligibility | null;
}

/** The winner's score input. The BYE side always scores 0. */
const ByeWinnerScoreField: React.FC<ByeWinnerScoreFieldProps> = ({
  winnerName,
  hasOpponent1,
  opponent1Score,
  opponent2Score,
  setOpponent1Score,
  setOpponent2Score,
  byeEligible,
}) => (
  <div className="space-y-2">
    <Label htmlFor="winner-score" className="text-sm">
      {winnerName} Score (Games Won)
    </Label>
    <Input
      id="winner-score"
      type="number"
      inputMode="numeric"
      min="0"
      value={hasOpponent1 ? opponent1Score : opponent2Score}
      onChange={(e) => {
        const score = Math.max(0, parseInt(e.target.value) || 0);
        if (hasOpponent1) {
          setOpponent1Score(score);
          setOpponent2Score(0);
        } else {
          setOpponent2Score(score);
          setOpponent1Score(0);
        }
      }}
      disabled={byeEligible != null && byeEligible.currentStatus !== 2}
      className="w-full"
    />
    {byeEligible && byeEligible.currentStatus !== 2 && (
      <p className="text-xs text-destructive-text">
        Match is {byeEligible.statusName}. Use the status toggle above to unlock.
      </p>
    )}
    <p className="text-xs text-muted-foreground">
      Enter the number of games won (typically 2 for Best of 3)
    </p>
  </div>
);

export const ByeMatchEditor: React.FC<ByeMatchEditorProps> = ({
  byeWinner,
  hasOpponent1,
  opponent1Score,
  opponent2Score,
  setOpponent1Score,
  setOpponent2Score,
  byeEligible,
  isSaving,
  isTogglingStatus,
  onSave,
  onClose,
  onToggleByeStatus,
  onSwapTeams,
  onEditTeams,
  canEditTeams,
  editTeamsBlockedReason,
  status,
  canEdit,
  accessLoading,
  accessCheckFailed,
  onRetryAccessCheck,
}) => {
  // Scores as plain text, and no status buttons: Unlock, Revert and Reopen
  // change the bracket, so they are for admins only.
  if (!canEdit) {
    return (
      <ReadOnlyByeView
        winnerName={byeWinner.name}
        winnerScore={hasOpponent1 ? opponent1Score : opponent2Score}
        byeEligible={byeEligible}
        status={status}
        onClose={onClose}
        accessLoading={accessLoading}
        accessCheckFailed={accessCheckFailed}
        onRetryAccessCheck={onRetryAccessCheck}
      />
    );
  }

  return (
    <DialogContent className="max-w-[95vw] sm:max-w-[500px] max-h-[90vh] supports-[height:90dvh]:max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle className="text-base sm:text-lg">Match Forfeit - BYE</DialogTitle>
        <DialogDescription className="sr-only">
          Set the winner&apos;s score for this BYE match, or change its status.
        </DialogDescription>
      </DialogHeader>

      <MatchStatusBadge status={byeEligible?.currentStatus ?? status} />

      <div className="space-y-4 sm:space-y-6 py-2 sm:py-4">
        <div className="text-center py-2 sm:py-4">
          <p className="text-lg sm:text-xl font-semibold px-2">{byeWinner.name} wins by walkover</p>
          <p className="text-xs sm:text-sm text-muted-foreground mt-2">Opponent: BYE</p>
        </div>

        {/* BYE Status Toggle Control - Admin Only */}
        {byeEligible?.canToggle && (
          <ByeStatusControl
            byeEligible={byeEligible}
            isTogglingStatus={isTogglingStatus}
            onToggleByeStatus={onToggleByeStatus}
          />
        )}

        <ByeWinnerScoreField
          winnerName={byeWinner.name}
          hasOpponent1={hasOpponent1}
          opponent1Score={opponent1Score}
          opponent2Score={opponent2Score}
          setOpponent1Score={setOpponent1Score}
          setOpponent2Score={setOpponent2Score}
          byeEligible={byeEligible}
        />
      </div>

      {onSwapTeams && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onSwapTeams}
          disabled={isSaving || isTogglingStatus}
          className="w-full sm:w-auto sm:self-start"
          title="Move the team into a different losers-bracket match in this round"
        >
          <Shuffle className="mr-1 size-4" />
          Move team to another match
        </Button>
      )}

      {onEditTeams && (
        <EditTeamsAction
          onEditTeams={onEditTeams}
          busy={isSaving || isTogglingStatus}
          canEditTeams={canEditTeams}
          blockedReason={editTeamsBlockedReason}
        />
      )}

      <div className="flex flex-col sm:flex-row justify-end gap-2">
        <Button
          variant="outline"
          onClick={onClose}
          disabled={isSaving}
          className="w-full sm:w-auto"
        >
          Cancel
        </Button>
        <Button
          onClick={onSave}
          disabled={isSaving || (byeEligible != null && byeEligible.currentStatus !== 2)}
          className="w-full sm:w-auto"
        >
          {isSaving && <Loader2 className="mr-2 size-4 animate-spin" />}
          Award Win
        </Button>
      </div>
    </DialogContent>
  );
};
