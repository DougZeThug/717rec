/**
 * Fails the Lighthouse run when a report scored the wrong page.
 *
 * The app is a single-page app. This check reads every `lhr-*.json` report that
 * `lhci collect` wrote and stops CI when the page ended on a different path than
 * the one asked for (for example, a redirect), or when there are no reports.
 *
 * It cannot see the page text: a Lighthouse report does not hold it, and the
 * "Missed the board" and "Team Not Found" screens keep the address that was
 * asked for. e2e/lighthouse-pages.spec.ts opens the same pages in a browser
 * and checks that each one shows its own heading.
 *
 * Usage: node tools/verify-lighthouse-pages.mjs [reportDir]
 * (reportDir defaults to `.lighthouseci`). No dependencies.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pathnameOf = (url) => {
  try {
    return new URL(url).pathname;
  } catch {
    return null;
  }
};

function parseJson(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, value: undefined };
  }
}

/**
 * Checks one Lighthouse report (the raw JSON text).
 * Returns the requested URL and a list of problems (empty when it is fine).
 */
export function checkLighthouseReport(text) {
  const parsed = parseJson(text);
  if (!parsed.ok) {
    return { url: '(unknown)', problems: ['the report is not valid JSON'] };
  }
  const report = parsed.value;

  const requestedUrl = typeof report?.requestedUrl === 'string' ? report.requestedUrl : '';
  const finalUrl = report?.finalDisplayedUrl ?? report?.finalUrl;
  const problems = [];

  const requestedPath = pathnameOf(requestedUrl);
  const finalPath = typeof finalUrl === 'string' ? pathnameOf(finalUrl) : null;
  if (requestedPath === null || finalPath === null) {
    problems.push('the report has no usable requested or final URL');
  } else if (requestedPath !== finalPath) {
    problems.push(`asked for ${requestedPath} but the page ended on ${finalPath}`);
  }

  return { url: requestedUrl || '(unknown)', problems };
}

async function main() {
  const dir = process.argv[2] ?? '.lighthouseci';
  const names = await readdir(dir).catch(() => null);
  if (names === null) {
    console.error(`FAIL: cannot read ${dir}. Run "npx lhci collect" first.`);
    return 1;
  }

  const reports = names.filter((name) => /^lhr-.*\.json$/.test(name)).sort();
  if (reports.length === 0) {
    console.error(`FAIL: no lhr-*.json reports in ${dir}.`);
    return 1;
  }

  const okUrls = new Map();
  let failed = false;
  for (const name of reports) {
    const { url, problems } = checkLighthouseReport(await readFile(path.join(dir, name), 'utf8'));
    if (problems.length > 0) {
      failed = true;
      console.error(`FAIL ${name} (${url}): ${problems.join('; ')}`);
    } else {
      okUrls.set(url, (okUrls.get(url) ?? 0) + 1);
    }
  }

  if (failed) {
    console.error('Lighthouse scored the wrong page. Fix the route or lighthouserc.json.');
    return 1;
  }

  for (const [url, count] of okUrls) {
    console.log(`OK ${url} (${count} report${count === 1 ? '' : 's'})`);
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
