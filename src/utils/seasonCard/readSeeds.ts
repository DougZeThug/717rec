/** A place in the list a bracket was made from. */
interface SeedRow {
  teamId: string | null;
  position: number | null;
}

/**
 * The seed of each team in one bracket, or none at all when the list is not
 * whole. Some old brackets store a place twice, or a place with no team: then
 * no seed in them can be trusted. A row with no place is no part of the list.
 */
export const readSeeds = (rows: readonly SeedRow[]): Record<string, number> => {
  const placed = rows.filter((row) => row.position !== null);
  const seeds = new Map(placed.map(({ teamId, position }) => [teamId, position]));
  const order = [...seeds.values()].sort((a, b) => Number(a) - Number(b));
  const isWhole =
    seeds.size === placed.length &&
    !seeds.has(null) &&
    order.every((position, index) => position === index + 1);
  return isWhole ? (Object.fromEntries(seeds) as Record<string, number>) : {};
};
