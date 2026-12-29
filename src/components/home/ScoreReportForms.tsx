import React, { useEffect, useMemo, useRef, useState } from 'react';

import { DeferredForm } from '@/components/shared/DeferredForm';

import { ReportFormContext, type ReportFormTarget, scoreForm } from './reportFormContext';

/**
 * The page's one score report form. It stands above the lists, not in a row: a
 * match can leave its list while the reader types (it got a result, or their
 * team changed), and the form must stay to say so and to keep the text.
 */
export const ScoreReportForms: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [target, setTarget] = useState<ReportFormTarget | null>(null);
  const [lastName, setLastName] = useState<string | null>(null);
  const noteRef = useRef<HTMLSpanElement>(null);
  const openId = target?.match.id ?? null;
  const context = useMemo(() => ({ openId, openForm: setTarget }), [openId]);

  // After the row's button had its turn: with that row gone, nothing took the focus.
  useEffect(() => {
    if (!openId && document.activeElement === document.body) {
      noteRef.current?.focus({ preventScroll: true });
    }
  }, [openId]);

  const close = () => {
    setLastName(target?.matchName ?? null);
    setTarget(null);
  };

  return (
    <ReportFormContext.Provider value={context}>
      {children}
      {lastName && !target && (
        <span ref={noteRef} tabIndex={-1} className="sr-only">
          {lastName}: score report closed
        </span>
      )}
      {target && (
        <DeferredForm loader={scoreForm} name="score form" onDismiss={close}>
          {(ScoreSubmissionModal) => (
            <ScoreSubmissionModal
              {...target}
              open
              onClose={close}
              onMakeCorrection={() => setTarget({ ...target, isCorrection: true })}
            />
          )}
        </DeferredForm>
      )}
    </ReportFormContext.Provider>
  );
};
