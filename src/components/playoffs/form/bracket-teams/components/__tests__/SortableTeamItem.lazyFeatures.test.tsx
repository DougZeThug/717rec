import { DndContext } from '@dnd-kit/core';
import { SortableContext } from '@dnd-kit/sortable';
import { render, screen } from '@testing-library/react';
import { type FeatureBundle, LazyMotion } from 'framer-motion';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { SortableTeamItem } from '../SortableTeamItem';

/**
 * A playoff seed row with the real framer-motion before the animation features
 * arrive (App.tsx loads them lazily). The row starts faded and lowered; with no
 * features to animate it, it used to stay invisible in the seed list.
 */

const neverArrives = () => new Promise<FeatureBundle>(() => undefined);

describe('SortableTeamItem before the animation features arrive', () => {
  it('draws the seed row fully visible', () => {
    render(
      <LazyMotion features={neverArrives}>
        <DndContext>
          <SortableContext items={['t-1']}>
            <SortableTeamItem id="t-1" name="Rail Riders" seed={1} />
          </SortableContext>
        </DndContext>
      </LazyMotion>
    );

    const row = screen.getByText('#1').parentElement;
    expect(row).toHaveTextContent('Rail Riders');
    expect(Number(row?.style.opacity || '1')).toBe(1);
  });
});
