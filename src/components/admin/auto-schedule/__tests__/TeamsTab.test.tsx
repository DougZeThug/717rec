import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TeamsTab from '../tabs/TeamsTab';

vi.mock('@/components/admin/batch-matches/auto-schedule/SchedulePreview', () => ({
  default: () => <div data-testid="schedule-preview">Schedule Preview</div>,
}));

// What the mocked Manual Assignment tab hands back when its button is pressed.
const manual = vi.hoisted(() => ({
  payload: { Late: [{ id: 'team-c', name: 'Team C' }] } as Record<
    string,
    Array<{ id: string; name: string }>
  >,
}));

vi.mock('@/components/admin/batch-matches/auto-schedule/InteractiveSchedulePreview', () => ({
  default: ({ onTeamUpdate }: { onTeamUpdate: (teams: Record<string, unknown[]>) => void }) => (
    <div data-testid="interactive-preview">
      Interactive Preview
      <button onClick={() => onTeamUpdate({ Early: [{ id: 'team-b', name: 'Team B' }] })}>
        Move Team B
      </button>
    </div>
  ),
}));

vi.mock('@/components/admin/auto-schedule/ManualTeamAssignment', () => ({
  default: ({
    onTeamsAssigned,
  }: {
    onTeamsAssigned: (teams: Record<string, unknown[]>) => void;
  }) => <button onClick={() => onTeamsAssigned(manual.payload)}>Add Team C</button>,
}));

type WarningDisplayProps = {
  oddBlocks?: number;
  unmatchedTeams?: number;
  insufficientBlocks?: string[];
  dualMatchMode?: boolean;
};

vi.mock('@/components/admin/batch-matches/auto-schedule/WarningDisplay', () => ({
  WarningDisplay: ({
    oddBlocks,
    unmatchedTeams,
    insufficientBlocks = [],
    dualMatchMode,
  }: WarningDisplayProps) => (
    <div data-testid="warning-display">
      odd:{oddBlocks}|unmatched:{unmatchedTeams}|insufficient:{insufficientBlocks.length}|dual:
      {String(dualMatchMode)}
    </div>
  ),
}));

vi.mock('@/utils/autoSchedule/edgeCaseUtils', () => ({
  validateTeamCounts: vi.fn(),
}));

vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalTheme: () => ({ isWinterTheme: false }),
  useSeasonalThemeBase: () => ({ isWinterTheme: false }),
}));

import { validateTeamCounts } from '@/utils/autoSchedule/edgeCaseUtils';

const valid = {
  isValid: true,
  insufficientBlocks: [],
  hasOddBlocks: false,
  oddBlocks: [],
  totalTeams: 2,
};

describe('TeamsTab', () => {
  beforeEach(() => {
    manual.payload = { Late: [{ id: 'team-c', name: 'Team C' }] };
  });

  const baseProps = {
    selectedDate: new Date('2026-04-28T12:00:00Z'),
    unmatchedTeamIds: ['u1'],
    oddBlocks: 1,
    totalTeams: 2,
    onManualTeamAssign: vi.fn(),
    timeBlockTeams: {
      Early: [
        { id: 'team-a', name: 'Team A' },
        { id: 'team-b', name: 'Team B' },
      ],
    },
    originalTimeBlockTeams: {
      Early: [{ id: 'team-a', name: 'Team A' }],
    },
  };

  it.each([
    { insufficientBlocks: [], shouldShowWarning: true, label: 'odd block warning only' },
    {
      insufficientBlocks: ['Early'],
      shouldShowWarning: true,
      label: 'insufficient teams warning',
    },
  ])('renders validation warnings for $label', ({ insufficientBlocks, shouldShowWarning }) => {
    vi.mocked(validateTeamCounts).mockReturnValue({
      isValid: insufficientBlocks.length === 0,
      insufficientBlocks,
      hasOddBlocks: false,
      oddBlocks: [],
      totalTeams: 2,
    });

    render(<TeamsTab {...baseProps} />);

    if (shouldShowWarning) {
      expect(screen.getByTestId('warning-display')).toBeInTheDocument();
    } else {
      expect(screen.queryByTestId('warning-display')).toBeNull();
    }
  });

  it.each([
    { label: 'on', props: { dualMatchMode: true }, expected: 'dual:true' },
    { label: 'off', props: { dualMatchMode: false }, expected: 'dual:false' },
    { label: 'not given', props: {}, expected: 'dual:undefined' },
  ])('hands Dual Match Mode ($label) to the odd-block alert', ({ props, expected }) => {
    vi.mocked(validateTeamCounts).mockReturnValue({
      isValid: true,
      insufficientBlocks: [],
      hasOddBlocks: true,
      oddBlocks: ['Early'],
      totalTeams: 3,
    });

    render(<TeamsTab {...baseProps} {...props} />);

    expect(screen.getByTestId('warning-display')).toHaveTextContent(expected);
  });

  it('switches between preview and edit rendering modes', async () => {
    vi.mocked(validateTeamCounts).mockReturnValue({
      isValid: true,
      insufficientBlocks: [],
      hasOddBlocks: false,
      oddBlocks: [],
      totalTeams: 2,
    });
    const user = userEvent.setup();

    render(<TeamsTab {...baseProps} oddBlocks={0} />);

    expect(screen.getByTestId('schedule-preview')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit Teams' }));
    expect(screen.getByTestId('interactive-preview')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'View Mode' }));
    expect(screen.getByTestId('schedule-preview')).toBeInTheDocument();
  });

  it('merges manual assignments and returns to auto-loaded tab', async () => {
    vi.mocked(validateTeamCounts).mockReturnValue({
      isValid: true,
      insufficientBlocks: [],
      hasOddBlocks: false,
      oddBlocks: [],
      totalTeams: 2,
    });
    const user = userEvent.setup();
    const onManualTeamAssign = vi.fn();

    render(<TeamsTab {...baseProps} oddBlocks={0} onManualTeamAssign={onManualTeamAssign} />);

    await user.click(screen.getByRole('tab', { name: 'Manual Assignment' }));
    await user.click(screen.getByRole('button', { name: 'Add Team C' }));

    expect(onManualTeamAssign).toHaveBeenCalledWith({
      Early: [
        { id: 'team-a', name: 'Team A' },
        { id: 'team-b', name: 'Team B' },
      ],
      Late: [{ id: 'team-c', name: 'Team C' }],
    });
    expect(screen.getByTestId('schedule-preview')).toBeInTheDocument();
  });

  it('adds manual teams to a block that is already there, once each', async () => {
    vi.mocked(validateTeamCounts).mockReturnValue(valid);
    manual.payload = {
      Early: [
        { id: 'team-a', name: 'Team A' },
        { id: 'team-d', name: 'Team D' },
      ],
    };
    const user = userEvent.setup();
    const onManualTeamAssign = vi.fn();

    render(<TeamsTab {...baseProps} oddBlocks={0} onManualTeamAssign={onManualTeamAssign} />);

    await user.click(screen.getByRole('tab', { name: 'Manual Assignment' }));
    await user.click(screen.getByRole('button', { name: 'Add Team C' }));

    expect(onManualTeamAssign).toHaveBeenCalledWith({
      Early: [
        { id: 'team-a', name: 'Team A' },
        { id: 'team-b', name: 'Team B' },
        { id: 'team-d', name: 'Team D' },
      ],
    });
  });

  it('stays on the Manual Assignment tab when nothing can take the teams', async () => {
    vi.mocked(validateTeamCounts).mockReturnValue(valid);
    const user = userEvent.setup();

    render(<TeamsTab {...baseProps} oddBlocks={0} onManualTeamAssign={undefined} />);

    await user.click(screen.getByRole('tab', { name: 'Manual Assignment' }));
    await user.click(screen.getByRole('button', { name: 'Add Team C' }));

    expect(screen.getByRole('tab', { name: 'Manual Assignment' })).toHaveAttribute(
      'data-state',
      'active'
    );
  });

  it('passes a team moved in edit mode straight up', async () => {
    vi.mocked(validateTeamCounts).mockReturnValue(valid);
    const user = userEvent.setup();
    const onManualTeamAssign = vi.fn();

    render(<TeamsTab {...baseProps} oddBlocks={0} onManualTeamAssign={onManualTeamAssign} />);

    await user.click(screen.getByRole('button', { name: 'Edit Teams' }));
    await user.click(screen.getByRole('button', { name: 'Move Team B' }));

    expect(onManualTeamAssign).toHaveBeenCalledWith({
      Early: [{ id: 'team-b', name: 'Team B' }],
    });
  });

  it('puts the auto-loaded teams back and leaves edit mode on Reset', async () => {
    vi.mocked(validateTeamCounts).mockReturnValue(valid);
    const user = userEvent.setup();
    const onManualTeamAssign = vi.fn();

    render(<TeamsTab {...baseProps} oddBlocks={0} onManualTeamAssign={onManualTeamAssign} />);

    await user.click(screen.getByRole('button', { name: 'Edit Teams' }));
    await user.click(screen.getByRole('button', { name: 'Reset to Auto-Loaded' }));

    expect(onManualTeamAssign).toHaveBeenCalledWith(baseProps.originalTimeBlockTeams);
    expect(screen.getByTestId('schedule-preview')).toBeInTheDocument();
  });

  it('does nothing on a move or Reset when nothing can take the teams', async () => {
    vi.mocked(validateTeamCounts).mockReturnValue(valid);
    const user = userEvent.setup();

    render(<TeamsTab {...baseProps} oddBlocks={0} onManualTeamAssign={undefined} />);

    await user.click(screen.getByRole('button', { name: 'Edit Teams' }));
    await user.click(screen.getByRole('button', { name: 'Move Team B' }));
    await user.click(screen.getByRole('button', { name: 'Reset to Auto-Loaded' }));

    expect(screen.getByTestId('schedule-preview')).toBeInTheDocument();
  });

  it('asks for a date when no teams are loaded, with no Reset or Edit buttons', () => {
    vi.mocked(validateTeamCounts).mockReturnValue(valid);

    render(
      <TeamsTab
        {...baseProps}
        timeBlockTeams={{}}
        originalTimeBlockTeams={undefined}
        totalTeams={0}
        oddBlocks={0}
      />
    );

    expect(
      screen.getByText('Select a date and load teams to preview schedule')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Teams' })).not.toBeInTheDocument();
  });

  it('counts no unmatched teams when there are none', () => {
    vi.mocked(validateTeamCounts).mockReturnValue(valid);

    render(<TeamsTab {...baseProps} unmatchedTeamIds={[]} />);

    expect(screen.getByTestId('warning-display')).toHaveTextContent('unmatched:0');
  });

  // Paper tabs are wide mono caps: on a phone the two labels wrap instead of
  // running into each other.
  it('lets the two tab labels wrap on a phone', () => {
    vi.mocked(validateTeamCounts).mockReturnValue(valid);

    render(<TeamsTab {...baseProps} />);

    for (const name of ['Auto-Loaded Teams', 'Manual Assignment']) {
      expect(screen.getByRole('tab', { name })).toHaveClass('max-[430px]:whitespace-normal');
    }
  });
});
