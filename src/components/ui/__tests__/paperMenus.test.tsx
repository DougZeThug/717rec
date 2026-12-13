import { render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({ useSeasonalThemeBase: () => theme }));

import { Command, CommandDialog, CommandGroup, CommandItem, CommandList } from '../command';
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

// jsdom does no styling, so these pin the classes. Outside winter the menus
// draw the paper look themselves (paper-overlay.ts); winter keeps the old classes.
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
      <CommandList>
        <CommandGroup heading="Teams">
          <CommandItem>Red Roof Rockets</CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );

const menuFrame = [
  'border',
  'border-paper-ink',
  'bg-paper-cream',
  'text-paper-ink',
  'shadow-[4px_4px_0_var(--color-paper-ink)]',
  'dark:border-paper-cream',
  'dark:bg-[#1b1e38]',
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

describe('menus outside winter (paper)', () => {
  beforeEach(() => {
    theme.isWinterTheme = false;
  });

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
      'dark:bg-[#1b1e38]',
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

// The exact class lists these parts had before the paper look moved into them.
describe('menus in winter keep their old classes', () => {
  beforeEach(() => {
    theme.isWinterTheme = true;
  });

  it('popover', () => {
    renderPopover();

    expect(screen.getByRole('dialog').getAttribute('class')).toBe(
      'paper-overlay paper-menu z-50 w-72 rounded-card border border-border bg-popover p-4 text-popover-foreground shadow-lg outline-hidden data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2'
    );
  });

  it('dropdown', () => {
    renderDropdown();

    expect(screen.getByRole('menu').getAttribute('class')).toBe(
      'paper-overlay paper-menu z-50 min-w-32 overflow-hidden rounded-card border border-border bg-popover p-1 text-popover-foreground shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2'
    );
    expect(screen.getByRole('menuitem', { name: 'Sign out' }).getAttribute('class')).toBe(
      'paper-overlay-item relative flex cursor-default select-none items-center rounded-input px-2 py-2 text-sm pointer-coarse:min-h-11 outline-hidden transition-colors focus:bg-accent focus:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-disabled:pointer-events-none data-disabled:opacity-50'
    );
  });

  it('select', () => {
    renderSelect();

    expect(screen.getByRole('listbox').getAttribute('class')).toBe(
      'paper-overlay paper-menu relative z-50 max-h-96 min-w-32 overflow-hidden rounded-card border border-border bg-popover text-popover-foreground shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 max-w-(--radix-select-content-available-width) data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1'
    );
    expect(screen.getByRole('option', { name: 'Competitive' }).getAttribute('class')).toBe(
      'paper-overlay-item relative flex w-full cursor-default select-none items-center rounded-input py-2 pl-8 pr-2 text-sm pointer-coarse:min-h-11 outline-hidden focus:bg-accent focus:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-disabled:pointer-events-none data-disabled:opacity-50'
    );
    expect(screen.getByText('Divisions').getAttribute('class')).toBe(
      'paper-overlay-label py-1.5 pl-8 pr-2 text-xs font-semibold text-muted-foreground'
    );
  });

  it('search list', () => {
    renderCommand();

    expect(commandRoot()?.getAttribute('class')).toBe(
      'paper-command flex size-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground'
    );
    expect(commandGroup()?.getAttribute('class')).toBe(
      'overflow-hidden p-1 text-foreground **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground'
    );
    expect(screen.getByRole('option', { name: 'Red Roof Rockets' }).getAttribute('class')).toBe(
      "paper-overlay-item relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-hidden data-[disabled=true]:pointer-events-none data-[selected='true']:bg-accent data-[selected=true]:text-accent-foreground data-[disabled=true]:opacity-50"
    );
  });

  it('search palette', () => {
    renderPalette();

    expect(screen.getByRole('dialog').getAttribute('class')).toBe(
      'paper-overlay fixed left-[50%] top-[50%] z-50 grid w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 border border-border bg-background duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-bottom-[2%] data-[state=open]:slide-in-from-bottom-[2%] rounded-card overflow-hidden p-0 shadow-lg'
    );
    expect(commandRoot()?.getAttribute('class')).toBe(
      'paper-command flex size-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 **:[[cmdk-group]]:px-2 [&_[data-cmdk-input-wrapper]_svg]:h-5 [&_[data-cmdk-input-wrapper]_svg]:w-5 **:[[cmdk-input]]:h-12 **:[[cmdk-item]]:px-2 **:[[cmdk-item]]:py-3 [&_[cmdk-item]_svg]:h-5 [&_[cmdk-item]_svg]:w-5'
    );
  });
});
