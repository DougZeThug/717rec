import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockTheme = vi.hoisted(() => ({ theme: 'light' }));

vi.mock('next-themes', () => ({ useTheme: () => mockTheme }));

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { expectNoAxeViolations } from '@/test/a11y';

/**
 * `<th scope="col">` is what tells a screen reader that a heading names a
 * column. Without it the standings table reads as a wall of numbers with
 * nothing saying which one is Power and which is Win %.
 *
 * Fifteen tables across the app relied on each author remembering to write it,
 * and only three did. `TableHead` supplies it now, so the callers do not have
 * to — these tests are what keeps that true. See L3 in
 * `docs/audits/UX-AUDIT-2026-09.md`.
 */
describe('TableHead scope', () => {
  it('declares itself a column heading without being asked', () => {
    render(
      <table>
        <thead>
          <tr>
            <TableHead>Power</TableHead>
          </tr>
        </thead>
      </table>
    );

    expect(screen.getByRole('columnheader', { name: 'Power' })).toHaveAttribute('scope', 'col');
  });

  it('lets a caller ask for a row heading instead', () => {
    render(
      <table>
        <tbody>
          <tr>
            <TableHead scope="row">Ringers</TableHead>
          </tr>
        </tbody>
      </table>
    );

    expect(screen.getByRole('rowheader', { name: 'Ringers' })).toHaveAttribute('scope', 'row');
  });
});

describe('Table', () => {
  const renderStandings = () =>
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Team</TableHead>
            <TableHead>Power</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Ringers</TableCell>
            <TableCell>84.8</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );

  it('gives every heading a scope, so no caller has to remember', () => {
    renderStandings();

    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(2);
    for (const header of headers) {
      expect(header).toHaveAttribute('scope', 'col');
    }
  });

  it('has no accessibility violations', async () => {
    const { container } = renderStandings();
    await expectNoAxeViolations(container);
  });
});

describe('Table corners', () => {
  beforeEach(() => {
    mockTheme.theme = 'light';
  });

  const renderTable = () =>
    render(
      <Table>
        <TableCaption>Standings</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Team</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Wolves</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );

  // rounded-card is 0px on paper and 12px in winter (the old rounded-xl).
  it.each(['light', 'dark', 'winter-frozen'])('takes the card radius token (%s)', (theme) => {
    mockTheme.theme = theme;
    const { container } = renderTable();

    expect(container.firstElementChild).toHaveClass('rounded-card');
    expect(container.firstElementChild).not.toHaveClass('rounded-xl');
  });

  it('keeps the winter frost surface and colours', () => {
    mockTheme.theme = 'winter-frozen';
    const { container } = renderTable();

    expect(container.firstElementChild).toHaveClass('winter-card-surface');
    expect(screen.getByRole('columnheader', { name: 'Team' }).closest('thead')).toHaveClass(
      'border-frost-border/30'
    );
    expect(screen.getByRole('cell', { name: 'Wolves' })).toHaveClass('text-card-foreground');
    expect(screen.getByRole('cell', { name: 'Wolves' }).closest('tr')).toHaveClass(
      'border-frost-border/20'
    );
    expect(screen.getByRole('cell', { name: 'Wolves' }).closest('tbody')).toHaveClass(
      'text-card-foreground'
    );
    expect(screen.getByText('Standings')).toHaveClass('text-muted-foreground');
  });
});
