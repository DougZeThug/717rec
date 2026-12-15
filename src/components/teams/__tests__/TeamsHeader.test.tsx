import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import TeamsHeader from '../TeamsHeader';

describe('TeamsHeader', () => {
  it('shows the title as the page heading in poster type', () => {
    render(<TeamsHeader title="Teams" />);

    const heading = screen.getByRole('heading', { level: 1, name: 'Teams' });
    expect(heading).toHaveClass('font-bebas', 'uppercase', 'text-foreground');
    expect(heading).not.toHaveClass('heading-winter');
  });

  it('shows the description and the controls passed in beside the title', () => {
    render(
      <TeamsHeader title="Teams" description="Every team this season">
        <button type="button">Filter</button>
      </TeamsHeader>
    );

    expect(screen.getByText('Every team this season')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument();
  });

  it('leaves the description out when there is none', () => {
    const { container } = render(<TeamsHeader title="Teams" />);

    expect(container.querySelector('p')).not.toBeInTheDocument();
  });
});
