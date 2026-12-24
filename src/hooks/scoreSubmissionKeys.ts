export const scoreSubmissionKeys = {
  all: ['score-submissions'] as const,
  /** The reader's own reports that wait for review. The user id comes last. */
  own: ['score-submissions', 'own'] as const,
};
