import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Lint ratchet: the number of old lint problems may only go down.
 *
 * eslint-suppressions.json (repo root) lists old problems that ESLint does not
 * report yet, per file and per rule. New code must pass every rule. This test
 * pins the total per rule, so the list cannot grow without someone noticing.
 *
 * - The numbers may only go down. Never raise one.
 * - After you fix a suppressed problem, run `npm run lint:prune`. Then lower
 *   the number for that rule below (remove the rule when it reaches 0).
 * - Never run `eslint --suppress-all`. It hides every problem of every rule.
 * - Do not suppress a new rule without the Lead's approval.
 *
 * See CONTRIBUTING.md → Lint ratchet.
 */

type Suppressions = Record<string, Record<string, { count: number }>>;

const SUPPRESSIONS_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'eslint-suppressions.json'
);

const totalsPerRule = (suppressions: Suppressions): Record<string, number> => {
  const totals: Record<string, number> = {};
  for (const rules of Object.values(suppressions)) {
    for (const [rule, { count }] of Object.entries(rules)) {
      totals[rule] = (totals[rule] ?? 0) + count;
    }
  }
  return totals;
};

describe('eslint-suppressions.json', () => {
  it('holds no more old problems per rule than the pinned totals', () => {
    const suppressions = JSON.parse(readFileSync(SUPPRESSIONS_PATH, 'utf8')) as Suppressions;

    expect(totalsPerRule(suppressions)).toEqual({
      '@typescript-eslint/no-floating-promises': 159,
      '@typescript-eslint/no-misused-promises': 15,
      '@typescript-eslint/no-unnecessary-type-assertion': 11,
      '@typescript-eslint/no-unused-vars': 1,
      '@typescript-eslint/switch-exhaustiveness-check': 7,
      'no-console': 1,
      'no-nested-ternary': 149,
    });
  });
});
