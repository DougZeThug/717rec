import { describe, expect, it } from 'vitest';

import { checkLighthouseReport } from '../tools/verify-lighthouse-pages.mjs';

/**
 * The CI guard that stops Lighthouse from scoring the not-found page.
 * See tools/verify-lighthouse-pages.mjs.
 */

const report = (requestedUrl: string, finalDisplayedUrl: string, body = 'Schedule') =>
  JSON.stringify({ requestedUrl, finalDisplayedUrl, audits: { title: body } });

describe('checkLighthouseReport', () => {
  it('passes a report that scored the page it asked for', () => {
    const result = checkLighthouseReport(
      report('http://localhost:45123/schedule', 'http://localhost:45123/schedule')
    );

    expect(result).toEqual({ url: 'http://localhost:45123/schedule', problems: [] });
  });

  it('ignores a query string or trailing hash on the same path', () => {
    const result = checkLighthouseReport(
      report('http://localhost:45123/', 'http://localhost:45123/?utm=1#top')
    );

    expect(result.problems).toEqual([]);
  });

  it('fails when the page ended on another path', () => {
    const result = checkLighthouseReport(
      report('http://localhost:45123/teams/abc', 'http://localhost:45123/teams')
    );

    expect(result.problems).toEqual(['asked for /teams/abc but the page ended on /teams']);
  });

  it('fails the old CI report that scored the "Missed the board" page', () => {
    const result = checkLighthouseReport(
      report(
        'http://localhost:45123/index.html',
        'http://localhost:45123/index.html',
        '<h1>Missed the board</h1>'
      )
    );

    expect(result.problems).toEqual(['the page shows "Missed the board"']);
  });

  it('fails a team page that did not load', () => {
    const result = checkLighthouseReport(
      report(
        'http://localhost:45123/teams/ad4ec289-fd85-4322-8ebb-68647607de23',
        'http://localhost:45123/teams/ad4ec289-fd85-4322-8ebb-68647607de23',
        'Team Not Found'
      )
    );

    expect(result.problems).toEqual(['the page shows "Team Not Found"']);
  });

  it('reads the older finalUrl field when finalDisplayedUrl is missing', () => {
    const text = JSON.stringify({
      requestedUrl: 'http://localhost:45123/stats',
      finalUrl: 'http://localhost:45123/stats',
    });

    expect(checkLighthouseReport(text).problems).toEqual([]);
  });

  it('fails a report with no usable URL or bad JSON', () => {
    expect(checkLighthouseReport(JSON.stringify({})).problems).toEqual([
      'the report has no usable requested or final URL',
    ]);
    expect(checkLighthouseReport('not json')).toEqual({
      url: '(unknown)',
      problems: ['the report is not valid JSON'],
    });
  });
});
