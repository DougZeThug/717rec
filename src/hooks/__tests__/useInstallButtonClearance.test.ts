import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  INSTALL_CLEAR_ANCHOR,
  INSTALL_CLEAR_FLAG,
  useInstallButtonClearance,
} from '../useInstallButtonClearance';

type Callback = (entries: Array<{ isIntersecting: boolean }>) => void;

let lastCallback: Callback | null = null;
const observe = vi.fn();
const disconnect = vi.fn();

class FakeObserver {
  constructor(callback: Callback) {
    lastCallback = callback;
  }
  observe = observe;
  disconnect = disconnect;
}

const addAnchor = () => {
  const anchor = document.createElement('span');
  anchor.setAttribute(INSTALL_CLEAR_ANCHOR, '');
  document.body.appendChild(anchor);
  return anchor;
};

describe('useInstallButtonClearance', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    document.body.removeAttribute(INSTALL_CLEAR_FLAG);
    lastCallback = null;
  });

  it('sets the flag only while the footer end is on screen', () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    const anchor = addAnchor();

    renderHook(() => useInstallButtonClearance());
    expect(observe).toHaveBeenCalledWith(anchor);
    expect(document.body.hasAttribute(INSTALL_CLEAR_FLAG)).toBe(false);

    lastCallback?.([{ isIntersecting: true }]);
    expect(document.body.hasAttribute(INSTALL_CLEAR_FLAG)).toBe(true);

    lastCallback?.([{ isIntersecting: false }]);
    expect(document.body.hasAttribute(INSTALL_CLEAR_FLAG)).toBe(false);
  });

  it('clears the flag when Home unmounts', () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    addAnchor();

    const { unmount } = renderHook(() => useInstallButtonClearance());
    lastCallback?.([{ isIntersecting: true }]);
    unmount();

    expect(disconnect).toHaveBeenCalled();
    expect(document.body.hasAttribute(INSTALL_CLEAR_FLAG)).toBe(false);
  });

  it('leaves the button hidden without IntersectionObserver', () => {
    // setupTests adds an IntersectionObserver; take it away for this test only.
    const saved = globalThis.IntersectionObserver;
    Reflect.deleteProperty(globalThis, 'IntersectionObserver');
    try {
      expect(typeof IntersectionObserver).toBe('undefined');
      addAnchor();

      renderHook(() => useInstallButtonClearance());
      expect(document.body.hasAttribute(INSTALL_CLEAR_FLAG)).toBe(false);
    } finally {
      globalThis.IntersectionObserver = saved;
    }
  });
});
