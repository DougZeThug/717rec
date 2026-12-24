import React from 'react';
import { Link } from 'react-router';

import { HelpAccordionItem } from '../HelpAccordionItem';

export const WelcomeSection: React.FC = () => {
  return (
    <HelpAccordionItem value="welcome" title="Welcome to 717REC">
      <p>No opponent yet? Timeslots are posted before match-ups. Look at Schedule again later.</p>
      <p>
        Score missing? Use Report a score above. Score wrong? Send it on{' '}
        <Link
          to="/contact?type=score"
          className="hit-area-44 text-primary-text underline underline-offset-4"
        >
          Contact
        </Link>
        .
      </p>
      <div className="grid gap-3">
        <div className="p-3 bg-muted/50 rounded-lg">
          <strong>Public Visitors:</strong> View standings, schedules, team stats, and playoff
          brackets.
        </div>
        <div className="p-3 bg-muted/50 rounded-lg">
          <strong>Players:</strong> Access all public features plus the message board and team
          details.
        </div>
        <div className="p-3 bg-muted/50 rounded-lg">
          <strong>Admins:</strong> Full access to league management including scoring, scheduling,
          and season configuration.
        </div>
      </div>
    </HelpAccordionItem>
  );
};
