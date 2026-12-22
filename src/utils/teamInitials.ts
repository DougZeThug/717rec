/**
 * The letters drawn in place of a team's logo when it has none (or it failed
 * to load).
 *
 * - Two or more words: the first character of the first two (Rail Riders RR,
 *   Sha-Bags SB, Baggin' & Braggin' BB, 717 Crew 7C).
 * - One word: its first two letters or digits (Offdogs OF).
 * - No letter or digit at all (an emoji name): the first whole character, so
 *   an emoji is never cut in half.
 * - Empty: "?".
 *
 * Words are split on spaces, "-", "/" and "_". Other symbols are dropped from
 * each word, and a word with no letter or digit left ("&") is skipped. A
 * leading "The" is kept on purpose: it is part of the name.
 *
 * It used to be the first two characters of the name, so Rail Riders read
 * "Ra" and two teams that start alike looked the same.
 */
const WORD_BREAK = /[\s\-/_]+/u;
const NOT_LETTER_OR_DIGIT = /[^\p{L}\p{N}]/gu;

// Built once, on first use: building one is slow and this runs for every logo.
let graphemeSegmenter: Intl.Segmenter | undefined;

/** The first user-perceived character (an emoji with its joiners), not half of one. */
const firstCharacter = (text: string): string => {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    graphemeSegmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const [first] = graphemeSegmenter.segment(text);
    return first?.segment ?? '';
  }
  return Array.from(text)[0] ?? '';
};

export const teamInitials = (teamName: string): string => {
  const name = teamName.trim();
  if (!name) return '?';

  const words = name
    .split(WORD_BREAK)
    .map((word) => word.replace(NOT_LETTER_OR_DIGIT, ''))
    .filter(Boolean);

  if (words.length >= 2) {
    return words
      .slice(0, 2)
      .map((word) => Array.from(word)[0] ?? '')
      .join('')
      .toUpperCase();
  }
  if (words.length === 1) {
    return Array.from(words[0]).slice(0, 2).join('').toUpperCase();
  }
  return firstCharacter(name);
};
