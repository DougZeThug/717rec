import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({ useSeasonalThemeBase: () => theme }));

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '../alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '../drawer';

// jsdom does no styling, so these pin the classes. Outside winter the pop-ups
// draw the paper look themselves (paper-overlay.ts); winter keeps the old classes.

const renderDialog = () =>
  render(
    <Dialog open>
      <DialogContent>
        <DialogTitle>Edit round</DialogTitle>
        <DialogDescription>Fix a wrong score</DialogDescription>
      </DialogContent>
    </Dialog>
  );

const renderAlert = () =>
  render(
    <AlertDialog open>
      <AlertDialogContent>
        <AlertDialogTitle>Leave team?</AlertDialogTitle>
        <AlertDialogDescription>You can ask to join again.</AlertDialogDescription>
      </AlertDialogContent>
    </AlertDialog>
  );

const renderDrawer = () =>
  render(
    <Drawer open>
      <DrawerContent>
        <DrawerTitle>Sections</DrawerTitle>
        <DrawerDescription>Pick a section</DrawerDescription>
      </DrawerContent>
    </Drawer>
  );

const backdrop = () => document.querySelector('.paper-backdrop');
const grip = () => document.querySelector('.paper-drawer-grip');

describe('pop-ups outside winter (paper)', () => {
  beforeEach(() => {
    theme.isWinterTheme = false;
  });

  it('dims the page with ink, not black', () => {
    renderDialog();

    expect(backdrop()).toHaveClass('bg-[rgb(22_24_47/0.6)]', 'dark:bg-[rgb(0_0_0/0.7)]');
    expect(backdrop()).not.toHaveClass('bg-black/80');
  });

  it('prints a dialog as cream paper in a 1px ink frame with a hard 6px edge', () => {
    renderDialog();

    const panel = screen.getByRole('dialog');
    expect(panel).toHaveClass(
      'border',
      'border-paper-ink',
      'bg-paper-cream',
      'text-paper-ink',
      'shadow-[6px_6px_0_var(--color-paper-ink)]',
      'dark:border-paper-cream',
      'dark:bg-[#1b1e38]',
      'dark:text-paper-cream',
      'dark:shadow-[6px_6px_0_rgb(244_241_234/0.85)]'
    );
    expect(panel).not.toHaveClass('border-border', 'bg-background', 'shadow-lg');
  });

  it('prints the title as a poster head and keeps its size', () => {
    renderDialog();

    const title = screen.getByRole('heading', { name: 'Edit round' });
    expect(title).toHaveClass(
      'font-archivo',
      'font-black',
      'tracking-[0]',
      'uppercase',
      'text-lg',
      'leading-none'
    );
    expect(title).not.toHaveClass('font-semibold', 'tracking-tight');
  });

  it('gives an alert the same frame, backdrop and title', () => {
    renderAlert();

    const panel = screen.getByRole('alertdialog');
    expect(panel).toHaveClass(
      'border-paper-ink',
      'bg-paper-cream',
      'shadow-[6px_6px_0_var(--color-paper-ink)]'
    );
    expect(panel).not.toHaveClass('bg-background', 'shadow-lg');
    expect(backdrop()).toHaveClass('bg-[rgb(22_24_47/0.6)]');
    expect(screen.getByRole('heading', { name: 'Leave team?' })).toHaveClass(
      'font-archivo',
      'font-black',
      'uppercase'
    );
  });

  it('gives a bottom sheet one ink rule on top, a 4px edge above and a short square handle', () => {
    renderDrawer();

    const sheet = screen.getByRole('dialog');
    expect(sheet).toHaveClass(
      'rounded-none',
      'border-0',
      'border-t',
      'border-paper-ink',
      'bg-paper-cream',
      'shadow-[0_-4px_0_var(--color-paper-ink)]',
      'dark:shadow-[0_-4px_0_rgb(244_241_234/0.85)]'
    );
    expect(sheet).not.toHaveClass('rounded-t-[10px]', 'bg-background');
    expect(grip()).toHaveClass('h-[4px]', 'w-[48px]', 'rounded-none', 'bg-paper-ink');
    expect(grip()).not.toHaveClass('rounded-full', 'bg-muted');
    expect(backdrop()).toHaveClass('bg-[rgb(22_24_47/0.6)]');
    expect(screen.getByRole('heading', { name: 'Sections' })).toHaveClass(
      'font-archivo',
      'font-black'
    );
  });
});

// The exact class lists these parts had before the paper look moved into them.
describe('pop-ups in winter keep their old classes', () => {
  beforeEach(() => {
    theme.isWinterTheme = true;
  });

  const animatedBackdrop =
    'paper-backdrop fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0';

  it('dialog', () => {
    renderDialog();

    expect(backdrop()?.getAttribute('class')).toBe(animatedBackdrop);
    expect(screen.getByRole('dialog').getAttribute('class')).toBe(
      'paper-overlay fixed left-[50%] top-[50%] z-50 grid w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto translate-x-[-50%] translate-y-[-50%] gap-4 border border-border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-bottom-[2%] data-[state=open]:slide-in-from-bottom-[2%] rounded-card'
    );
    expect(screen.getByRole('heading', { name: 'Edit round' }).getAttribute('class')).toBe(
      'paper-overlay-title text-lg font-semibold leading-none tracking-tight'
    );
  });

  it('alert dialog', () => {
    renderAlert();

    expect(backdrop()?.getAttribute('class')).toBe(animatedBackdrop);
    expect(screen.getByRole('alertdialog').getAttribute('class')).toBe(
      'paper-overlay fixed left-[50%] top-[50%] z-50 grid w-[calc(100%-2rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 max-h-[calc(100vh-2rem)] supports-[height:100dvh]:max-h-[calc(100dvh-2rem)] overflow-y-auto border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-bottom-[2%] data-[state=open]:slide-in-from-bottom-[2%] rounded-lg'
    );
    expect(screen.getByRole('heading', { name: 'Leave team?' }).getAttribute('class')).toBe(
      'paper-overlay-title text-lg font-semibold'
    );
  });

  it('bottom sheet', () => {
    renderDrawer();

    expect(backdrop()?.getAttribute('class')).toBe('paper-backdrop fixed inset-0 z-50 bg-black/80');
    expect(screen.getByRole('dialog').getAttribute('class')).toBe(
      'paper-overlay paper-drawer fixed inset-x-0 bottom-0 z-50 mt-24 flex h-auto flex-col rounded-t-[10px] border bg-background pb-[env(safe-area-inset-bottom,0px)]'
    );
    expect(grip()?.getAttribute('class')).toBe(
      'paper-drawer-grip mx-auto mt-4 h-2 w-[100px] rounded-full bg-muted'
    );
    expect(screen.getByRole('heading', { name: 'Sections' }).getAttribute('class')).toBe(
      'paper-overlay-title text-lg font-semibold leading-none tracking-tight'
    );
  });
});
