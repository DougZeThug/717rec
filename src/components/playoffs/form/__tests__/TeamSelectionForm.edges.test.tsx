import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TeamSelectionForm } from '../bracket-teams/components/TeamSelectionForm';
import type { BracketFormStateResult, ProcessedTeam } from '../bracket-teams/types';

const { mockUseFormStateManager } = vi.hoisted(() => ({ mockUseFormStateManager: vi.fn() }));

vi.mock('../bracket-teams/hooks/useFormStateManager', () => ({
  useFormStateManager: mockUseFormStateManager,
}));

const team = (overrides: Partial<ProcessedTeam>) =>
  ({ id: 'team-1', name: 'Team Alpha', seed: 1, ...overrides }) as ProcessedTeam;

const formState = (overrides: Partial<BracketFormStateResult> = {}) =>
  ({
    selected: new Set(['team-1']),
    selectedArray: ['team-1'],
    count: 1,
    handleTeamToggle: vi.fn(),
    clearSelection: vi.fn(),
    canSelectMore: true,
    isAtMaximum: false,
    hasSelection: true,
    isValid: false,
    isComplete: false,
    hasError: false,
    hasWarning: false,
    errorMessage: null,
    warningMessage: null,
    statusMessage: 'Pick more teams',
    progress: { percentage: 10 },
    ...overrides,
  }) as BracketFormStateResult;

const manager = (overrides: Record<string, unknown> = {}) => ({
  syncedTeams: [team({})],
  hasUnsavedChanges: false,
  canSave: true,
  saveAllChanges: vi.fn(),
  cancelAllChanges: vi.fn(),
  seedManagementState: { state: { pendingChanges: new Set<string>(), mode: 'auto' } },
  ...overrides,
});

type FormProps = React.ComponentProps<typeof TeamSelectionForm>;

const renderForm = (props: Partial<FormProps> = {}) =>
  render(
    <MemoryRouter>
      <TeamSelectionForm
        teams={[team({})]}
        formState={formState()}
        maxTeams={16}
        minTeams={2}
        {...props}
      />
    </MemoryRouter>
  );

describe('TeamSelectionForm edge cases', () => {
  beforeEach(() => {
    mockUseFormStateManager.mockReturnValue(manager());
  });

  it('fills every gap in a partial form state with a safe default', async () => {
    renderForm({ formState: {} as BracketFormStateResult });

    expect(screen.getByText('Ready to select teams')).toBeInTheDocument();
    expect(screen.getByText('0/16')).toBeInTheDocument();
    // With no toggle handler a tap does nothing, and nothing breaks.
    await userEvent.click(screen.getByRole('button', { name: /Team Alpha/ }));
    expect(screen.getByText('0/16')).toBeInTheDocument();
  });

  it('counts no teams when the team list is not a list', () => {
    mockUseFormStateManager.mockReturnValue(manager({ syncedTeams: [] }));
    renderForm({ teams: null as unknown as ProcessedTeam[] });

    expect(screen.getByText('Available Teams (0)')).toBeInTheDocument();
  });

  it('says the bracket is ready once the minimum is met, until the maximum', () => {
    const { unmount } = renderForm({ formState: formState({ count: 2 }) });
    const ready = screen.getByText(/Ready to create bracket/);
    // A hidden line icon, not a text tick, so screen readers read only the words.
    expect(ready).not.toHaveTextContent('✓');
    expect(ready.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    unmount();

    renderForm({ formState: formState({ count: 16, isAtMaximum: true }) });
    expect(screen.queryByText(/Ready to create bracket/)).not.toBeInTheDocument();
  });

  it('marks a team with a seed conflict, a pending seed, a logo or no name', () => {
    mockUseFormStateManager.mockReturnValue(
      manager({
        syncedTeams: [
          { name: 'No id' },
          team({ logoUrl: '/logo.png' }),
          team({ id: 'team-2', name: '' }),
          team({ id: 'team-3', name: 'Team Gamma' }),
        ],
        seedManagementState: {
          state: { pendingChanges: new Set(['team-1']), mode: 'manual' },
        },
      })
    );
    renderForm({
      formState: formState({ canSelectMore: false }),
      divisionId: 'div-1',
      seedValidation: {
        isValid: false,
        conflicts: [{ team_id: 'team-1' }],
      } as unknown as FormProps['seedValidation'],
    });

    // A team with no id is skipped.
    expect(screen.queryByText('No id')).not.toBeInTheDocument();

    // Picked, with a logo: still on, so it can be taken out.
    const picked = screen.getByRole('button', { name: /Team Alpha/ });
    expect(picked).toContainElement(screen.getByAltText('Team Alpha logo'));
    expect(picked).toBeEnabled();

    // Not picked while the bracket is full: greyed out and off.
    expect(screen.getByRole('button', { name: /Unnamed Team/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Team Gamma/ })).toHaveClass('opacity-50');
  });

  // Paper tabs are wide mono caps: on a phone the labels wrap, not overflow.
  it('lets the two tab labels wrap', () => {
    renderForm();

    expect(screen.getByRole('tab', { name: /Select Teams/ })).toHaveClass('whitespace-normal');
    expect(screen.getByRole('tab', { name: /Manage Seeds/ })).toHaveClass('whitespace-normal');
  });
});
