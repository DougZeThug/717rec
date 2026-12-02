import { act, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Fresh module each test: the script loader keeps a shared promise.
const load = async () => (await import('../LiveCourtScores')).LiveCourtScores;
const script = () =>
  document.querySelector(
    'script[src="https://api.scoreholio.com/overlay/v1.js"]'
  ) as HTMLScriptElement | null;
const flush = () => act(() => Promise.resolve());

afterEach(() => {
  delete window.Scoreholio;
  script()?.remove();
  vi.resetModules();
});

describe('LiveCourtScores script loading', () => {
  it('adds the official script once and subscribes after it loads', async () => {
    const LiveCourtScores = await load();
    const court = vi.fn(() => ({ unsubscribe: vi.fn() }));
    render(<LiveCourtScores overlayKey="sh_ovl_x" gameId="g1" courts={[1]} />);
    render(<LiveCourtScores overlayKey="sh_ovl_x" gameId="g1" courts={[2]} />);
    expect(document.querySelectorAll('script[src*="overlay/v1.js"]')).toHaveLength(1);
    window.Scoreholio = { court };
    await act(async () => {
      script()?.onload?.(new Event('load'));
    });
    await flush();
    expect(court).toHaveBeenCalledTimes(2);
  });

  it('shows an error and removes the script when it loads without Scoreholio', async () => {
    const LiveCourtScores = await load();
    render(<LiveCourtScores overlayKey="sh_ovl_x" gameId="g1" courts={[1]} />);
    const el = script();
    await act(async () => {
      el?.onload?.(new Event('load'));
    });
    await flush();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach Scoreholio');
    expect(script()).toBeNull();
  });

  it('shows an error and removes the script when it fails to load', async () => {
    const LiveCourtScores = await load();
    render(<LiveCourtScores overlayKey="sh_ovl_x" gameId="g1" courts={[1]} />);
    const el = script();
    await act(async () => {
      el?.onerror?.(new Event('error'));
    });
    await flush();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach Scoreholio');
    expect(script()).toBeNull();
  });
});
