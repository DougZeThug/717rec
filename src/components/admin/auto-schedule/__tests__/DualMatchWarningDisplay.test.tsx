import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { DualBlockValidationResult } from '@/utils/autoSchedule/dualBlock/types';

import DualMatchWarningDisplay from '../DualMatchWarningDisplay';

const validation = (overrides: Partial<DualBlockValidationResult> = {}) =>
  ({
    isValid: true,
    teamsWithDuplicateOpponents: [],
    overbookedTeams: [],
    warnings: [],
    ...overrides,
  }) as DualBlockValidationResult;

// jsdom does no styling, so these pin the light and dark alert colours.
describe('DualMatchWarningDisplay', () => {
  it('shows nothing when there is nothing to check', () => {
    const { container } = render(<DualMatchWarningDisplay />);

    expect(container).toBeEmptyDOMElement();
  });

  it('says the night is optimal when every team plays both blocks with new opponents', () => {
    render(
      <DualMatchWarningDisplay validation={validation()} teamsInBothBlocks={8} totalTeams={8} />
    );

    expect(screen.getByText('Optimal Dual Match Schedule')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveClass(
      'mt-4',
      'border-green-300',
      'dark:border-green-800',
      'bg-green-50',
      'dark:bg-green-900/20'
    );
  });

  it('warns in amber when a team meets the same opponent twice', () => {
    render(
      <DualMatchWarningDisplay
        validation={validation({
          isValid: false,
          warnings: ['Bag Bandits plays Corn Stars twice'],
        })}
        duplicateOpponentsCount={2}
        teamsInBothBlocks={6}
        totalTeams={8}
      />
    );

    expect(screen.getByText('Duplicate Opponents Detected')).toBeInTheDocument();
    expect(
      screen.getByText(/2 team\(s\) will face the same opponent in both time blocks/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/6 out of 8 teams have matches in both time blocks/)
    ).toBeInTheDocument();
    expect(screen.getByText('Bag Bandits plays Corn Stars twice')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveClass(
      'border-amber-300',
      'dark:border-amber-800',
      'bg-amber-50',
      'dark:bg-amber-900/20'
    );
  });

  it('gives blue information when a team is booked into overlapping slots', () => {
    render(
      <DualMatchWarningDisplay
        validation={validation({ isValid: false, overbookedTeams: ['t1'] })}
        teamsInBothBlocks={8}
        totalTeams={8}
      />
    );

    expect(screen.getByText('Dual Match Schedule Information')).toBeInTheDocument();
    expect(
      screen.getByText('1 team(s) are scheduled for overlapping time slots.')
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveClass(
      'border-blue-300',
      'dark:border-blue-800',
      'bg-blue-50',
      'dark:bg-blue-900/20'
    );
  });
});
