import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { type TitleUnderReview, titleUnderReview } from '@/utils/history/champions';

import SeasonAccordionSummary from '../SeasonAccordionSummary';
import type { SeasonData } from '../useSeasonAccordionViewModel';

vi.mock('@/components/shared/TeamLogo', () => ({
  TeamLogo: ({ teamName }: { teamName: string }) => <span>{teamName} logo</span>,
}));

const row = (overrides: Partial<SeasonData> = {}): SeasonData => ({
  team_id: 't1',
  season_id: 's1',
  match_wins: 9,
  match_losses: 1,
  game_wins: 19,
  game_losses: 5,
  sos: 0.55,
  power_score: 0.9,
  champion: true,
  runner_up: false,
  division_name: 'Competitive',
  playoff_rank: 1,
  team_name: 'Bag Bandits',
  team_logo_url: null,
  team_image_url: null,
  ...overrides,
});

const renderSummary = (championTeams: SeasonData[], titlesUnderReview?: TitleUnderReview[]) =>
  render(
    <SeasonAccordionSummary
      seasonId="s1"
      seasonName="Fall 2026"
      isLoading={false}
      seasonData={[row()]}
      championTeams={championTeams}
      titlesUnderReview={titlesUnderReview}
      highlights={null}
    />,
    { wrapper: MemoryRouter }
  );

describe('SeasonAccordionSummary champions card', () => {
  it('says that a title is under review, and never "No champion"', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // Two titles of hidden divisions read the same.
    renderSummary(
      [],
      [
        titleUnderReview('a', null),
        titleUnderReview('b', null),
        titleUnderReview('c', 'Competitive'),
      ]
    );
    expect(screen.getByText('Competitive result under review')).toBeInTheDocument();
    expect(screen.getAllByText('Division result under review')).toHaveLength(2);
    // React reports two lines with one key here.
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
    expect(screen.queryByText('No champion')).not.toBeInTheDocument();
    // The brackets show what is known.
    expect(screen.getByRole('link', { name: 'Fall 2026 playoff brackets' })).toBeInTheDocument();
  });

  it('links each champion name to its team page', () => {
    renderSummary([
      row(),
      row({ team_id: 't2', team_name: "Baggin' & Braggin'", division_name: 'Recreational' }),
    ]);

    expect(screen.getByRole('link', { name: 'Bag Bandits' })).toHaveAttribute(
      'href',
      '/teams/bag-bandits'
    );
    expect(screen.getByRole('link', { name: "Baggin' & Braggin'" })).toHaveAttribute(
      'href',
      '/teams/baggin-braggin'
    );
  });

  it("links to the season's playoff brackets under its champions", () => {
    renderSummary([row()]);

    expect(screen.getByRole('link', { name: 'Fall 2026 playoff brackets' })).toHaveAttribute(
      'href',
      '/playoffs?season=s1'
    );
  });

  it('gives a season with no champion no brackets link', () => {
    renderSummary([]);

    expect(screen.queryByRole('link', { name: /playoff brackets/i })).not.toBeInTheDocument();
  });

  it('keeps "Unknown Team" as plain text', () => {
    renderSummary([row({ team_name: 'Unknown Team' })]);

    expect(screen.queryByRole('link', { name: 'Unknown Team' })).not.toBeInTheDocument();
    expect(screen.getByText('Unknown Team')).toBeInTheDocument();
  });

  // It was about 27px tall. The rows are now spaced so 44px areas do not overlap.
  it('gives each champion name a 44px tap area, with rows spaced to fit it', () => {
    renderSummary([row(), row({ team_id: 't2', team_name: 'Corn Stars' })]);

    const link = screen.getByRole('link', { name: 'Bag Bandits' });
    expect(link).toHaveClass('hit-area-44');
    expect(link).not.toHaveClass('-my-1.5');
    expect(link.closest('.space-y-3\\.5')).not.toBeNull();
  });

  it('keeps the record and the division line under the name, outside the link', () => {
    renderSummary([row()]);

    expect(screen.getByText(/9-1/)).toHaveTextContent('9-1 · Competitive');
    expect(screen.getByRole('link', { name: 'Bag Bandits' })).not.toHaveTextContent('9-1');
  });

  it('marks the champions with a trophy stamp', () => {
    const { container } = renderSummary([
      row(),
      row({ team_id: 't2', team_name: 'Corn Stars', division_name: 'Recreational' }),
    ]);
    expect(screen.getByText('Champions').querySelector('.paper-stamp-box')).not.toBeNull();
    // Paper prints the label in plain ink, not amber.
    expect(screen.getByText('Champions')).toHaveClass('text-foreground');
    expect(screen.getByText('Champions').className).not.toMatch(/amber/);
    // Each champion's logo carries the orange champion seal on paper: one seal
    // per champion, inside the wrapper that holds that champion's logo.
    const seals = container.querySelectorAll('[data-paper-badge="seal"]');
    expect(seals).toHaveLength(2);
    const wrappers = new Set(Array.from(seals, (seal) => seal.closest('div.relative')));
    expect(wrappers.size).toBe(2);
    wrappers.forEach((wrapper) => {
      // The logo first, then the seal on its corner.
      expect(wrapper?.children).toHaveLength(2);
      expect(
        wrapper?.lastElementChild?.contains(wrapper.querySelector('[data-paper-badge="seal"]'))
      ).toBe(true);
    });
  });

  it('keeps the name look: small, bold, clamped to two lines', () => {
    renderSummary([row()]);
    const name = screen.getByText('Bag Bandits');
    expect(name).toHaveClass('line-clamp-2', 'break-words');
    expect(name.parentElement?.parentElement).toHaveClass(
      'text-xs',
      'font-semibold',
      'text-foreground'
    );
  });

  it('says there is no champion when the season has none', () => {
    renderSummary([]);

    expect(screen.getByText('No champion')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('SeasonAccordionSummary highlights card', () => {
  const renderHighlights = (name: string, leader: SeasonData | null = null) =>
    render(
      <SeasonAccordionSummary
        seasonId="s1"
        seasonName="Fall 2026"
        isLoading={false}
        seasonData={[row()]}
        championTeams={[]}
        highlights={{
          mostWins: row({ team_name: name, match_wins: 9 }),
          highestScore: row({ team_name: name, power_score: 0.882 }),
          mostGameWins: row({ team_name: name, game_wins: 19 }),
          leader,
        }}
      />,
      { wrapper: MemoryRouter }
    );

  it('shows each name with its number after it', () => {
    renderHighlights('Bag Bandits');

    expect(screen.getAllByText('Bag Bandits')).toHaveLength(3);
    expect(screen.getByText('(9)')).toBeInTheDocument();
    expect(screen.getByText('(88.2)')).toBeInTheDocument();
    expect(screen.getByText('(19)')).toBeInTheDocument();
  });

  it('says it in one sentence when one team led all three, with its name as the link', () => {
    const name = "Cuzzo's Clinic";
    renderHighlights(
      name,
      row({ team_name: name, match_wins: 15, game_wins: 32, power_score: 0.882 })
    );

    const link = screen.getByRole('link', { name });
    expect(link).toHaveAttribute('href', '/teams/cuzzos-clinic');
    expect(link.parentElement).toHaveTextContent(
      "Cuzzo's Clinic led Fall 2026 with 15 match wins, 32 game wins and a Power Score of 88.2."
    );
    expect(link.parentElement).toHaveClass('break-words');
    expect(screen.queryByText('Most Wins')).not.toBeInTheDocument();
  });

  // jsdom does no layout, so this pins the classes. The name and the number were one clamped line
  // of text: a name that filled both lines pushed the number into the cut part.
  it('clamps only the name, so a long name never hides the number', () => {
    renderHighlights('Fake Team Golf Supercalifragilistic Roster With A Very Long Name');

    const name = screen.getAllByText(/Supercalifragilistic/)[0];
    expect(name).toHaveClass('line-clamp-2', 'break-words', 'min-w-0');
    const number = screen.getByText('(9)');
    expect(number).toHaveClass('shrink-0');
    expect(number).not.toHaveClass('line-clamp-2');
    expect(number.parentElement).toBe(name.parentElement);
  });
});
