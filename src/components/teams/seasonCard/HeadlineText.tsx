import React, { Fragment } from 'react';

import { splitSentences } from '@/utils/sentences';

/**
 * A headline that breaks between its sentences when they do not fit on one
 * line: "They both swept us." and, under it, "We beat both for the title." A
 * sentence too long for the line wraps inside its own block. Used on the page
 * and in the picture, which have their own widths.
 */
const HeadlineText: React.FC<{ children: string }> = ({ children }) => {
  const sentences = splitSentences(children);
  if (sentences.length < 2) return children;
  return sentences.map((sentence, index) => (
    <Fragment key={sentence}>
      {index > 0 && ' '}
      <span style={{ display: 'inline-block' }}>{sentence}</span>
    </Fragment>
  ));
};

export default HeadlineText;
