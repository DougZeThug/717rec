import { useEffect, useMemo, useRef } from 'react';

import { toast } from '@/hooks/useToast';

/**
 * A scoring question lives in the panel it is about. When another phone changes
 * the match, the panel can go away and take the open question with it. This
 * tells the scorer so, unless they left the page themselves.
 */
export const useQuestionClosedNotice = (description: string) => {
  const openOn = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (openOn.current !== window.location.pathname) return;
      toast({ title: 'The match changed', description });
    },
    // The words of a question do not change while it is open.
    [description]
  );
  return useMemo(
    () => ({
      isOpen: () => openOn.current !== null,
      setOpen: (open: boolean) => {
        openOn.current = open ? window.location.pathname : null;
      },
    }),
    []
  );
};
