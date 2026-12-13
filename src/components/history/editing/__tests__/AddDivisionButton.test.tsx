import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({ useSeasonalThemeBase: () => theme }));

import AddDivisionButton from '../AddDivisionButton';

const renderButton = (existingDivisions: string[] = []) => {
  const onAddDivision = vi.fn();
  render(<AddDivisionButton onAddDivision={onAddDivision} existingDivisions={existingDivisions} />);
  return { onAddDivision };
};

const startAdding = async () => {
  await userEvent.click(screen.getByRole('button', { name: /add division/i }));
  return screen.getByPlaceholderText('Enter division name (e.g., Intermediate 2)');
};

// jsdom does no styling, so these pin the classes. paper.css kept the ink edge of an outline
// button on hover; the paper look in Button (button-variants.ts) does the same.
describe('AddDivisionButton', () => {
  beforeEach(() => {
    theme.isWinterTheme = false;
  });

  it('keeps the ink edge on hover on paper', () => {
    renderButton();

    const add = screen.getByRole('button', { name: /add division/i });
    expect(add).toHaveClass('border-paper-ink', 'hover:bg-primary/5');
    expect(add).not.toHaveClass('hover:border-primary/50');
  });

  it('keeps its hover edge colour in winter', () => {
    theme.isWinterTheme = true;
    renderButton();

    expect(screen.getByRole('button', { name: /add division/i })).toHaveClass(
      'rounded-xl',
      'border-2',
      'border-dashed',
      'hover:border-primary/50',
      'hover:bg-primary/5'
    );
  });

  it('opens an empty name field and hides the add button', async () => {
    renderButton();

    const input = await startAdding();

    expect(input).toHaveValue('');
    expect(screen.queryByRole('button', { name: /add division/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save new division' })).toBeInTheDocument();
  });

  it('adds the division with the trimmed name and closes', async () => {
    const { onAddDivision } = renderButton(['Competitive']);

    await userEvent.type(await startAdding(), '  Intermediate 2  ');
    await userEvent.click(screen.getByRole('button', { name: 'Save new division' }));

    expect(onAddDivision).toHaveBeenCalledWith('Intermediate 2');
    expect(screen.getByRole('button', { name: /add division/i })).toBeInTheDocument();
  });

  it('saves on Enter', async () => {
    const { onAddDivision } = renderButton();

    await userEvent.type(await startAdding(), 'Recreational{Enter}');

    expect(onAddDivision).toHaveBeenCalledWith('Recreational');
    expect(screen.getByRole('button', { name: /add division/i })).toBeInTheDocument();
  });

  it('blocks a blank name and clears the error when typing again', async () => {
    const { onAddDivision } = renderButton();

    const input = await startAdding();
    await userEvent.type(input, '   ');
    await userEvent.click(screen.getByRole('button', { name: 'Save new division' }));

    expect(screen.getByText('Division name cannot be empty')).toBeInTheDocument();
    expect(input).toHaveClass('border-destructive');
    expect(onAddDivision).not.toHaveBeenCalled();

    await userEvent.type(input, 'A');

    expect(screen.queryByText('Division name cannot be empty')).not.toBeInTheDocument();
    expect(input).not.toHaveClass('border-destructive');
  });

  it('blocks a name that matches an existing division in any letter case', async () => {
    const { onAddDivision } = renderButton(['Competitive']);

    await userEvent.type(await startAdding(), ' competitive {Enter}');

    expect(screen.getByText('A division with this name already exists')).toBeInTheDocument();
    expect(onAddDivision).not.toHaveBeenCalled();
  });

  it('cancels with the cancel button and starts empty next time', async () => {
    const { onAddDivision } = renderButton();

    await userEvent.type(await startAdding(), 'Draft');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel adding division' }));

    expect(onAddDivision).not.toHaveBeenCalled();
    expect(await startAdding()).toHaveValue('');
  });

  it('cancels on Escape and clears the error', async () => {
    const { onAddDivision } = renderButton();

    const input = await startAdding();
    await userEvent.type(input, '{Enter}');
    expect(screen.getByText('Division name cannot be empty')).toBeInTheDocument();

    await userEvent.type(input, '{Escape}');

    expect(onAddDivision).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await startAdding();
    expect(screen.queryByText('Division name cannot be empty')).not.toBeInTheDocument();
  });
});
