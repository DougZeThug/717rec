import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({ useSeasonalThemeBase: () => theme }));

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../card';

// jsdom does no styling, so these pin the classes.
const stock =
  'paper-card rounded-card border border-border bg-card text-card-foreground shadow-none transition-all duration-100';
const pressable =
  'cursor-pointer hover:shadow-md active:scale-[0.98] active:shadow-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

const cls = () => screen.getByTestId('card').getAttribute('class');

describe('Card', () => {
  beforeEach(() => {
    theme.isWinterTheme = false;
  });

  // The light-mode wash (a muted-to-card gradient) is gone: a card is the
  // plain card colour in every theme outside winter.
  it('is the plain card surface outside winter, with no gradient', () => {
    render(<Card data-testid="card" />);

    expect(cls()).toBe(stock);
  });

  it('keeps a caller’s own gradient', () => {
    render(<Card data-testid="card" className="bg-gradient-to-br from-muted to-card" />);

    // tailwind-merge reads bg-gradient-to-br as a fill, so it drops bg-card.
    expect(cls()).toBe(`${stock.replace(' bg-card', '')} bg-gradient-to-br from-muted to-card`);
  });

  it('gives a clickable card the pressed feedback and focus ring', () => {
    render(<Card data-testid="card" onClick={vi.fn()} />);

    expect(cls()).toBe(`${stock} ${pressable}`);
  });

  it('keeps the frosted winter surface, exactly as before', () => {
    theme.isWinterTheme = true;
    render(<Card data-testid="card" />);

    expect(cls()).toBe(`${stock} winter-card-surface frost-edge relative`);
  });
});

describe('Card parts', () => {
  it('renders the header, an h3 title, the description, content and footer', () => {
    render(
      <Card>
        <CardHeader data-testid="header">
          <CardTitle>Standings</CardTitle>
          <CardDescription>Week 4</CardDescription>
        </CardHeader>
        <CardContent data-testid="content">Rows</CardContent>
        <CardFooter data-testid="footer">More</CardFooter>
      </Card>
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Standings' })).toHaveClass(
      'paper-card-title'
    );
    expect(screen.getByText('Week 4')).toHaveClass('text-muted-foreground');
    expect(screen.getByTestId('header')).toHaveClass('p-6');
    expect(screen.getByTestId('content')).toHaveClass('p-6', 'pt-0');
    expect(screen.getByTestId('footer')).toHaveClass('flex', 'p-6', 'pt-0');
  });

  it('lets a page card title be the h1', () => {
    render(<CardTitle as="h1">Profile</CardTitle>);

    expect(screen.getByRole('heading', { level: 1, name: 'Profile' })).toBeInTheDocument();
  });
});
