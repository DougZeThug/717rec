import React from 'react';

/** A sentence whose scores never break over two lines ("2–" and "0"). */
const ScoreText: React.FC<{ children: string }> = ({ children }) =>
  children.split(/(\d+–\d+[.,:]?)/u).map((part, index) =>
    index % 2 === 0 ? (
      part
    ) : (
      // The parts of one fixed sentence: their order is all that tells them apart.
      <span key={index} style={{ whiteSpace: 'nowrap' }}>
        {part}
      </span>
    )
  );

export default ScoreText;
