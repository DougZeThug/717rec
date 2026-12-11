/**
 * The storage adapter's select returns one row, a list of rows, or null.
 * This always gives a list.
 */
export const asArray = <T>(value: T | T[] | null): T[] => {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
};
