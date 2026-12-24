import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ByeMatchEditor } from '../ByeMatchEditor';
import type { ByeEligibility } from '../useMatchEditorState';

// Inline Dialog mock so portals render in the test tree
vi.mock('@/components/ui/dialog', () => ({
  // Keep the link a real dialog makes between itself and its description.
  DialogContent: ({ children }: { children: React.ReactNode }) => (
    <div role="dialog" aria-describedby="mock-dialog-description">
      {children}
    </div>
  ),
  DialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children: React.ReactNode }) => (
    <p id="mock-dialog-description">{children}</p>
  ),
}));

const readyByeEligibility: ByeEligibility = {
  canToggle: true,
  currentStatus: 2,
  statusName: 'Ready',
};

describe('ByeMatchEditor', () => {
  const defaultProps = {
    byeWinner: { name: 'Team One' },
    isBye: true,
    hasOpponent1: true,
    opponent1Score: 0,
    opponent2Score: 0,
    setOpponent1Score: vi.fn(),
    setOpponent2Score: vi.fn(),
    byeEligible: readyByeEligibility,
    isSaving: false,
    isTogglingStatus: false,
    onSave: vi.fn(),
    onClose: vi.fn(),
    onToggleByeStatus: vi.fn(),
    canEdit: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('offers Edit teams (for example to fill the BYE), with the reason when disabled', () => {
    const onEditTeams = vi.fn();
    const { rerender } = render(
      <ByeMatchEditor {...defaultProps} onEditTeams={onEditTeams} canEditTeams />
    );
    fireEvent.click(screen.getByRole('button', { name: /edit teams/i }));
    expect(onEditTeams).toHaveBeenCalledTimes(1);

    rerender(
      <ByeMatchEditor
        {...defaultProps}
        onEditTeams={onEditTeams}
        canEditTeams={false}
        editTeamsBlockedReason="Edit teams only works on first-round matches of the winners bracket."
      />
    );
    expect(screen.getByRole('button', { name: /edit teams/i })).toBeDisabled();
    expect(
      screen.getByText(
        'Edit teams: Edit teams only works on first-round matches of the winners bracket.'
      )
    ).toBeInTheDocument();
  });

  it('describes the dialog for screen readers', () => {
    render(<ByeMatchEditor {...defaultProps} />);

    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
      "Set the winner's score for this BYE match, or change its status."
    );
  });

  it('asks phones for the number pad on the winner score', () => {
    render(<ByeMatchEditor {...defaultProps} />);

    expect(screen.getByLabelText('Team One Score (Games Won)')).toHaveAttribute(
      'inputmode',
      'numeric'
    );
  });

  it('clamps negative BYE winner score to 0', () => {
    render(<ByeMatchEditor {...defaultProps} />);

    const input = screen.getByLabelText('Team One Score (Games Won)');
    fireEvent.change(input, { target: { value: '-5' } });

    expect(defaultProps.setOpponent1Score).toHaveBeenLastCalledWith(0);
    expect(defaultProps.setOpponent2Score).toHaveBeenLastCalledWith(0);
  });

  it('accepts positive BYE winner score unchanged', () => {
    render(<ByeMatchEditor {...defaultProps} />);

    const input = screen.getByLabelText('Team One Score (Games Won)');
    fireEvent.change(input, { target: { value: '2' } });

    expect(defaultProps.setOpponent1Score).toHaveBeenLastCalledWith(2);
    expect(defaultProps.setOpponent2Score).toHaveBeenLastCalledWith(0);
  });

  it('clamps negative score when winner is opponent2', () => {
    render(
      <ByeMatchEditor {...defaultProps} byeWinner={{ name: 'Team Two' }} hasOpponent1={false} />
    );

    const input = screen.getByLabelText('Team Two Score (Games Won)');
    fireEvent.change(input, { target: { value: '-3' } });

    expect(defaultProps.setOpponent2Score).toHaveBeenLastCalledWith(0);
    expect(defaultProps.setOpponent1Score).toHaveBeenLastCalledWith(0);
  });

  describe('status control', () => {
    const eligibleAt = (currentStatus: number, statusName: string): ByeEligibility => ({
      canToggle: true,
      currentStatus,
      statusName,
    });

    it.each([
      [0, 'Locked'],
      [1, 'Waiting'],
    ])('offers "Unlock to Ready" for status %i (%s)', (status, statusName) => {
      render(<ByeMatchEditor {...defaultProps} byeEligible={eligibleAt(status, statusName)} />);

      expect(screen.getByRole('button', { name: /unlock to ready/i })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /revert to waiting/i })).not.toBeInTheDocument();
    });

    // Ready is the reported bug: reopening the dialog used to hide this control
    // entirely, so an unlocked BYE match could never be put back.
    it.each([
      [2, 'Ready'],
      [3, 'Running'],
    ])('offers "Revert to Waiting" for status %i (%s)', (status, statusName) => {
      render(<ByeMatchEditor {...defaultProps} byeEligible={eligibleAt(status, statusName)} />);

      expect(screen.getByRole('button', { name: /revert to waiting/i })).toBeInTheDocument();
      // Running must never be offered an "unlock", which would downgrade it.
      expect(screen.queryByRole('button', { name: /unlock to ready/i })).not.toBeInTheDocument();
    });

    it('offers both reopen paths for status 4 (Completed)', () => {
      render(<ByeMatchEditor {...defaultProps} byeEligible={eligibleAt(4, 'Completed')} />);

      expect(screen.getByRole('button', { name: /reopen \(safe\)/i })).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /reopen \+ clear downstream/i })
      ).toBeInTheDocument();
    });

    it('reverts without clearing downstream', () => {
      render(<ByeMatchEditor {...defaultProps} byeEligible={eligibleAt(2, 'Ready')} />);

      fireEvent.click(screen.getByRole('button', { name: /revert to waiting/i }));

      expect(defaultProps.onToggleByeStatus).toHaveBeenCalledWith(false);
    });

    it('hides the control entirely when the match is not eligible', () => {
      render(
        <ByeMatchEditor
          {...defaultProps}
          byeEligible={{ canToggle: false, currentStatus: 5, statusName: 'Archived' }}
        />
      );

      expect(screen.queryByText('Match Status Control')).not.toBeInTheDocument();
    });
    it('reopens safely, or clears downstream after a confirm, from a completed zombie match', async () => {
      render(<ByeMatchEditor {...defaultProps} byeEligible={eligibleAt(4, 'Completed')} />);

      fireEvent.click(screen.getByRole('button', { name: /reopen \(safe\)/i }));
      expect(defaultProps.onToggleByeStatus).toHaveBeenLastCalledWith(false);

      fireEvent.click(screen.getByRole('button', { name: /reopen \+ clear downstream/i }));
      // Clearing downstream is destructive: nothing happens until it is confirmed.
      expect(defaultProps.onToggleByeStatus).toHaveBeenCalledTimes(1);
      fireEvent.click(await screen.findByRole('button', { name: 'Reopen and clear' }));
      await waitFor(() => expect(defaultProps.onToggleByeStatus).toHaveBeenLastCalledWith(true));
      // The question closes once the reset has finished.
      await waitFor(() =>
        expect(screen.queryByText('Clear the later matches?')).not.toBeInTheDocument()
      );
    });

    it('does not clear downstream when the confirm is cancelled', async () => {
      render(<ByeMatchEditor {...defaultProps} byeEligible={eligibleAt(4, 'Completed')} />);

      fireEvent.click(screen.getByRole('button', { name: /reopen \+ clear downstream/i }));
      expect(await screen.findByText('Clear the later matches?')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      await waitFor(() =>
        expect(screen.queryByText('Clear the later matches?')).not.toBeInTheDocument()
      );
      expect(defaultProps.onToggleByeStatus).not.toHaveBeenCalled();
    });

    it('unlocks a locked match', () => {
      render(<ByeMatchEditor {...defaultProps} byeEligible={eligibleAt(0, 'Locked')} />);

      fireEvent.click(screen.getByRole('button', { name: /unlock to ready/i }));

      expect(defaultProps.onToggleByeStatus).toHaveBeenCalledWith(false);
    });

    it('disables the status button while a change is being saved', () => {
      render(
        <ByeMatchEditor {...defaultProps} isTogglingStatus byeEligible={eligibleAt(1, 'Waiting')} />
      );

      expect(screen.getByRole('button', { name: /unlock to ready/i })).toBeDisabled();
    });

    it.each([
      [0, /currently locked/i],
      [2, /match is ready/i],
      [3, /bye match is in progress/i],
      [4, /zombie state/i],
    ])('explains what status %i means', (status, text) => {
      render(<ByeMatchEditor {...defaultProps} byeEligible={eligibleAt(status, 'x')} />);

      expect(screen.getByText(text)).toBeInTheDocument();
    });

    // Status buttons and hints use line icons, not emoji. The icons are
    // decoration only, so screen readers read just the words.
    it.each([
      [0, 'Locked'],
      [2, 'Ready'],
      [3, 'Running'],
      [4, 'Completed'],
    ])('shows hidden line icons and no emoji for status %i (%s)', (status, statusName) => {
      render(<ByeMatchEditor {...defaultProps} byeEligible={eligibleAt(status, statusName)} />);

      const control = screen.getByText('Match Status Control').closest('div.bg-muted\\/50');
      expect(control).not.toBeNull();
      expect(control).not.toHaveTextContent(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
      const icons = control?.querySelectorAll('svg') ?? [];
      expect(icons.length).toBeGreaterThan(0);
      icons.forEach((icon) => expect(icon).toHaveAttribute('aria-hidden', 'true'));
    });
  });

  describe('admin view', () => {
    it('shows Award Win and the Cancel button, and no read-only wording', () => {
      render(<ByeMatchEditor {...defaultProps} />);

      expect(screen.getByRole('button', { name: 'Award Win' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
      expect(screen.queryByText(/only admins can save scores/i)).not.toBeInTheDocument();
    });
  });

  // The bracket behind the pop-up says "Bye", with no score and no winner.
  describe.each([
    ['admin', true],
    ['read-only', false],
  ])('words in the %s view', (_view, canEdit) => {
    it('calls a bye a bye, never a win or a forfeit', () => {
      render(<ByeMatchEditor {...defaultProps} canEdit={canEdit} />);

      expect(screen.getByRole('heading')).toHaveTextContent(/^Bye$/);
      expect(screen.getByText('Team One has a bye')).toBeInTheDocument();
      expect(
        screen.getByText('No match to play. They go on to the next round.')
      ).toBeInTheDocument();
      expect(screen.getByRole('dialog')).not.toHaveTextContent(/forfeit|\bwins\b|walkover/i);
    });

    it('says a match with a team still to come is waiting, not a bye', () => {
      render(
        <ByeMatchEditor {...defaultProps} canEdit={canEdit} isBye={false} byeEligible={null} />
      );

      expect(screen.getByRole('heading')).toHaveTextContent(/^Match$/);
      expect(screen.getByText('Team One is waiting for an opponent.')).toBeInTheDocument();
      expect(screen.queryByText(/has a bye|next round/)).not.toBeInTheDocument();
    });
  });

  it('keeps every admin control on a match that waits for a team', () => {
    render(<ByeMatchEditor {...defaultProps} isBye={false} onEditTeams={vi.fn()} canEditTeams />);

    expect(screen.getByRole('button', { name: 'Award Win' })).toBeEnabled();
    expect(screen.getByRole('button', { name: /revert to waiting/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit teams/i })).toBeEnabled();
    expect(screen.getByLabelText('Team One Score (Games Won)')).toBeInTheDocument();
  });

  // A signed-out visitor or a non-admin. Even with a match that can be toggled,
  // none of the bracket-changing buttons may show.
  describe('read-only view (canEdit is false)', () => {
    const readOnlyProps = {
      ...defaultProps,
      canEdit: false,
      opponent1Score: 2,
      byeEligible: { canToggle: true, currentStatus: 4, statusName: 'Completed' },
    };

    it('hides every status button and the status block', () => {
      render(<ByeMatchEditor {...readOnlyProps} />);

      expect(screen.queryByText('Match Status Control')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /reopen/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /unlock to ready/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /revert to waiting/i })).not.toBeInTheDocument();
    });

    it.each([true, false])('shows no score and no Award Win (a bye: %s)', (isBye) => {
      render(<ByeMatchEditor {...readOnlyProps} isBye={isBye} />);

      expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Award Win' })).not.toBeInTheDocument();
      expect(screen.queryByText(/Games Won/)).not.toBeInTheDocument();
      expect(screen.queryByText('2')).not.toBeInTheDocument();
    });

    it('does not offer Edit teams or Move team', () => {
      render(
        <ByeMatchEditor
          {...readOnlyProps}
          onEditTeams={vi.fn()}
          onSwapTeams={vi.fn()}
          canEditTeams
        />
      );

      expect(screen.queryByRole('button', { name: /edit teams/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /move team/i })).not.toBeInTheDocument();
    });

    it('says only admins can save, describes the pop-up, and closes through Close', () => {
      render(<ByeMatchEditor {...readOnlyProps} />);

      expect(
        screen.getByText('Only admins can save scores. Sign in as an admin to edit.')
      ).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
        'This match has no score. Only admins can change it.'
      );
      expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
      expect(screen.queryByText(/editable/i)).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
      expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['toggle information', readOnlyProps.byeEligible],
      ['the saved status only', null],
    ])('shows no status on a finished bye (%s)', (_source, byeEligible) => {
      render(<ByeMatchEditor {...readOnlyProps} byeEligible={byeEligible} status={4} />);

      expect(screen.getByText('Team One has a bye')).toBeInTheDocument();
      expect(screen.queryByText('Completed')).not.toBeInTheDocument();
      expect(screen.queryByText(/final score recorded/i)).not.toBeInTheDocument();
    });

    it('shows the saved status of a waiting match when there is no toggle information', () => {
      render(<ByeMatchEditor {...readOnlyProps} isBye={false} byeEligible={null} status={1} />);

      expect(screen.getByText('Waiting')).toBeInTheDocument();
    });

    it('stays silent while the admin check runs, and offers a retry when it failed', () => {
      const onRetryAccessCheck = vi.fn();
      const { rerender } = render(<ByeMatchEditor {...readOnlyProps} accessLoading />);
      expect(screen.queryByText(/only admins can save scores/i)).not.toBeInTheDocument();

      rerender(
        <ByeMatchEditor
          {...readOnlyProps}
          accessCheckFailed
          onRetryAccessCheck={onRetryAccessCheck}
        />
      );
      expect(screen.getByText('Could not check admin access.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(onRetryAccessCheck).toHaveBeenCalledTimes(1);
    });
  });
});
