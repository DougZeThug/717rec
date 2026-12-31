import { beforeEach, describe, expect, it, vi } from 'vitest';

const totals = vi.hoisted(() => ({ byTeam: new Map<string, object>() }));
vi.mock('@/services/career/computeAllTeamsTotals', () => ({
  computeAllTeamsTotals: () => Promise.resolve(totals.byTeam),
}));
vi.mock('@/services/divisionWeightsCache', () => ({
  fetchDivisionWeights: () => Promise.resolve(new Map()),
}));
vi.mock('@/services/TeamCareerStatsService', () => ({
  fetchBatchHeadToHead: () => Promise.resolve(new Map()),
}));

import { fetchUpsetPredictionInputs } from '../upsetPrediction';

const row = {
  team_id: 'aces',
  power_score: 60,
  sos: 0.6,
  division_id: null,
  career_power_score: 70,
  wins: 3,
  losses: 1,
};
const career = {
  career_match_wins: 9,
  career_match_losses: 3,
  career_power_score: 70,
  career_sos: 0.8,
};
const read = async (more: object = {}) => {
  totals.byTeam.set('aces', { ...career, ...more });
  const { teamStats } = await fetchUpsetPredictionInputs([row], []);
  return teamStats.get('aces');
};

describe('fetchUpsetPredictionInputs', () => {
  beforeEach(() => totals.byTeam.clear());

  it('hands the career figures to the model', async () => {
    expect(await read()).toMatchObject({
      power_score: 60,
      career_power_score: 70,
      career_sos: 0.8,
      career_win_percentage: 0.75,
    });
  });

  it.each([['careerPowerScore'], ['careerWinPercentage'], ['careerSos']])(
    'hands over no career figure while %s is under review',
    async (figure) => {
      expect(await read({ in_review: { [figure]: { low: 0, high: 1 } } })).toMatchObject({
        power_score: 60,
        career_power_score: null,
        career_sos: null,
        career_win_percentage: null,
      });
    }
  );

  it('keeps them while only the titles are open', async () => {
    expect(await read({ in_review: { championships: { low: 1, high: 2 } } })).toMatchObject({
      career_power_score: 70,
    });
  });
});
