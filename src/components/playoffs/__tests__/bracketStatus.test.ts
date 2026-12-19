import { describe, expect, it } from 'vitest';

import { bracketViewLabel, readBracketStatus } from '../bracketStatus';

// The list button and the line above an open bracket share this rule, so a
// bracket is never "live" in one place and "upcoming" in the other.
describe('readBracketStatus and bracketViewLabel', () => {
  it.each([
    ['completed', true, 'Final results', 'View Final Results'],
    ['completed', false, 'Final results', 'View Final Results'],
    ['in_progress', true, 'Live', 'View Live Bracket'],
    ['pending', true, 'Upcoming', 'View Upcoming Bracket'],
  ])('%s, season in play %s: line "%s", button "%s"', (state, inPlay, line, button) => {
    const status = readBracketStatus(state, inPlay);
    expect(status?.label).toBe(line);
    expect(bracketViewLabel(status)).toBe(button);
  });

  it.each(['pending', 'in_progress'])(
    'says nothing about play for a %s bracket in another season',
    (state) => {
      const status = readBracketStatus(state, false);
      expect(status).toBeNull();
      expect(bracketViewLabel(status)).toBe('View Bracket');
    }
  );

  it('says nothing for a bracket with no stored state', () => {
    expect(readBracketStatus(undefined, true)).toBeNull();
    expect(bracketViewLabel(null)).toBe('View Bracket');
  });

  it('adds the live detail only while realtime is open', () => {
    expect(readBracketStatus('in_progress', true, true)?.detail).toBe('updates as scores come in');
    expect(readBracketStatus('in_progress', true, false)?.detail).toBeUndefined();
  });
});
