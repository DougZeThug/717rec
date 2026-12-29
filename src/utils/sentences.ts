/** "St.", "Mr.", "T.": a short word with a capital is a name, not an ending. */
const SHORT_NAME = /^\p{Lu}\p{L}{0,2}\.$/u;

/**
 * A headline cut into its sentences, so that each one can keep a line of its
 * own. Joined with one space they are the headline again.
 */
export const splitSentences = (text: string): string[] => {
  const sentences: string[][] = [[]];
  for (const word of text.split(' ')) {
    const current = sentences[sentences.length - 1];
    current.push(word);
    if (/[.?!]$/u.test(word) && !SHORT_NAME.test(word)) sentences.push([]);
  }
  return sentences.filter((words) => words.length > 0).map((words) => words.join(' '));
};
