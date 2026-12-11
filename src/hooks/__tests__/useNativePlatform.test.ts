import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const isNativePlatform = vi.hoisted(() => vi.fn<() => boolean>());

vi.mock('@/services/auth/nativeAuth', () => ({ isNativePlatform }));

import { useNativePlatform } from '../useNativePlatform';

describe('useNativePlatform', () => {
  it('reports a web browser as not native', () => {
    isNativePlatform.mockReturnValue(false);

    const { result } = renderHook(() => useNativePlatform());

    expect(result.current.isNative).toBe(false);
  });

  it('reports a native shell as native from the first render', () => {
    isNativePlatform.mockReturnValue(true);
    const seen: boolean[] = [];

    renderHook(() => {
      const value = useNativePlatform();
      seen.push(value.isNative);
      return value;
    });

    expect(seen[0]).toBe(true);
  });

  it('checks the platform once, not on every render', () => {
    isNativePlatform.mockReturnValue(false);

    const { rerender } = renderHook(() => useNativePlatform());
    rerender();
    rerender();

    expect(isNativePlatform).toHaveBeenCalledTimes(1);
  });
});
