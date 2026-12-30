import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const mockSubmitScore = vi.fn();

vi.mock('@/hooks/usePendingScoresMatches', () => ({
  usePendingScoresMatches: () => ({
    submitScore: mockSubmitScore,
    isUnconfirmed: false,
  }),
}));

// Its own tests: YourNight.reportGate.test.tsx.
vi.mock('@/hooks/live-scoring/useReportGate', () => ({
  useReportGate: () => ({
    block: null,
    phase: 'idle',
    confirm: () => Promise.resolve(true),
    stop: () => undefined,
    recheck: () => Promise.resolve(),
    canOpenGames: true,
  }),
}));

vi.mock('../utils', () => ({
  formatDate: (_d: string) => '01/04/2025',
  formatTime: (_d: string) => '6:30 PM',
}));

// The props the modal hands to ResponsiveDialog, so a test can fire the Esc /
// overlay / swipe close (onOpenChange) that no button in the form reaches.
const dialogProps = vi.hoisted(() => ({
  current: {} as { onOpenChange?: (open: boolean) => void; dismissible?: boolean },
}));

// Make ResponsiveDialog always render its children so we can test form content
vi.mock('@/components/ui/responsive-dialog', () => ({
  ResponsiveDialog: ({
    children,
    open,
    onOpenChange,
    dismissible,
  }: {
    children: React.ReactNode;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    dismissible?: boolean;
  }) => {
    dialogProps.current = { onOpenChange, dismissible };
    return open ? <div role="dialog">{children}</div> : null;
  },
  ResponsiveDialogContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ResponsiveDialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ResponsiveDialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  ResponsiveDialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
  ResponsiveDialogFooter: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// ─── Import after mocks ───────────────────────────────────────────────────────

import { PendingMatch } from '@/hooks/usePendingScoresMatches';
import { expectNoAxeViolations } from '@/test/a11y';

import { ScoreSubmissionModal } from '../ScoreSubmissionModal';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const mockMatch: PendingMatch = {
  id: 'match-1',
  team1_id: 'team-a',
  team2_id: 'team-b',
  team1_name: 'Team Alpha',
  team2_name: 'Team Beta',
  team1_logo: null,
  team2_logo: null,
  date: '2025-01-04T23:30:00Z',
  location: 'Court 1',
};

const renderModal = (props: Partial<{ open: boolean; onClose: () => void }> = {}) => {
  const onClose = props.onClose ?? vi.fn();
  return {
    onClose,
    ...render(
      <ScoreSubmissionModal match={mockMatch} open={props.open ?? true} onClose={onClose} />
    ),
  };
};

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('ScoreSubmissionModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSubmitScore.mockResolvedValue(true);
  });

  it('has no WCAG 2 A/AA axe violations', async () => {
    const { container } = renderModal();

    await expectNoAxeViolations(container);
  });

  it('says a correction is a new report that does not replace the first', () => {
    render(<ScoreSubmissionModal match={mockMatch} isCorrection open onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Send a correction' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'You already sent a report for this match. This goes in as a new report. It does not replace the first one.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText('Report Match Score')).not.toBeInTheDocument();
  });

  it('renders team names from the match prop', () => {
    renderModal();
    expect(screen.getByText('Team Alpha')).toBeInTheDocument();
    expect(screen.getByText('Team Beta')).toBeInTheDocument();
  });

  it('gives each name its own logo, and a name without one no picture', () => {
    render(
      <ScoreSubmissionModal
        match={{ ...mockMatch, team2_logo: 'https://example.com/beta.png' }}
        open
        onClose={vi.fn()}
      />
    );
    expect(screen.getAllByRole('img')).toEqual([
      screen.getByRole('img', { name: 'Team Beta logo' }),
    ]);
    // The logo keeps its size, and a word wider than the sheet breaks.
    expect(screen.getByRole('img')).toHaveClass('shrink-0');
    expect(screen.getByText('Team Alpha')).toHaveClass('min-w-0', 'break-words');
  });

  it('renders formatted date and time', () => {
    renderModal();
    expect(screen.getByText(/01\/04\/2025/)).toBeInTheDocument();
    expect(screen.getByText(/6:30 PM/)).toBeInTheDocument();
  });

  // "Court N" is the scheduler's count, not the board the teams played on.
  it('never prints the stored court number', () => {
    renderModal();
    expect(screen.getByText(/01\/04\/2025/)).toBeInTheDocument();
    expect(screen.queryByText(/Court/)).not.toBeInTheDocument();
  });

  it('does not render when open is false', () => {
    renderModal({ open: false });
    expect(screen.queryByText('Team Alpha')).not.toBeInTheDocument();
  });

  it('shows validation error when submitter_name is empty', async () => {
    renderModal();

    // Fill message but leave name empty
    await userEvent.type(
      screen.getByPlaceholderText(/e\.g\., Team Alpha beat/i),
      'Team Alpha won 2-1'
    );

    await userEvent.click(screen.getByRole('button', { name: /submit report/i }));

    await waitFor(() => {
      expect(screen.getByText('Your name is required')).toBeInTheDocument();
    });
    expect(mockSubmitScore).not.toHaveBeenCalled();
  });

  it('shows validation error when message is empty', async () => {
    renderModal();

    await userEvent.type(screen.getByPlaceholderText('Enter your name'), 'John Doe');

    await userEvent.click(screen.getByRole('button', { name: /submit report/i }));

    await waitFor(() => {
      expect(screen.getByText('Score report is required')).toBeInTheDocument();
    });
    expect(mockSubmitScore).not.toHaveBeenCalled();
  });

  it('calls submitScore with match id and form data on valid submit', async () => {
    renderModal();

    await userEvent.type(screen.getByPlaceholderText('Enter your name'), 'John Doe');
    // Use exact placeholder to avoid matching the longer message textarea
    await userEvent.type(screen.getByPlaceholderText('e.g., Team Alpha'), 'Team Alpha');
    await userEvent.type(
      screen.getByPlaceholderText(/e\.g\., Team Alpha beat/i),
      'Team Alpha won 2-1'
    );

    await userEvent.click(screen.getByRole('button', { name: /submit report/i }));

    await waitFor(() => {
      expect(mockSubmitScore).toHaveBeenCalledWith('match-1', {
        submitter_name: 'John Doe',
        submitter_team: 'Team Alpha',
        message: 'Team Alpha won 2-1',
      });
    });
  });

  it('calls onClose after successful submission', async () => {
    const { onClose } = renderModal();

    await userEvent.type(screen.getByPlaceholderText('Enter your name'), 'Jane');
    await userEvent.type(
      screen.getByPlaceholderText(/e\.g\., Team Alpha beat/i),
      'Great match, 2-1'
    );

    await userEvent.click(screen.getByRole('button', { name: /submit report/i }));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('does not call onClose when submitScore returns false', async () => {
    mockSubmitScore.mockResolvedValue(false);
    const { onClose } = renderModal();

    await userEvent.type(screen.getByPlaceholderText('Enter your name'), 'Jane');
    await userEvent.type(
      screen.getByPlaceholderText(/e\.g\., Team Alpha beat/i),
      'Great match, 2-1'
    );

    await userEvent.click(screen.getByRole('button', { name: /submit report/i }));

    await waitFor(() => {
      expect(mockSubmitScore).toHaveBeenCalled();
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('cancel button calls onClose', async () => {
    const { onClose } = renderModal();
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it('holds Submit, Cancel and the text while the report goes out, and says so only then', async () => {
    mockSubmitScore.mockReturnValue(new Promise(() => undefined));
    const { onClose } = renderModal();
    const said: string[] = [];
    const status = screen.getByRole('status');
    const watch = new MutationObserver(() => said.push(status.textContent));
    watch.observe(status, { childList: true, characterData: true, subtree: true });

    // Not sent: the form is empty.
    await userEvent.click(screen.getByRole('button', { name: /submit report/i }));
    expect(await screen.findAllByText(/required/i)).not.toHaveLength(0);
    expect(said).not.toContain('Sending your report.');

    await userEvent.type(screen.getByPlaceholderText('Enter your name'), 'Sam');
    await userEvent.type(screen.getByPlaceholderText(/e\.g\., Team Alpha beat/i), 'Alpha won 2-1');
    await userEvent.click(screen.getByRole('button', { name: /submit report/i }));

    const submit = await screen.findByRole('button', { name: 'Sending...' });
    watch.disconnect();
    // Not `disabled`: that would drop the keyboard focus.
    expect(submit).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Sending your report.');
    expect(screen.getByPlaceholderText('Enter your name')).toHaveAttribute('readonly');
    const cancel = screen.getByRole('button', { name: /cancel/i });
    expect(cancel).not.toBeDisabled();
    expect(cancel).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(cancel);
    expect(onClose).not.toHaveBeenCalled();
  });

  // The form checks its fields before the request starts. A second tap in
  // that gap, or while the request was out, sent a second report.
  it('sends one report however fast Submit is pressed twice', async () => {
    let finishSend: (ok: boolean) => void = () => undefined;
    mockSubmitScore.mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          finishSend = resolve;
        })
    );
    const user = userEvent.setup();
    renderModal();
    await user.type(screen.getByPlaceholderText('Enter your name'), 'Jane');
    await user.type(screen.getByPlaceholderText(/e\.g\., Team Alpha beat/i), 'Great match, 2-1');

    const submit = screen.getByRole('button', { name: /submit report/i });
    await user.dblClick(submit);
    await user.click(submit);

    await waitFor(() => expect(mockSubmitScore).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Sending...' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(dialogProps.current.dismissible).toBe(false);

    await act(() => {
      finishSend(true);
      return Promise.resolve();
    });
    expect(mockSubmitScore).toHaveBeenCalledTimes(1);
  });

  describe('while the report is being sent', () => {
    it('ignores Esc, overlay and swipe closes and keeps what was typed', async () => {
      mockSubmitScore.mockReturnValue(new Promise(() => undefined));
      const { onClose } = renderModal();
      await userEvent.type(screen.getByPlaceholderText('Enter your name'), 'Sam');
      await userEvent.type(
        screen.getByPlaceholderText(/e\.g\., Team Alpha beat/i),
        'Alpha won 2-1'
      );
      await userEvent.click(screen.getByRole('button', { name: /submit report/i }));
      await screen.findByRole('button', { name: 'Sending...' });

      act(() => dialogProps.current.onOpenChange?.(false));

      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByPlaceholderText('Enter your name')).toHaveValue('Sam');
      expect(dialogProps.current.dismissible).toBe(false);
    });

    it('closes on Esc, overlay and swipe once sending is done', () => {
      const { onClose } = renderModal();

      expect(dialogProps.current.dismissible).toBe(true);
      act(() => dialogProps.current.onOpenChange?.(false));

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
