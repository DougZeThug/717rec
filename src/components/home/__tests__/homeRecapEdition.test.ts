import { describe, expect, it } from 'vitest';

import type { RecapEditionWithVersion } from '@/services/recapEditions/RecapEditionService';

import { pickHomeRecapEdition } from '../homeRecapEdition';

const edition = (seasonId: string, week: number) =>
  ({
    edition: { id: `e-${seasonId}-${week}`, season_id: seasonId, week_number: week },
    version: { id: 'v-1' },
    facts: { seasonSlug: 'fall-2026', seasonName: 'Fall 2026', weekNumber: week },
  }) as unknown as RecapEditionWithVersion;

const FALL = { id: 's-fall' };

describe('pickHomeRecapEdition', () => {
  it("shows the edition for the active season's latest week, undated", () => {
    const published = edition('s-fall', 7);
    expect(pickHomeRecapEdition(published, FALL, 7)).toEqual({ edition: published, dated: false });
  });

  it('gives way to the automatic card once a later week has a final match', () => {
    expect(pickHomeRecapEdition(edition('s-fall', 7), FALL, 8)).toBeNull();
  });

  it('gives way when the edition is from another season, even with the same week number', () => {
    expect(pickHomeRecapEdition(edition('s-summer', 7), FALL, 7)).toBeNull();
  });

  it('gives way when the active season has no final match yet, or is in its playoffs', () => {
    expect(pickHomeRecapEdition(edition('s-fall', 7), FALL, null)).toBeNull();
  });

  it("keeps last season's final edition in the off-season, with its season named", () => {
    const published = edition('s-summer', 12);
    expect(pickHomeRecapEdition(published, null, null)).toEqual({
      edition: published,
      dated: true,
    });
  });

  it('dates the edition when the active season could not be read', () => {
    const published = edition('s-fall', 7);
    expect(pickHomeRecapEdition(published, undefined, 7)).toEqual({
      edition: published,
      dated: true,
    });
  });

  it('shows nothing when nothing is published', () => {
    expect(pickHomeRecapEdition(null, FALL, 7)).toBeNull();
    expect(pickHomeRecapEdition(undefined, null, null)).toBeNull();
  });
});
