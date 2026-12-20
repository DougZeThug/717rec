import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { focusTeamRow } from '../focusTeamRow';

const scrollIntoView = vi.fn();

const row = (html: string): HTMLElement => {
  const element = document.createElement('div');
  element.innerHTML = html;
  document.body.append(element);
  return element;
};

describe('focusTeamRow', () => {
  beforeEach(() => {
    // jsdom has no layout, so it has no scrollIntoView.
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('brings the row into view and focuses its team link', () => {
    const element = row('<span>3</span><a href="/teams/pin-pals">Pin Pals</a>');

    focusTeamRow(element, 'smooth');

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    expect(element.querySelector('a')).toHaveFocus();
    // The row itself is not made a tab stop when its link takes focus.
    expect(element).not.toHaveAttribute('tabindex');
  });

  it('focuses the row itself when it has no team link', () => {
    const element = row('<span>3</span><span>Pin Pals</span>');

    focusTeamRow(element, 'auto');

    expect(element).toHaveAttribute('tabindex', '-1');
    expect(element).toHaveFocus();
  });

  it('keeps a tab stop the row already has', () => {
    const element = row('<span>Pin Pals</span>');
    element.setAttribute('tabindex', '0');

    focusTeamRow(element, 'auto');

    expect(element).toHaveAttribute('tabindex', '0');
    expect(element).toHaveFocus();
  });

  it('does nothing when the row is not on the page', () => {
    focusTeamRow(null, 'smooth');
    focusTeamRow(undefined, 'smooth');

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.body).toHaveFocus();
  });
});
