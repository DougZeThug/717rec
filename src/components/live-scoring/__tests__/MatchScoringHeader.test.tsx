import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { MatchScoringHeader } from '../MatchScoringHeader';

const renderHeader = (realtimeStatus: string, canScore = true) =>
  render(
    <MatchScoringHeader
      team1Name="Baggers"
      team2Name="Tossers"
      team1Logo={null}
      team2Logo={null}
      gameWins={{ team1: 1, team2: 0 }}
      canScore={canScore}
      realtimeStatus={realtimeStatus}
    />
  );

describe('MatchScoringHeader', () => {
  it('says live updates are on once the channel is subscribed', () => {
    renderHeader('SUBSCRIBED');

    expect(screen.getByTestId('realtime-status')).toHaveTextContent('Live updates: on');
    // Live is the theme green; any other state is grey.
    expect(screen.getByTestId('realtime-status')).toHaveClass('text-success');
  });

  it('says connecting before the channel has answered', () => {
    renderHeader('connecting');

    expect(screen.getByTestId('realtime-status')).toHaveTextContent('Live updates: connecting');
    expect(screen.getByTestId('realtime-status')).toHaveClass('text-muted-foreground');
    expect(screen.getByTestId('realtime-status')).not.toHaveClass('text-success');
  });

  // One short line and no more: a longer one wrapped on a narrow phone and
  // moved every score button. Where a round is, the line under Save Round says.
  it.each([
    ['CHANNEL_ERROR', true],
    ['TIMED_OUT', true],
    ['CLOSED', true],
    ['CHANNEL_ERROR', false],
  ])('says only that updates are off (%s, scorer: %s)', (status, canScore) => {
    renderHeader(status, canScore);

    expect(screen.getByTestId('realtime-status')).toHaveTextContent(/^Live updates: off$/);
  });

  it('puts the channel note below the score, not above it', () => {
    renderHeader('SUBSCRIBED');

    const position = screen
      .getByTestId('game-wins')
      .compareDocumentPosition(screen.getByTestId('realtime-status'));

    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps the view-only badge for someone who cannot score', () => {
    renderHeader('SUBSCRIBED', false);

    expect(screen.getByText('View only')).toBeInTheDocument();
  });
});
