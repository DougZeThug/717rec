import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '../alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '../drawer';

// jsdom does no styling, so these pin the classes. The pop-ups draw the paper
// look themselves (paper-overlay.ts).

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

describe('pop-ups (paper)', () => {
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
      'dark:bg-card',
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
