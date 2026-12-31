import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exportCareerStatsToCSV, exportHeadToHeadToCSV } from '@/utils/exportUtils';

/**
 * Captures what the export would have downloaded.
 *
 * jsdom has no object-URL support and no real download, so the blob handed to
 * `URL.createObjectURL` is the only place the finished CSV can be read.
 */
const captureCsv = () => {
  const blobs: Blob[] = [];
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: (blob: Blob) => {
      blobs.push(blob);
      return 'blob:captured';
    },
  });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  return async () => await blobs[0].text();
};

const ranking = (overrides: Record<string, unknown> = {}) =>
  ({
    teamName: 'Baggers',
    divisionName: 'Premier',
    careerMatchWins: 8,
    careerMatchLosses: 2,
    careerWinPercentage: 0.8,
    careerGameWins: 18,
    careerGameLosses: 6,
    careerGameWinPercentage: 0.75,
    careerPlayoffWins: 3,
    careerPlayoffLosses: 1,
    championships: 1,
    runnerUps: 0,
    careerPowerScore: 71.25,
    ...overrides,
  }) as Parameters<typeof exportCareerStatsToCSV>[0][number];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('exportCareerStatsToCSV', () => {
  /**
   * The Division column reads `divisionName`, which lives on the shared
   * useCareerRankings row. Four of that hook's five consumers never touch the
   * field, so it reads as removable — and dropping it would empty this column
   * with no type error anywhere. This is the guard against that.
   */
  it('carries the division through to the CSV', async () => {
    const readCsv = captureCsv();

    exportCareerStatsToCSV([ranking()]);

    const csv = await readCsv();
    const [header, row] = csv.split('\n');
    expect(header.split(',')[2]).toBe('Division');
    expect(row.split(',')[2]).toBe('Premier');
  });

  it('leaves the division blank rather than printing undefined', async () => {
    const readCsv = captureCsv();

    exportCareerStatsToCSV([ranking({ divisionName: null })]);

    const csv = await readCsv();
    expect(csv.split('\n')[1].split(',')[2]).toBe('');
  });

  it('prints no number and no rank for a figure under review', async () => {
    const readCsv = captureCsv();

    exportCareerStatsToCSV([
      ranking({
        teamName: 'Held',
        careerPowerScore: 90,
        inReview: { careerPowerScore: { low: 80, high: 90 } },
      }),
      ranking({ teamName: 'Known' }),
    ]);

    const [, first, second] = (await readCsv()).split('\n');
    expect(first).toMatch(/^2,Known,.*,71\.25$/);
    expect(second).toMatch(/^,Held,.*8-2.*,Under review$/);
  });
});

describe('exportHeadToHeadToCSV', () => {
  it('writes when they last met, and nothing when unknown', async () => {
    const readCsv = captureCsv();
    const record = {
      opponent_name: 'Rivals',
      wins: 7,
      losses: 7,
      win_pct: 50,
      matches_played: 14,
      game_wins: 18,
      game_losses: 16,
      last_met: { date: '2026-10-22T23:30:00Z' },
    };

    exportHeadToHeadToCSV(
      [
        record,
        { ...record, last_met: { playoffSeason: 'Fall 2026' } },
        { ...record, last_met: null },
      ],
      'My Team'
    );

    expect((await readCsv()).split('\n').slice(1)).toEqual([
      'Rivals,7,7,50,14,18,16,October 2026',
      'Rivals,7,7,50,14,18,16,Fall 2026 playoffs',
      'Rivals,7,7,50,14,18,16,',
    ]);
  });
});
