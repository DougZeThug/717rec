import { format } from 'date-fns';

import type { CareerFigure, CareerRanking } from '@/types/career';
import type { LastMeeting } from '@/types/headToHead';
import { countText, isInReview, placeRows, UNDER_REVIEW } from '@/utils/career/careerReview';
import { formatLastMeeting } from '@/utils/dateline';
import { neutralizeFormula } from '@/utils/spreadsheetSafe';

/**
 * Escape a value for CSV format
 */
const escapeCSVValue = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined) return '';
  const stringValue = String(neutralizeFormula(value));
  // Escape quotes and wrap in quotes if contains comma, quote, or newline
  if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
};

/**
 * Convert an array of objects to CSV string
 */
const arrayToCSV = <T extends Record<string, unknown>>(
  data: T[],
  columns: { key: keyof T; header: string }[]
): string => {
  const headers = columns.map((col) => escapeCSVValue(col.header)).join(',');
  const rows = data.map((row) =>
    columns.map((col) => escapeCSVValue(row[col.key] as string | number | null)).join(',')
  );
  return [headers, ...rows].join('\n');
};

/**
 * Trigger a file download in the browser
 */
const downloadFile = (content: string, filename: string, mimeType = 'text/csv'): void => {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8;` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Export head-to-head records to CSV
 */
export const exportHeadToHeadToCSV = (
  records: Array<{
    opponent_name: string;
    wins: number;
    losses: number;
    win_pct: number;
    matches_played: number;
    game_wins: number;
    game_losses: number;
    last_met: LastMeeting | null;
  }>,
  teamName: string
): void => {
  const columns = [
    { key: 'opponent_name' as const, header: 'Opponent' },
    { key: 'wins' as const, header: 'Wins' },
    { key: 'losses' as const, header: 'Losses' },
    { key: 'win_pct' as const, header: 'Win %' },
    { key: 'matches_played' as const, header: 'Matches Played' },
    { key: 'game_wins' as const, header: 'Game Wins' },
    { key: 'game_losses' as const, header: 'Game Losses' },
    { key: 'last_met' as const, header: 'Last Met' },
  ];

  const data = records.map((record) => ({
    ...record,
    last_met: formatLastMeeting(record.last_met),
  }));

  const csv = arrayToCSV(data, columns);
  const date = new Date().toISOString().split('T')[0];
  const safeTeamName = teamName.replace(/[^a-zA-Z0-9]/g, '_');
  const filename = `${safeTeamName}_HeadToHead_${date}.csv`;

  downloadFile(csv, filename);
};

/**
 * Export a season's team participation answers to CSV
 */
export const exportParticipationToCSV = (
  rows: Array<{
    name: string;
    divisionName?: string | null;
    status: string;
    updatedAt?: string | null;
    submittedBy?: string | null;
  }>,
  seasonId: string
): void => {
  const data = rows.map((r) => ({
    team_name: r.name,
    division: r.divisionName ?? '',
    status: r.status,
    updated_at: r.updatedAt ? format(new Date(r.updatedAt), 'yyyy-MM-dd HH:mm') : '',
    submitted_by: r.submittedBy ?? '',
  }));

  const columns = [
    { key: 'team_name' as const, header: 'Team Name' },
    { key: 'division' as const, header: 'Division' },
    { key: 'status' as const, header: 'Status' },
    { key: 'updated_at' as const, header: 'Updated At' },
    { key: 'submitted_by' as const, header: 'Submitted By' },
  ];

  downloadFile(arrayToCSV(data, columns), `participation-${seasonId}.csv`);
};

/**
 * Export career statistics to CSV
 */
export const exportCareerStatsToCSV = (rankings: readonly CareerRanking[]): void => {
  const data = placeRows(rankings, 'careerPowerScore', 'desc').map(({ ranking: r, place }) => {
    // The same words as the table, where a corrected result leaves a figure open.
    const print = (figure: CareerFigure, text: string) =>
      isInReview(r, figure) ? UNDER_REVIEW : text;
    return {
      rank: place ?? '',
      team: r.teamName,
      division: r.divisionName || '',
      match_record: print('careerMatchWins', `${r.careerMatchWins}-${r.careerMatchLosses}`),
      match_win_pct: print('careerWinPercentage', (r.careerWinPercentage * 100).toFixed(1)),
      game_record: print('careerGameWins', `${r.careerGameWins}-${r.careerGameLosses}`),
      game_win_pct: print('careerGameWinPercentage', (r.careerGameWinPercentage * 100).toFixed(1)),
      playoff_record: `${r.careerPlayoffWins}-${r.careerPlayoffLosses}`,
      championships: countText(r, 'championships', r.championships),
      runner_ups: countText(r, 'runnerUps', r.runnerUps),
      career_power_score: print('careerPowerScore', r.careerPowerScore.toFixed(2)),
    };
  });

  const columns = [
    { key: 'rank' as const, header: 'Rank' },
    { key: 'team' as const, header: 'Team' },
    { key: 'division' as const, header: 'Division' },
    { key: 'match_record' as const, header: 'Match Record' },
    { key: 'match_win_pct' as const, header: 'Match Win %' },
    { key: 'game_record' as const, header: 'Game Record' },
    { key: 'game_win_pct' as const, header: 'Game Win %' },
    { key: 'playoff_record' as const, header: 'Playoff Record' },
    { key: 'championships' as const, header: 'Championships' },
    { key: 'runner_ups' as const, header: 'Runner-Ups' },
    { key: 'career_power_score' as const, header: 'Career Power Score' },
  ];

  const csv = arrayToCSV(data, columns);
  const date = new Date().toISOString().split('T')[0];
  const filename = `Career_Statistics_${date}.csv`;

  downloadFile(csv, filename);
};
