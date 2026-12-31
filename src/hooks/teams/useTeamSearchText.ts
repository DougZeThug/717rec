import { useState } from 'react';
import { useLocation, useNavigationType, useSearchParams } from 'react-router';

const PARAM = 'q';
/** On the entries that the field writes, to tell them from a link to this page. */
const TYPED = 'find-team';

/**
 * The text of "Find a team", kept in the address as `?q=`. The field has its own
 * copy: the address follows a moment later, and must not take a letter back.
 */
export const useTeamSearchText = (): [string, (text: string) => void] => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { key, state } = useLocation();
  const navigationType = useNavigationType();
  const linked = searchParams.get(PARAM) ?? '';
  const [text, setText] = useState(linked);

  // The Teams tab, or Back, brings its own text.
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {
    setSeenKey(key);
    if (state !== TYPED || navigationType === 'POP') setText(linked);
  }

  const search = (next: string) => {
    setText(next);
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        if (next.trim()) params.set(PARAM, next.trim());
        else params.delete(PARAM);
        return params;
      },
      { replace: true, preventScrollReset: true, state: TYPED }
    );
  };
  return [text, search];
};
