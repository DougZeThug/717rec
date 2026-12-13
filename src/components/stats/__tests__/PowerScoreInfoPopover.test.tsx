import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const theme = vi.hoisted(() => ({ isWinterTheme: false }));

// Stub the explainer so its live-weights hook is never pulled into this render.
vi.mock('@/components/stats/PowerScoreExplainer', () => ({
  PowerScoreExplainer: () => <ul data-testid="explainer-stub" />,
}));
vi.mock('@/hooks/useSeasonalTheme', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useSeasonalTheme')>()),
  useSeasonalThemeBase: () => theme,
}));

import { PowerScoreInfoPopover } from '../PowerScoreInfoPopover';

describe('PowerScoreInfoPopover', () => {
  beforeEach(() => {
    theme.isWinterTheme = false;
  });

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

  // The ring shows in winter. On paper the pop-up's hard ink edge has always
  // covered it (paper.css replaced the whole box shadow), so it is left off
  // there and the paper look stays as it was.
  it('shows a keyboard focus ring in winter only', async () => {
    const user = userEvent.setup();
    const openPanel = async () => {
      await user.click(screen.getByRole('button', { name: 'What is Power Score?' }));
      return (await screen.findByRole('heading', { name: 'How teams are rated' })).closest(
        '[role="dialog"]'
      );
    };

    const { unmount } = render(<PowerScoreInfoPopover />);
    const paperPanel = await openPanel();
    expect(paperPanel).not.toHaveClass('focus-visible:ring-2');
    expect(paperPanel).toHaveClass('shadow-[4px_4px_0_var(--color-paper-ink)]');
    unmount();

    theme.isWinterTheme = true;
    render(<PowerScoreInfoPopover />);
    expect(await openPanel()).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-ring');
  });

  // The title prints as a poster head on paper, like the other pop-ups; winter
  // keeps Bebas.
  it.each([
    [false, ['font-archivo', 'font-black', 'uppercase'], 'font-bebas'],
    [true, ['font-bebas', 'uppercase', 'tracking-wide'], 'font-archivo'],
  ])('prints the title for the theme (winter %s)', async (winter, fonts, notFont) => {
    theme.isWinterTheme = winter;
    const user = userEvent.setup();
    render(<PowerScoreInfoPopover />);

    await user.click(screen.getByRole('button', { name: 'What is Power Score?' }));
    const title = await screen.findByRole('heading', { name: 'How teams are rated' });
    expect(title).toHaveClass(...fonts);
    expect(title).not.toHaveClass(notFont);
  });
});
