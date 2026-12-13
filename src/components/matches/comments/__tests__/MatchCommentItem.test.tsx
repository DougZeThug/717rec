import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockUseAuth = vi.hoisted(() => vi.fn());
const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/hooks/useSeasonalTheme', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useSeasonalTheme')>()),
  useSeasonalThemeBase: () => theme,
}));

import type { MatchComment } from '@/hooks/matches/useMatchComments';

import MatchCommentItem from '../MatchCommentItem';

const comment = {
  id: 'c1',
  user_id: 'u1',
  username: 'doug',
  team_name: 'Bag Bandits',
  content: 'Nice toss',
} as unknown as MatchComment;

const openDeleteDialog = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
};

describe('MatchCommentItem', () => {
  beforeAll(() => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
    HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  beforeEach(() => {
    mockUseAuth.mockReturnValue({ user: { id: 'u1' } });
    theme.isWinterTheme = false;
  });

  // A focused row is an ink bar on paper, so Delete turns cream there, as it
  // did through paper.css. Winter keeps the red on focus.
  it('lets the focused Delete row turn cream on paper, and keeps it red in winter', async () => {
    const { unmount } = render(<MatchCommentItem comment={comment} onDelete={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const paperDelete = await screen.findByRole('menuitem', { name: 'Delete' });
    expect(paperDelete).toHaveClass('text-destructive-text', 'focus:text-paper-cream');
    expect(paperDelete).not.toHaveClass('focus:text-destructive-text');
    unmount();

    theme.isWinterTheme = true;
    render(<MatchCommentItem comment={comment} onDelete={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Delete' })).toHaveClass(
      'text-destructive-text',
      'focus:text-destructive-text'
    );
  });

  it('shows the author, team and text of the comment', () => {
    render(<MatchCommentItem comment={comment} onDelete={vi.fn()} />);

    expect(screen.getByText('doug')).toBeInTheDocument();
    expect(screen.getByText('Bag Bandits')).toBeInTheDocument();
    expect(screen.getByText('Nice toss')).toBeInTheDocument();
  });

  // A phone has no hover. The menu was see-through until hovered, so on a
  // phone the author could not find it. jsdom draws nothing, so this pins the class.
  it('shows the actions menu to the author without a hover', () => {
    render(<MatchCommentItem comment={comment} onDelete={vi.fn()} />);

    const menu = screen.getByRole('button', { name: 'Open menu' });
    expect(menu.parentElement).not.toHaveClass('opacity-0');
  });

  it('hides the actions menu from people who did not write the comment', () => {
    mockUseAuth.mockReturnValue({ user: { id: 'someone-else' } });
    render(<MatchCommentItem comment={comment} onDelete={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Open menu' })).not.toBeInTheDocument();
  });

  it('lets the author cancel the delete without removing the comment', async () => {
    const onDelete = vi.fn();
    render(<MatchCommentItem comment={comment} onDelete={onDelete} />);

    await openDeleteDialog();
    expect(await screen.findByText('Delete Comment')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByText('Delete Comment')).not.toBeInTheDocument());
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('deletes the comment after the author confirms and shows progress meanwhile', async () => {
    let finishDelete: (ok: boolean) => void = () => undefined;
    const onDelete = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finishDelete = resolve;
        })
    );
    render(<MatchCommentItem comment={comment} onDelete={onDelete} />);

    await openDeleteDialog();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));

    expect(onDelete).toHaveBeenCalledWith('c1');
    expect(await screen.findByRole('button', { name: /Deleting/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();

    finishDelete(true);
    await waitFor(() => expect(screen.queryByText('Delete Comment')).not.toBeInTheDocument());
  });
});
