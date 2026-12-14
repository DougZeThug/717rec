import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Trophy } from 'lucide-react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { CollapsibleSection, SectionHeader } from '@/components/ui/CollapsibleSection';

const setup = (props: Partial<React.ComponentProps<typeof CollapsibleSection>> = {}) =>
  render(
    <CollapsibleSection title="Roster" icon={Trophy} headingId="roster-heading" {...props}>
      <p>Four players</p>
    </CollapsibleSection>
  );

describe('CollapsibleSection', () => {
  it('opens and closes the content from the heading button', async () => {
    const user = userEvent.setup();
    setup();

    const trigger = screen.getByRole('button', { name: /roster/i });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Four players')).not.toBeInTheDocument();

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Four players')).toBeInTheDocument();

    await user.click(trigger);
    expect(screen.queryByText('Four players')).not.toBeInTheDocument();
  });

  it('gives the heading its id so a link can name it', () => {
    setup();
    expect(screen.getByRole('heading', { name: 'Roster' })).toHaveAttribute('id', 'roster-heading');
  });

  it('shows the summary only while closed', async () => {
    const user = userEvent.setup();
    setup({ summaryValue: '4 players' });

    expect(screen.getByText('4 players')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /roster/i }));
    expect(screen.queryByText('4 players')).not.toBeInTheDocument();
  });

  it('starts open when asked', () => {
    setup({ defaultOpen: true });

    expect(screen.getByText('Four players')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /roster/i })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
  });
});

describe('SectionHeader', () => {
  it('shows an h2 title with its icon, description and action', () => {
    const { container } = render(
      <SectionHeader
        title="Top teams"
        icon={Trophy}
        description="This week"
        action={<button type="button">See all</button>}
      />
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Top teams' })).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(screen.getByText('This week')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See all' })).toBeInTheDocument();
  });

  it('can be the page h1, with no icon or description', () => {
    const { container } = render(<SectionHeader title="Insights" headingLevel="h1" />);

    expect(screen.getByRole('heading', { level: 1, name: 'Insights' })).toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeInTheDocument();
    expect(container.querySelector('p')).not.toBeInTheDocument();
  });
});
