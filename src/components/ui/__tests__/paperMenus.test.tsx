import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  Command,
  CommandDialog,
  CommandDialogMenu,
  CommandGroup,
  CommandItem,
  CommandList,
} from '../command';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '../popover';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../select';

// jsdom does no styling, so these pin the classes. The menus draw the paper
// look themselves (paper-overlay.ts).
beforeAll(() => {
  // cmdk needs ResizeObserver, Radix Select needs pointer capture and scrolling.
  globalThis.ResizeObserver =
    globalThis.ResizeObserver ||
    (class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    } as unknown as typeof ResizeObserver);
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

const renderPopover = () =>
  render(
    <Popover open>
      <PopoverTrigger>Open</PopoverTrigger>
      <PopoverContent>Power Score help</PopoverContent>
    </Popover>
  );

const renderDropdown = () =>
  render(
    <DropdownMenu open>
      <DropdownMenuTrigger>Open</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

const renderSelect = () =>
  render(
    <Select open value="comp">
      <SelectTrigger aria-label="Division">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Divisions</SelectLabel>
          <SelectItem value="comp">Competitive</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  );

const renderCommand = () =>
  render(
    <Command>
      <CommandList>
        <CommandGroup heading="Teams">
          <CommandItem>Red Roof Rockets</CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );

const renderPalette = () =>
  render(
    <CommandDialog open>
      <CommandDialogMenu>
        <CommandList>
          <CommandGroup heading="Teams">
            <CommandItem>Red Roof Rockets</CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialogMenu>
    </CommandDialog>
  );

const menuFrame = [
  'border',
  'border-paper-ink',
  'bg-paper-cream',
  'text-paper-ink',
  'shadow-[4px_4px_0_var(--color-paper-ink)]',
  'dark:border-paper-cream',
  'dark:bg-card',
  'dark:text-paper-cream',
  'dark:shadow-[4px_4px_0_rgb(244_241_234/0.85)]',
];

const inkRow = [
  'focus:bg-paper-ink',
  'focus:text-paper-cream',
  'data-highlighted:bg-paper-ink',
  'data-highlighted:text-paper-cream',
  'dark:focus:bg-paper-cream',
  'dark:focus:text-paper-ink',
  'dark:data-highlighted:bg-paper-cream',
  'dark:data-highlighted:text-paper-ink',
];

const commandRoot = () => document.querySelector('[cmdk-root]');
const commandGroup = () => document.querySelector('[cmdk-group]');

describe('menus (paper)', () => {
  it('prints a popover in the ink frame with a hard 4px edge', () => {
    renderPopover();

    const box = screen.getByRole('dialog');
    expect(box).toHaveClass(...menuFrame);
    expect(box).not.toHaveClass('border-border', 'bg-popover', 'shadow-lg');
  });

  it('prints a dropdown the same way, with an ink bar on the focused row', () => {
    renderDropdown();

    expect(screen.getByRole('menu')).toHaveClass(...menuFrame);
    const row = screen.getByRole('menuitem', { name: 'Sign out' });
    expect(row).toHaveClass(...inkRow);
    expect(row).not.toHaveClass('focus:bg-accent', 'focus:text-accent-foreground');
  });

  it('prints a select the same way, with mono caps for its group label', () => {
    renderSelect();

    expect(screen.getByRole('listbox')).toHaveClass(...menuFrame);
    expect(screen.getByRole('option', { name: 'Competitive' })).toHaveClass(...inkRow);
    expect(screen.getByText('Divisions')).toHaveClass(
      'font-mono',
      'font-semibold',
      'tracking-[0.06em]',
      'uppercase'
    );
  });

  it('prints the search list as plain paper with mono group headings and an ink picked row', () => {
    renderCommand();

    expect(commandRoot()).toHaveClass(
      'bg-paper-cream',
      'text-paper-ink',
      'dark:bg-card',
      'dark:text-paper-cream'
    );
    expect(commandRoot()).not.toHaveClass('bg-popover', 'text-popover-foreground');
    expect(commandGroup()).toHaveClass(
      '**:[[cmdk-group-heading]]:font-mono',
      '**:[[cmdk-group-heading]]:font-semibold',
      '**:[[cmdk-group-heading]]:tracking-[0.06em]',
      '**:[[cmdk-group-heading]]:uppercase'
    );
    expect(commandGroup()).not.toHaveClass('**:[[cmdk-group-heading]]:font-medium');
    expect(screen.getByRole('option', { name: 'Red Roof Rockets' })).toHaveClass(
      "data-[selected='true']:bg-paper-ink",
      'data-[selected=true]:text-paper-cream',
      "dark:data-[selected='true']:bg-paper-cream",
      'dark:data-[selected=true]:text-paper-ink'
    );
  });

  it('keeps the dialog edge and the mono headings in the search palette', () => {
    renderPalette();

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('shadow-[6px_6px_0_var(--color-paper-ink)]');
    expect(dialog).not.toHaveClass('shadow-lg');
    expect(commandRoot()).not.toHaveClass('**:[[cmdk-group-heading]]:font-medium');
  });
});
