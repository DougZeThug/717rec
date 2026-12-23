import React, { useEffect, useRef } from 'react';

import { Button } from '@/components/ui/button';

import type { SentRegistration } from './useRegistration';

interface RegistrationSentProps {
  sent: SentRegistration;
  onSendAnother: () => void;
}

/** Takes the form's place once the request is saved. */
const RegistrationSent: React.FC<RegistrationSentProps> = ({ sent, onSendAnother }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The button the player pressed is gone. Moving focus here brings the panel
  // on screen and has a screen reader say it.
  useEffect(() => headingRef.current?.focus(), []);

  const rows = [
    ['Team', sent.team],
    ['Players', sent.players],
    ['Reply goes to', sent.contact],
  ];

  return (
    <section>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="paper-display scroll-mt-24 text-5xl outline-hidden md:text-6xl"
      >
        Request received
      </h2>
      <p className="mt-4 text-lg">
        This is a request, not a confirmed spot yet: the league will reply to you.
      </p>
      <dl className="mt-6 border-t border-paper-ink dark:border-paper-cream">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex justify-between gap-4 border-b border-paper-ink py-3 dark:border-paper-cream"
          >
            <dt className="paper-caps shrink-0 text-sm">{label}</dt>
            <dd className="min-w-0 text-right font-semibold wrap-break-word">{value}</dd>
          </div>
        ))}
      </dl>
      <Button variant="outline" onClick={onSendAnother} className="mt-6">
        Send another request
      </Button>
    </section>
  );
};

export default RegistrationSent;
