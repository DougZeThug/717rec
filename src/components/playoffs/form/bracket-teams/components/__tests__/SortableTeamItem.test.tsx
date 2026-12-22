import { DndContext } from '@dnd-kit/core';
import { SortableContext } from '@dnd-kit/sortable';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { SortableTeamItem } from '../SortableTeamItem';

const renderItem = (props: Partial<React.ComponentProps<typeof SortableTeamItem>> = {}) =>
  render(
    <DndContext>
      <SortableContext items={['t-1']}>
        <SortableTeamItem id="t-1" name="Rail Riders" seed={3} {...props} />
      </SortableContext>
    </DndContext>
  );

const seedInput = () => screen.getByRole('spinbutton', { name: 'Seed for Rail Riders' });

describe('SortableTeamItem', () => {
  describe('the seed box', () => {
    it('reports the typed seed as a number', () => {
      const onSeedChange = vi.fn();
      renderItem({ showSeedInput: true, onSeedChange });

      fireEvent.change(seedInput(), { target: { value: '7' } });

      expect(onSeedChange).toHaveBeenCalledExactlyOnceWith(7);
    });

    it.each(['', '0'])('reports no seed for "%s"', (value) => {
      const onSeedChange = vi.fn();
      renderItem({ showSeedInput: true, onSeedChange });

      fireEvent.change(seedInput(), { target: { value } });

      expect(onSeedChange).toHaveBeenCalledExactlyOnceWith(null);
    });

    it('keeps a tap in the box from reaching what is around the row', () => {
      const onOuterClick = vi.fn();
      render(
        <div onClick={onOuterClick}>
          <DndContext>
            <SortableContext items={['t-1']}>
              <SortableTeamItem
                id="t-1"
                name="Rail Riders"
                seed={3}
                showSeedInput
                onSeedChange={vi.fn()}
              />
            </SortableContext>
          </DndContext>
        </div>
      );

      fireEvent.click(seedInput());
      expect(onOuterClick).not.toHaveBeenCalled();

      // The rest of the row lets a tap through, so the check above means something.
      fireEvent.click(screen.getByText('Rail Riders'));
      expect(onOuterClick).toHaveBeenCalledTimes(1);
    });
  });

  it('hides a logo that does not load, and keeps the team name', () => {
    renderItem({ logoUrl: 'https://example.com/missing.png' });
    const logo = screen.getByRole('img', { name: 'Rail Riders logo' });
    expect(logo).toBeVisible();

    fireEvent.error(logo);

    expect(logo).not.toBeVisible();
    expect(screen.getByText('Rail Riders')).toBeVisible();
  });
});
