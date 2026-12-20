import type { ComponentType } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { createFormLoader } from '../formLoader';

const Form: ComponentType<{ label: string }> = () => null;

// The wording Chrome uses when a page's code cannot be downloaded.
const chunkError = () =>
  new TypeError('Failed to fetch dynamically imported module: /assets/Form.js');

describe('createFormLoader', () => {
  it('downloads once, however often it is asked', async () => {
    const importForm = vi.fn(() => Promise.resolve(Form));
    const loader = createFormLoader(importForm);

    expect(loader.isLoaded()).toBe(false);
    loader.preload();
    loader.preload();
    await vi.waitFor(() => expect(loader.isLoaded()).toBe(true));

    expect(importForm).toHaveBeenCalledTimes(1);
    // Once the code is here the form itself is drawn, with no lazy wrapper.
    expect(loader.resolve()).toBe(Form);
  });

  it('hands out a lazy wrapper until the code is here', () => {
    const loader = createFormLoader(
      () =>
        new Promise<typeof Form>(() => {
          /* never settles */
        })
    );
    expect(loader.resolve()).not.toBe(Form);
  });

  // A dropped signal must not stick: the next try asks the network again.
  it('forgets a failed download, and a failed head start raises no error', async () => {
    const importForm = vi
      .fn<() => Promise<typeof Form>>()
      .mockRejectedValueOnce(chunkError())
      .mockResolvedValueOnce(Form);
    const loader = createFormLoader(importForm);

    loader.preload();
    await vi.waitFor(() => expect(importForm).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(loader.isLoaded()).toBe(false);

    loader.preload();
    await vi.waitFor(() => expect(loader.isLoaded()).toBe(true));
    expect(importForm).toHaveBeenCalledTimes(2);
  });
});
