import { describe, expect, it } from 'vitest';

import { readBracketStatus } from '../bracketStatus';
import { bracketRowStatus } from '../groupArchive';

// The list row and the line above an open bracket share this rule, so a
// bracket is never "live" in one place and "upcoming" in the other.
describe('readBracketStatus and the list row status', () => {
  it.each([
    ['completed', true, 'Final results', 'final'],
    ['completed', false, 'Final results', 'final'],
    ['in_progress', true, 'Live', 'live'],
    ['pending', true, 'Upcoming', 'upcoming'],
  ])('%s, season in play %s: line "%s", row "%s"', (state, inPlay, line, row) => {
    const status = readBracketStatus(state, inPlay);
    expect(status?.label).toBe(line);
    expect(bracketRowStatus({ state, uses_brackets_manager: true }, inPlay)).toBe(row);
  });

  it.each(['pending', 'in_progress'])(
    'says nothing about play for a %s bracket in another season',
    (state) => {
      expect(readBracketStatus(state, false)).toBeNull();
      expect(bracketRowStatus({ state, uses_brackets_manager: true }, false)).toBe('unfinished');
    }
  );

  it('says nothing for a bracket with no stored state', () => {
    expect(readBracketStatus(undefined, true)).toBeNull();
    expect(bracketRowStatus({}, true)).toBe('unfinished');
  });

  it('calls a bracket from the older tool legacy, whatever its state', () => {
    expect(bracketRowStatus({ state: 'completed', uses_brackets_manager: false }, true)).toBe(
      'legacy'
    );
  });

  it('adds the live detail only while realtime is open', () => {
    expect(readBracketStatus('in_progress', true, true)?.detail).toBe('updates as scores come in');
    expect(readBracketStatus('in_progress', true, false)?.detail).toBeUndefined();
  });
});
