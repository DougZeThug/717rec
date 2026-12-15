import type { ThemeProviderProps } from 'next-themes';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// main.tsx runs on import, so each test resets the module registry and imports
// it again with the browser set up the way that test needs.
const mocks = vi.hoisted(() => {
  const render = vi.fn<(element: ReactElement) => void>();
  return {
    state: { supabaseConfigured: true },
    render,
    createRoot: vi.fn(() => ({ render })),
    normalizeSavedTheme: vi.fn(),
    initOnlineStatus: vi.fn(),
    initSentry: vi.fn(),
  };
});

vi.mock('react-dom/client', () => ({ createRoot: mocks.createRoot }));

vi.mock('@/App', () => ({ default: () => null }));

vi.mock('@/integrations/supabase/client', () => ({
  get isSupabaseConfigured() {
    return mocks.state.supabaseConfigured;
  },
}));

vi.mock('@/utils/normalizeSavedTheme', () => ({
  normalizeSavedTheme: mocks.normalizeSavedTheme,
}));

vi.mock('@/utils/onlineStatus', () => ({ initOnlineStatus: mocks.initOnlineStatus }));

vi.mock('@/utils/sentry', () => ({ initSentry: mocks.initSentry }));

const addRootElement = () => {
  const rootElement = document.createElement('div');
  rootElement.id = 'root';
  document.body.appendChild(rootElement);
  return rootElement;
};

const renderedElement = () => mocks.render.mock.calls[0][0];

describe('main (app start)', () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.state.supabaseConfigured = true;
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('fixes a saved retired theme before the app renders', async () => {
    addRootElement();

    await import('../main');

    expect(mocks.initOnlineStatus).toHaveBeenCalledTimes(1);
    expect(mocks.normalizeSavedTheme).toHaveBeenCalledTimes(1);
    expect(mocks.render).toHaveBeenCalledTimes(1);
    const themeFixedAt = mocks.normalizeSavedTheme.mock.invocationCallOrder[0];
    expect(themeFixedAt).toBeLessThan(mocks.createRoot.mock.invocationCallOrder[0]);
    expect(themeFixedAt).toBeLessThan(mocks.render.mock.invocationCallOrder[0]);
  });

  it('mounts the app on #root inside a light and dark theme provider', async () => {
    const rootElement = addRootElement();

    await import('../main');
    const { ThemeProvider } = await import('next-themes');

    expect(mocks.createRoot).toHaveBeenCalledWith(rootElement);
    const element = renderedElement() as ReactElement<ThemeProviderProps>;
    expect(element.type).toBe(ThemeProvider);
    expect(element.props).toMatchObject({
      attribute: 'class',
      defaultTheme: 'dark',
      themes: ['light', 'dark'],
      enableSystem: false,
      scriptProps: { type: 'text/plain' },
    });
  });

  it('shows the configuration screen when Supabase is not set up', async () => {
    mocks.state.supabaseConfigured = false;
    addRootElement();

    await import('../main');
    const { ThemeProvider } = await import('next-themes');

    expect(mocks.render).toHaveBeenCalledTimes(1);
    const element = renderedElement();
    expect(element.type).not.toBe(ThemeProvider);
    expect(element.type).toBe('div');
    expect(JSON.stringify(element.props)).toContain('App configuration missing');
  });

  it('starts Sentry at the first idle moment when the browser supports it', async () => {
    const requestIdleCallback = vi.fn((callback: () => void) => callback());
    vi.stubGlobal('requestIdleCallback', requestIdleCallback);
    addRootElement();

    await import('../main');

    expect(requestIdleCallback).toHaveBeenCalledWith(expect.any(Function), { timeout: 8000 });
    expect(mocks.initSentry).toHaveBeenCalledTimes(1);
  });

  it('starts Sentry on the next task when the browser has no idle callback', async () => {
    expect('requestIdleCallback' in window).toBe(false);
    vi.useFakeTimers();
    addRootElement();

    await import('../main');

    expect(mocks.initSentry).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(mocks.initSentry).toHaveBeenCalledTimes(1);
  });

  it('stops with a clear error when the page has no #root element', async () => {
    await expect(import('../main')).rejects.toThrow('Failed to find the root element');

    expect(mocks.createRoot).not.toHaveBeenCalled();
  });
});
