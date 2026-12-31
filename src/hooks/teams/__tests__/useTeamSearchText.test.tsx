import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { describe, expect, it } from 'vitest';

import { useTeamSearchText } from '../useTeamSearchText';

const open = (address: string) =>
  renderHook(
    () => {
      const [text, search] = useTeamSearchText();
      return { text, search, navigate: useNavigate(), address: useLocation() };
    },
    {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <MemoryRouter initialEntries={['/help', address]}>{children}</MemoryRouter>
      ),
    }
  ).result;

describe('useTeamSearchText', () => {
  it('starts with the text of the address, and writes it back beside the rest', () => {
    const result = open('/teams?from=chat&q=hole');
    expect(result.current.text).toBe('hole');
    act(() => result.current.search('wrong hole '));
    expect(result.current.text).toBe('wrong hole ');
    expect(result.current.address.search).toBe('?from=chat&q=wrong+hole');
    act(() => result.current.search('  '));
    expect(result.current.address.search).toBe('?from=chat');
  });

  // The router replaces the entry when it has not drawn the typed address yet.
  it.each([true, false])('takes the text of a link to the page (replace: %s)', (replace) => {
    const result = open('/teams');
    act(() => result.current.search('wrong'));
    act(() => {
      void result.current.navigate('/teams', { replace });
    });
    expect(result.current.text).toBe('');
    if (replace) return;
    act(() => {
      void result.current.navigate(-1);
    });
    expect(result.current.text).toBe('wrong');
  });

  it('adds no step to Back while the reader types', () => {
    const result = open('/teams');
    act(() => result.current.search('w'));
    act(() => result.current.search('wr'));
    act(() => {
      void result.current.navigate(-1);
    });
    expect(result.current.address.pathname).toBe('/help');
  });
});
