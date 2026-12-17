import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import MobileMenu from '@/components/layout/navbar/MobileMenu';
import { expectNoAxeViolations } from '@/test/a11y';

vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  m: {
    div: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement> & { layout?: boolean }) => {
      const { layout: _layout, ...rest } = props;
      return <div {...rest}>{children}</div>;
    },
  },
}));

vi.mock('@/components/layout/navbar/NavActions', () => ({
  default: () => <div data-testid="nav-actions" />,
}));

vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted: false }),
}));

const renderMenu = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <MobileMenu />
    </MemoryRouter>
  );

const getTrigger = () => screen.getByRole('button', { name: /menu/i });

describe('MobileMenu', () => {
  it('reports whether it is open through aria-expanded', async () => {
    const user = userEvent.setup();
    renderMenu();

    const trigger = getTrigger();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveAttribute('aria-controls', 'mobile-navigation-panel');

    await user.click(trigger);
    expect(getTrigger()).toHaveAttribute('aria-expanded', 'true');

    await user.click(getTrigger());
    expect(getTrigger()).toHaveAttribute('aria-expanded', 'false');
  });

  it('names the panel it controls', async () => {
    const user = userEvent.setup();
    const { container } = renderMenu();

    await user.click(getTrigger());

    const panel = container.querySelector('#mobile-navigation-panel');
    expect(panel).toBeInTheDocument();
  });

  it('moves focus into the panel when it opens', async () => {
    const user = userEvent.setup();
    const { container } = renderMenu();

    await user.click(getTrigger());

    const panel = container.querySelector('#mobile-navigation-panel');
    await waitFor(() => {
      expect(panel).toContainElement(document.activeElement as HTMLElement);
    });
  });

  it('closes on Escape and gives focus back to the button', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(getTrigger());
    expect(getTrigger()).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(getTrigger()).toHaveAttribute('aria-expanded', 'false');
    });
    await waitFor(() => {
      expect(getTrigger()).toHaveFocus();
    });
  });

  it('offers an Install app row that the install service can find', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(getTrigger());

    const install = document.querySelector('.progressier-install-button');
    expect(install).toBeInstanceOf(HTMLButtonElement);
    expect(install).toHaveAttribute('type', 'button');
    expect(install).toHaveAttribute('data-install', 'Install app');
    expect(install).toHaveAttribute('data-icons', 'false');
    expect(install).toHaveClass('min-h-11');
  });

  // Progressier replaces the button's innerHTML. React must own no children
  // there, or a later re-render or unmount fails on nodes that are gone.
  it('renders nothing inside the install button', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(getTrigger());

    const install = document.querySelector('.progressier-install-button');
    expect(install?.childNodes).toHaveLength(0);
  });

  it('survives the install service filling the button, across open and close', async () => {
    const user = userEvent.setup();
    const { container } = renderMenu();

    for (let i = 0; i < 3; i += 1) {
      await user.click(getTrigger());
      const install = document.querySelector('.progressier-install-button');
      if (!install) throw new Error('install button missing');
      // What Progressier writes (data-install text, no icon).
      install.classList.add('captured', 'initialized');
      install.innerHTML =
        '<span style="display:flex;justify-content:center;align-items:center;height:100%;"><span style="padding:0px 15px;">Install app</span></span>';

      expect(screen.getByRole('button', { name: 'Install app' })).toBe(install);
      await expectNoAxeViolations(container);

      await user.click(getTrigger());
      expect(document.querySelector('.progressier-install-button')).toBeNull();
    }
  });

  it('has no accessibility violations when open', async () => {
    const user = userEvent.setup();
    const { container } = renderMenu();

    await user.click(getTrigger());
    // jsdom loads no CSS. In the browser, paper.css hides the empty install
    // button until Progressier fills it, so hide it here too. The filled
    // button is checked in the test above.
    const install = document.querySelector<HTMLElement>('.progressier-install-button');
    if (install) install.style.display = 'none';

    await expectNoAxeViolations(container);
  });
});
