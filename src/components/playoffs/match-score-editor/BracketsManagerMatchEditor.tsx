import { Loader2 } from 'lucide-react';
import React, { useState } from 'react';

import EditMatchParticipantsDialog from '@/components/playoffs/admin/EditMatchParticipantsDialog';
import SwapLoserSlotsDialog from '@/components/playoffs/admin/SwapLoserSlotsDialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useEditTeamsEligibility } from '@/hooks/playoffs/useEditTeams';
import { useLoserSwapEligibility } from '@/hooks/playoffs/usePlayoffLoserSwap';
import { useAdminAccess } from '@/hooks/useAdminAccess';

import { ByeMatchEditor } from './ByeMatchEditor';
import { RegularMatchEditor } from './RegularMatchEditor';
import { useMatchEditorState } from './useMatchEditorState';

interface BracketsManagerMatchEditorProps {
  matchId: number | null;
  bracketId: string;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

const BracketsManagerMatchEditorComponent: React.FC<BracketsManagerMatchEditorProps> = ({
  matchId,
  bracketId,
  isOpen,
  onClose,
  onSaved,
}) => {
  const {
    matchData,
    isLoading,
    error,
    opponent1Score,
    setOpponent1Score,
    opponent2Score,
    setOpponent2Score,
    isSaving,
    isTogglingStatus,
    byeEligible,
    handleOpenChange,
    handleSave,
    handleToggleByeStatus,
  } = useMatchEditorState({ matchId, bracketId, isOpen, onClose, onSaved });

  // Cancel asks the same question as a tap outside or Escape.
  const requestClose = () => handleOpenChange(false);

  const [isEditTeamsOpen, setIsEditTeamsOpen] = useState(false);
  const [isSwapTeamsOpen, setIsSwapTeamsOpen] = useState(false);

  // The losers-bracket swap and Edit teams are admin-only: the editor itself
  // can open for non-admins, so each action gets its own explicit gate here.
  // Only an admin can save a score: everyone else gets a read-only view. The
  // database refuses a guest's write without an error, so the screen must not
  // offer a Save that would report success and bring the old score back.
  const {
    isAdminAccessGranted,
    isLoading: isAdminLoading,
    accessCheckFailed,
    retryAccessCheck,
  } = useAdminAccess();
  const { data: swapEligibility } = useLoserSwapEligibility(isAdminAccessGranted ? matchId : null);
  const canSwapTeams = isAdminAccessGranted && swapEligibility?.ok === true;
  const onSwapTeams = canSwapTeams ? () => setIsSwapTeamsOpen(true) : undefined;
  const { data: editTeamsEligibility } = useEditTeamsEligibility(
    isAdminAccessGranted ? matchId : null
  );
  const editTeamsProps = {
    onEditTeams: isAdminAccessGranted ? () => setIsEditTeamsOpen(true) : undefined,
    canEditTeams: editTeamsEligibility?.ok === true,
    editTeamsBlockedReason: editTeamsEligibility?.reason ?? null,
  };

  const accessProps = {
    canEdit: isAdminAccessGranted,
    accessLoading: isAdminLoading,
    accessCheckFailed,
    onRetryAccessCheck: retryAccessCheck,
  };

  if (isLoading) {
    return (
      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogContent>
          <DialogHeader className="sr-only">
            <DialogTitle>Loading match</DialogTitle>
            <DialogDescription>Loading the match details.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-center p-8">
            <Loader2 className="size-8 animate-spin" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (error || !matchData) {
    return (
      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Error</DialogTitle>
            <DialogDescription className="sr-only">
              The match could not be loaded.
            </DialogDescription>
          </DialogHeader>
          <div className="p-4">
            <p className="text-destructive-text">Failed to load match data. Please try again.</p>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  // One side is empty: a bye, or a match that still waits for a team
  // (matchData.isBye tells them apart). Both open the same editor.
  const isOneSided = !matchData.opponent1 || !matchData.opponent2;
  const byeWinner = matchData.opponent1 || matchData.opponent2;

  const editTeamsDialog =
    matchId !== null ? (
      <EditMatchParticipantsDialog
        open={isEditTeamsOpen}
        onOpenChange={setIsEditTeamsOpen}
        bracketId={bracketId}
        matchId={matchId}
      />
    ) : null;

  const swapTeamsDialog =
    matchId !== null ? (
      <SwapLoserSlotsDialog
        open={isSwapTeamsOpen}
        onOpenChange={setIsSwapTeamsOpen}
        bracketId={bracketId}
        matchId={matchId}
      />
    ) : null;

  if (isOneSided && byeWinner) {
    return (
      <>
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
          <ByeMatchEditor
            byeWinner={byeWinner}
            isBye={matchData.isBye}
            hasOpponent1={Boolean(matchData.opponent1)}
            opponent1Score={opponent1Score}
            opponent2Score={opponent2Score}
            setOpponent1Score={setOpponent1Score}
            setOpponent2Score={setOpponent2Score}
            byeEligible={byeEligible}
            isSaving={isSaving}
            isTogglingStatus={isTogglingStatus}
            onSave={handleSave}
            onClose={requestClose}
            onToggleByeStatus={handleToggleByeStatus}
            status={matchData.status}
            onSwapTeams={onSwapTeams}
            {...editTeamsProps}
            {...accessProps}
          />
        </Dialog>
        {editTeamsDialog}
        {swapTeamsDialog}
      </>
    );
  }

  // Regular match
  return (
    <>
      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <RegularMatchEditor
          opponent1Name={matchData.opponent1?.name || 'Team 1'}
          opponent2Name={matchData.opponent2?.name || 'Team 2'}
          opponent1Score={opponent1Score}
          opponent2Score={opponent2Score}
          setOpponent1Score={setOpponent1Score}
          setOpponent2Score={setOpponent2Score}
          games={matchData.games}
          isSaving={isSaving}
          onSave={handleSave}
          onClose={requestClose}
          {...editTeamsProps}
          status={matchData.status}
          onSwapTeams={onSwapTeams}
          {...accessProps}
        />
      </Dialog>
      {editTeamsDialog}
      {swapTeamsDialog}
    </>
  );
};

export const BracketsManagerMatchEditor = React.memo(BracketsManagerMatchEditorComponent);
