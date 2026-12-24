import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const mockHandleSave = vi.fn();
const mockHandleToggleByeStatus = vi.fn();
const mockOnClose = vi.fn();
const mockHandleOpenChange = vi.fn();

type Opponent = { id: number; team_id: string; name: string; score: number; result: string | null };
type MockMatchData = {
  id: number;
  status: number;
  isBye: boolean;
  opponent1: Opponent | null;
  opponent2: Opponent | null;
  games: unknown[];
};
interface MockEditorState {
  matchData: MockMatchData | null;
  isLoading: boolean;
  error: Error | null;
  opponent1Score: number;
  setOpponent1Score: ReturnType<typeof vi.fn>;
  opponent2Score: number;
  setOpponent2Score: ReturnType<typeof vi.fn>;
  isSaving: boolean;
  isTogglingStatus: boolean;
  byeEligible: null;
  handleOpenChange: ReturnType<typeof vi.fn>;
  handleSave: ReturnType<typeof vi.fn>;
  handleToggleByeStatus: ReturnType<typeof vi.fn>;
}

// Mutable factory to override per-test
let mockEditorState: MockEditorState = {
  matchData: null,
  isLoading: false,
  error: null,
  opponent1Score: 0,
  setOpponent1Score: vi.fn(),
  opponent2Score: 0,
  setOpponent2Score: vi.fn(),
  isSaving: false,
  isTogglingStatus: false,
  byeEligible: null,
  handleOpenChange: mockHandleOpenChange,
  handleSave: mockHandleSave,
  handleToggleByeStatus: mockHandleToggleByeStatus,
};

vi.mock('@/components/playoffs/match-score-editor/useMatchEditorState', () => ({
  useMatchEditorState: () => mockEditorState,
}));

vi.mock('@/hooks/playoffs/usePlayoffTeams', () => ({
  usePlayoffTeams: () => ({ data: [] }),
}));

vi.mock('@/components/playoffs/admin/EditMatchParticipantsDialog', () => ({
  default: ({ open }: { open: boolean }) =>
    open ? <div data-testid="edit-participants-dialog" /> : null,
}));

// The admin-only actions (losers-bracket swap, Edit teams) need auth and
// react-query (eligibility) — stub them; tests default to "not an admin".
let mockIsAdmin = false;
let mockAdminLoading = false;
let mockAccessCheckFailed = false;
const mockRetryAccessCheck = vi.fn();
vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({
    isAdminAccessGranted: mockIsAdmin,
    isLoading: mockAdminLoading,
    accessCheckFailed: mockAccessCheckFailed,
    retryAccessCheck: mockRetryAccessCheck,
  }),
}));

let mockEditTeamsEligibility: { ok: boolean; reason: string | null } | undefined;
vi.mock('@/hooks/playoffs/useEditTeams', () => ({
  useEditTeamsEligibility: () => ({ data: mockEditTeamsEligibility }),
}));

vi.mock('@/hooks/playoffs/usePlayoffLoserSwap', () => ({
  useLoserSwapEligibility: () => ({ data: undefined, isLoading: false }),
  usePlayoffSwapLoserSlots: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock('@/components/playoffs/admin/SwapLoserSlotsDialog', () => ({
  default: ({ open }: { open: boolean }) =>
    open ? <div data-testid="swap-loser-slots-dialog" /> : null,
}));

vi.mock('@/components/playoffs/match-score-editor/ByeMatchEditor', () => ({
  ByeMatchEditor: ({
    isBye,
    onClose,
    onEditTeams,
    canEdit,
    accessLoading,
    accessCheckFailed,
    onRetryAccessCheck,
  }: {
    isBye: boolean;
    onClose: () => void;
    onEditTeams?: () => void;
    canEdit: boolean;
    accessLoading?: boolean;
    accessCheckFailed?: boolean;
    onRetryAccessCheck?: () => void;
  }) => (
    <div
      data-testid="bye-match-editor"
      data-is-bye={String(isBye)}
      data-has-edit-teams={String(Boolean(onEditTeams))}
      data-can-edit={String(canEdit)}
      data-access-loading={String(Boolean(accessLoading))}
      data-access-failed={String(Boolean(accessCheckFailed))}
    >
      <button data-testid="bye-retry" onClick={onRetryAccessCheck}>
        Retry
      </button>
      <button data-testid="bye-close" onClick={onClose}>
        Close
      </button>
      <button data-testid="bye-edit-teams" onClick={onEditTeams}>
        Edit teams
      </button>
    </div>
  ),
}));

vi.mock('@/components/playoffs/match-score-editor/RegularMatchEditor', () => ({
  RegularMatchEditor: ({
    opponent1Name,
    opponent2Name,
    canEditTeams,
    editTeamsBlockedReason,
    onEditTeams,
    onClose,
    canEdit,
    accessLoading,
    accessCheckFailed,
    onRetryAccessCheck,
  }: {
    canEdit: boolean;
    accessLoading?: boolean;
    accessCheckFailed?: boolean;
    onRetryAccessCheck?: () => void;
    opponent1Name: string;
    opponent2Name: string;
    canEditTeams: boolean;
    editTeamsBlockedReason?: string | null;
    onEditTeams?: () => void;
    onClose: () => void;
  }) => (
    <div
      data-testid="regular-match-editor"
      data-can-edit-teams={String(canEditTeams)}
      data-edit-teams-reason={editTeamsBlockedReason ?? ''}
      data-has-edit-teams={String(Boolean(onEditTeams))}
      data-can-edit={String(canEdit)}
      data-access-loading={String(Boolean(accessLoading))}
      data-access-failed={String(Boolean(accessCheckFailed))}
    >
      <button data-testid="regular-retry" onClick={onRetryAccessCheck}>
        Retry
      </button>
      <span data-testid="opp1-name">{opponent1Name}</span>
      <span data-testid="opp2-name">{opponent2Name}</span>
      <button data-testid="edit-teams-btn" onClick={onEditTeams}>
        Edit Teams
      </button>
      <button data-testid="regular-close" onClick={onClose}>
        Close
      </button>
    </div>
  ),
}));

// Inline Dialog mock so portals render in the test tree
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }: { children: React.ReactNode; open: boolean }) =>
    open ? <div role="dialog">{children}</div> : null,
  DialogContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
}));

// ─── Import after mocks ───────────────────────────────────────────────────────

import { BracketsManagerMatchEditor } from '../BracketsManagerMatchEditor';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const defaultEditorState = {
  matchData: null,
  isLoading: false,
  error: null,
  opponent1Score: 0,
  setOpponent1Score: vi.fn(),
  opponent2Score: 0,
  setOpponent2Score: vi.fn(),
  isSaving: false,
  isTogglingStatus: false,
  byeEligible: null,
  handleOpenChange: mockHandleOpenChange,
  handleSave: mockHandleSave,
  handleToggleByeStatus: mockHandleToggleByeStatus,
};

const makeMatchData = (overrides: Partial<MockMatchData> = {}): MockMatchData => ({
  id: 5,
  status: 1,
  isBye: false,
  opponent1: { id: 1, team_id: 't1', name: 'Team One', score: 0, result: null },
  opponent2: { id: 2, team_id: 't2', name: 'Team Two', score: 0, result: null },
  games: [],
  ...overrides,
});

const defaultProps = {
  matchId: 5,
  bracketId: 'bracket-1',
  isOpen: true,
  onClose: mockOnClose,
};

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('BracketsManagerMatchEditor', () => {
  beforeEach(() => {
    mockIsAdmin = false;
    mockAdminLoading = false;
    mockAccessCheckFailed = false;
    mockEditTeamsEligibility = undefined;
    vi.clearAllMocks();
    mockEditorState = { ...defaultEditorState };
  });

  it('does not render when isOpen is false', () => {
    mockEditorState = { ...defaultEditorState, matchData: makeMatchData() };
    render(<BracketsManagerMatchEditor {...defaultProps} isOpen={false} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders loading spinner when isLoading is true', () => {
    mockEditorState = { ...defaultEditorState, isLoading: true };
    render(<BracketsManagerMatchEditor {...defaultProps} />);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(document.querySelector('.animate-spin')).toBeInTheDocument();
  });

  it('renders error message when error is truthy and matchData is null', () => {
    mockEditorState = { ...defaultEditorState, error: new Error('Not found'), matchData: null };
    render(<BracketsManagerMatchEditor {...defaultProps} />);

    expect(screen.getByText('Failed to load match data. Please try again.')).toBeInTheDocument();
  });

  it('renders error message when matchData is null and no error', () => {
    mockEditorState = { ...defaultEditorState, matchData: null };
    render(<BracketsManagerMatchEditor {...defaultProps} />);

    expect(screen.getByText('Failed to load match data. Please try again.')).toBeInTheDocument();
  });

  describe('BYE match', () => {
    it('renders ByeMatchEditor when opponent2 is missing', () => {
      mockEditorState = {
        ...defaultEditorState,
        matchData: makeMatchData({ opponent2: null }),
      };
      render(<BracketsManagerMatchEditor {...defaultProps} />);

      expect(screen.getByTestId('bye-match-editor')).toBeInTheDocument();
      expect(screen.queryByTestId('regular-match-editor')).not.toBeInTheDocument();
    });

    it('renders ByeMatchEditor when opponent1 is missing', () => {
      mockEditorState = {
        ...defaultEditorState,
        matchData: makeMatchData({ opponent1: null }),
      };
      render(<BracketsManagerMatchEditor {...defaultProps} />);

      expect(screen.getByTestId('bye-match-editor')).toBeInTheDocument();
    });

    it.each([true, false])('passes on whether the empty side is a bye (%s)', (isBye) => {
      mockEditorState = {
        ...defaultEditorState,
        matchData: makeMatchData({ opponent2: null, isBye }),
      };
      render(<BracketsManagerMatchEditor {...defaultProps} />);

      expect(screen.getByTestId('bye-match-editor').dataset.isBye).toBe(String(isBye));
    });
  });

  describe('regular match', () => {
    it('renders RegularMatchEditor when both opponents are present', () => {
      mockEditorState = { ...defaultEditorState, matchData: makeMatchData() };
      render(<BracketsManagerMatchEditor {...defaultProps} />);

      expect(screen.getByTestId('regular-match-editor')).toBeInTheDocument();
      expect(screen.queryByTestId('bye-match-editor')).not.toBeInTheDocument();
    });

    it('passes opponent names to RegularMatchEditor', () => {
      mockEditorState = { ...defaultEditorState, matchData: makeMatchData() };
      render(<BracketsManagerMatchEditor {...defaultProps} />);

      expect(screen.getByTestId('opp1-name').textContent).toBe('Team One');
      expect(screen.getByTestId('opp2-name').textContent).toBe('Team Two');
    });

    it('enables Edit teams when the match can be edited', () => {
      mockIsAdmin = true;
      mockEditTeamsEligibility = { ok: true, reason: null };
      mockEditorState = { ...defaultEditorState, matchData: makeMatchData({ status: 2 }) };
      render(<BracketsManagerMatchEditor {...defaultProps} />);

      expect(screen.getByTestId('regular-match-editor').dataset.canEditTeams).toBe('true');
    });

    it('disables Edit teams with the reason when the match cannot be edited', () => {
      mockIsAdmin = true;
      mockEditTeamsEligibility = {
        ok: false,
        reason: "This match has already been played, so its teams can't change.",
      };
      mockEditorState = { ...defaultEditorState, matchData: makeMatchData({ status: 4 }) };
      render(<BracketsManagerMatchEditor {...defaultProps} />);

      const editor = screen.getByTestId('regular-match-editor');
      expect(editor.dataset.canEditTeams).toBe('false');
      expect(editor.dataset.editTeamsReason).toBe(
        "This match has already been played, so its teams can't change."
      );
    });

    it('offers Edit teams to admins only', () => {
      mockEditorState = { ...defaultEditorState, matchData: makeMatchData({ status: 1 }) };
      const { unmount } = render(<BracketsManagerMatchEditor {...defaultProps} />);
      expect(screen.getByTestId('regular-match-editor').dataset.hasEditTeams).toBe('false');
      unmount();

      mockIsAdmin = true;
      render(<BracketsManagerMatchEditor {...defaultProps} />);
      expect(screen.getByTestId('regular-match-editor').dataset.hasEditTeams).toBe('true');
    });

    it('opens the Edit teams dialog when an admin presses Edit teams', () => {
      mockIsAdmin = true;
      mockEditorState = { ...defaultEditorState, matchData: makeMatchData({ opponent2: null }) };
      render(<BracketsManagerMatchEditor {...defaultProps} />);
      expect(screen.queryByTestId('edit-participants-dialog')).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId('bye-edit-teams'));

      expect(screen.getByTestId('edit-participants-dialog')).toBeInTheDocument();
    });

    it('offers Edit teams on a BYE match too, for admins', () => {
      mockIsAdmin = true;
      mockEditorState = { ...defaultEditorState, matchData: makeMatchData({ opponent2: null }) };
      render(<BracketsManagerMatchEditor {...defaultProps} />);
      expect(screen.getByTestId('bye-match-editor').dataset.hasEditTeams).toBe('true');
    });
  });

  // Only an admin can save. The database refuses anyone else's write without an
  // error, so the editors get canEdit and show a read-only view instead of a
  // Save that would report success and bring the old score back.
  describe('who can edit', () => {
    it.each([
      ['regular', makeMatchData(), 'regular-match-editor'],
      ['BYE', makeMatchData({ opponent2: null }), 'bye-match-editor'],
    ])('lets an admin edit a %s match', (_name, matchData, testId) => {
      mockIsAdmin = true;
      mockEditorState = { ...defaultEditorState, matchData };
      render(<BracketsManagerMatchEditor {...defaultProps} />);

      expect(screen.getByTestId(testId).dataset.canEdit).toBe('true');
      expect(screen.getByTestId(testId).dataset.accessLoading).toBe('false');
      expect(screen.getByTestId(testId).dataset.accessFailed).toBe('false');
    });

    it.each([
      ['regular', makeMatchData(), 'regular-match-editor'],
      ['BYE', makeMatchData({ opponent2: null }), 'bye-match-editor'],
    ])('makes a %s match read-only for a non-admin', (_name, matchData, testId) => {
      mockEditorState = { ...defaultEditorState, matchData };
      render(<BracketsManagerMatchEditor {...defaultProps} />);

      expect(screen.getByTestId(testId).dataset.canEdit).toBe('false');
      expect(screen.getByTestId(testId).dataset.accessLoading).toBe('false');
      expect(screen.getByTestId(testId).dataset.accessFailed).toBe('false');
    });

    it('is read-only, and tells the editor the check is still running, while access loads', () => {
      mockAdminLoading = true;
      mockEditorState = { ...defaultEditorState, matchData: makeMatchData() };
      render(<BracketsManagerMatchEditor {...defaultProps} />);

      const editor = screen.getByTestId('regular-match-editor');
      expect(editor.dataset.canEdit).toBe('false');
      expect(editor.dataset.accessLoading).toBe('true');
    });

    it('is read-only when the admin check failed, and Try again retries the check', () => {
      mockAccessCheckFailed = true;
      mockEditorState = { ...defaultEditorState, matchData: makeMatchData() };
      render(<BracketsManagerMatchEditor {...defaultProps} />);

      const editor = screen.getByTestId('regular-match-editor');
      expect(editor.dataset.canEdit).toBe('false');
      expect(editor.dataset.accessFailed).toBe('true');

      fireEvent.click(screen.getByTestId('regular-retry'));
      expect(mockRetryAccessCheck).toHaveBeenCalledTimes(1);
    });

    it('passes the retry to a BYE match editor too', () => {
      mockAccessCheckFailed = true;
      mockEditorState = { ...defaultEditorState, matchData: makeMatchData({ opponent2: null }) };
      render(<BracketsManagerMatchEditor {...defaultProps} />);

      expect(screen.getByTestId('bye-match-editor').dataset.accessFailed).toBe('true');
      fireEvent.click(screen.getByTestId('bye-retry'));
      expect(mockRetryAccessCheck).toHaveBeenCalledTimes(1);
    });
  });

  // Cancel goes through the same guarded close as a tap outside or Escape
  // (useMatchEditorState.handleOpenChange), never straight to onClose: that
  // would throw typed scores away without asking.
  describe('Cancel', () => {
    it('asks through the guarded close on a BYE match', () => {
      mockEditorState = {
        ...defaultEditorState,
        matchData: makeMatchData({ opponent2: null }),
      };
      render(<BracketsManagerMatchEditor {...defaultProps} onClose={mockOnClose} />);

      screen.getByTestId('bye-close').click();
      expect(mockHandleOpenChange).toHaveBeenCalledWith(false);
      expect(mockOnClose).not.toHaveBeenCalled();
    });

    it('asks through the guarded close on a regular match', () => {
      mockEditorState = { ...defaultEditorState, matchData: makeMatchData() };
      render(<BracketsManagerMatchEditor {...defaultProps} onClose={mockOnClose} />);

      screen.getByTestId('regular-close').click();
      expect(mockHandleOpenChange).toHaveBeenCalledWith(false);
      expect(mockOnClose).not.toHaveBeenCalled();
    });
  });
});
