// How much of a typed search the page repeats back. A long word with no spaces
// would otherwise run past the edge of a phone.
const MAX_ECHOED_SEARCH = 30;

/** The typed search as the page repeats it: trimmed, and cut when long. */
export const echoSearch = (searchTerm: string): string => {
  const typed = searchTerm.trim();
  return typed.length > MAX_ECHOED_SEARCH ? `${typed.slice(0, MAX_ECHOED_SEARCH)}…` : typed;
};
