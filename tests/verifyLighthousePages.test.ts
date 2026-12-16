import { describe, expect, it } from 'vitest';

import { checkLighthouseReport } from '../tools/verify-lighthouse-pages.mjs';

/**
 * The CI guard that stops Lighthouse from scoring a page it was not asked for.
 * See tools/verify-lighthouse-pages.mjs. The page text is checked in a browser
 * by e2e/lighthouse-pages.spec.ts, because a Lighthouse report does not hold it.
 */

const report = (requestedUrl: string, finalDisplayedUrl: string) =>
  JSON.stringify({ requestedUrl, finalDisplayedUrl });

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
