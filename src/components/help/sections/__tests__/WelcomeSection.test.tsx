import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { Accordion } from '@/components/ui/accordion';

import { WelcomeSection } from '../WelcomeSection';

describe('WelcomeSection', () => {
  it('answers a missing opponent and a missing or wrong score first', () => {
    render(
      <MemoryRouter>
        <Accordion type="single" defaultValue="welcome">
          <WelcomeSection />
        </Accordion>
      </MemoryRouter>
    );

    expect(screen.getByText(/^No opponent yet\?/)).toHaveTextContent(
      'Timeslots are posted before match-ups. Look at Schedule again later.'
    );
    expect(screen.getByText(/^Score missing\?/)).toHaveTextContent(
      'Score missing? Use Report a score above. Score wrong? Send it on Contact.'
    );
    expect(screen.getByRole('link', { name: 'Contact' })).toHaveAttribute(
      'href',
      '/contact?type=score'
    );
    expect(screen.getByText('Players:')).toBeInTheDocument();
  });
});
