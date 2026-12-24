import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

// Stub the explainer so its live-weights hook is never pulled into this render.
vi.mock('@/components/stats/PowerScoreExplainer', () => ({
  PowerScoreExplainer: () => <ul data-testid="explainer-stub" />,
}));

import { PowerScoreInfoPopover } from '../PowerScoreInfoPopover';

describe('PowerScoreInfoPopover', () => {
  // jsdom does no layout, so this pins the classes. On a 320x640 phone the pop-up
  // ran off the bottom of the screen and its last lines could not be reached.
  it('keeps the pop-up inside the screen height and scrolls it when it is taller', async () => {
    const user = userEvent.setup();
    render(<PowerScoreInfoPopover />);

    await user.click(screen.getByRole('button', { name: 'What is Power Score?' }));

    const panel = (await screen.findByRole('heading', { name: 'How teams are rated' })).closest(
      '[role="dialog"]'
    );
    expect(panel).toHaveClass(
      'max-h-(--radix-popover-content-available-height)',
      'overflow-y-auto'
    );
  });

  it.each([
    [false, 'What is Power Score?', 'How teams are rated'],
    [true, 'What is Career Power Score?', 'How career scores work'],
  ])('names the pop-up by its title (career: %s)', async (career, button, title) => {
    render(<PowerScoreInfoPopover career={career} />);

    await userEvent.click(screen.getByRole('button', { name: button }));

    expect(await screen.findByRole('dialog', { name: title })).toBeInTheDocument();
  });

  // axe scrollable-region-focusable: the box scrolls but holds nothing focusable,
  // so it must be in the Tab order itself for a keyboard to scroll it.
  it('can take keyboard focus, and has it when it opens', async () => {
    const user = userEvent.setup();
    render(<PowerScoreInfoPopover />);

    await user.click(screen.getByRole('button', { name: 'What is Power Score?' }));

    const panel = (await screen.findByRole('heading', { name: 'How teams are rated' })).closest(
      '[role="dialog"]'
    );
    expect(panel).toHaveAttribute('tabindex', '0');
    await waitFor(() => expect(panel).toHaveFocus());
  });

  // The pop-up's hard ink edge has always covered a focus ring (paper.css
  // replaced the whole box shadow), so it is left off and the paper look stays
  // as it was.
  it('draws the hard paper edge and no keyboard focus ring', async () => {
    const user = userEvent.setup();
    render(<PowerScoreInfoPopover />);

    await user.click(screen.getByRole('button', { name: 'What is Power Score?' }));
    const panel = (await screen.findByRole('heading', { name: 'How teams are rated' })).closest(
      '[role="dialog"]'
    );
    expect(panel).not.toHaveClass('focus-visible:ring-2');
    expect(panel).toHaveClass('shadow-[4px_4px_0_var(--color-paper-ink)]');
  });

  // The title prints as a poster head, like the other pop-ups.
  it('prints the title as a poster head', async () => {
    const user = userEvent.setup();
    render(<PowerScoreInfoPopover />);

    await user.click(screen.getByRole('button', { name: 'What is Power Score?' }));
    const title = await screen.findByRole('heading', { name: 'How teams are rated' });
    expect(title).toHaveClass('font-archivo', 'font-black', 'uppercase');
    expect(title).not.toHaveClass('font-bebas');
  });

  it('explains the season standings and the live weights by default', async () => {
    render(<PowerScoreInfoPopover />);

    await userEvent.click(screen.getByRole('button', { name: 'What is Power Score?' }));

    expect(await screen.findByTestId('explainer-stub')).toBeInTheDocument();
    expect(screen.getByText(/ranked by Power Score, not by wins/)).toBeInTheDocument();
  });

  // The career number is another formula, so the season text beside it was wrong.
  it('explains the career number instead when asked, and keeps the colours', async () => {
    render(<PowerScoreInfoPopover career />);

    await userEvent.click(screen.getByRole('button', { name: 'What is Career Power Score?' }));

    expect(await screen.findByRole('heading', { name: 'How career scores work' })).toBeVisible();
    expect(screen.getByText(/covers every season/)).toBeInTheDocument();
    expect(screen.getByText(/the limit is lower in lower divisions/)).toBeInTheDocument();
    expect(screen.getByText(/each playoff win in a top division/)).toBeInTheDocument();
    expect(screen.getByText('The score stops at 100.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'What the Power colours mean' })).toBeVisible();
    expect(screen.queryByTestId('explainer-stub')).not.toBeInTheDocument();
    expect(screen.queryByText(/not by wins/)).not.toBeInTheDocument();
  });
});
