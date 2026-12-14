import React from 'react';
import { Link } from 'react-router';

import PaperSection from '@/components/home/PaperSection';
import { cn } from '@/lib/utils';

/**
 * The home page's way in to the league's one message form.
 *
 * This used to be a second, different form (UX audit H-02): league business
 * here, support on `/contact`, each telling the reader to use the other. There
 * is one form now, so the home page points at it instead of competing with it.
 *
 * The `contact-panel` id is kept: it is what the old cross-referral links and
 * any bookmark pointed at, and it still lands somewhere that leads to the form.
 */
const ContactCard: React.FC = () => (
  <PaperSection id="contact-panel" title="Contact" meta="One form for everything">
    <div className="flex flex-col gap-3 px-3 py-4 md:py-6">
      <h3 className="paper-display text-balance text-[44px] text-paper-ink md:text-[64px] dark:text-paper-cream">
        Need something from the league?
      </h3>
      <p className="max-w-xl text-sm text-muted-foreground md:text-base">
        A timeslot change, a score to fix, joining the league, a bug, or just a question — it all
        goes through one form.
      </p>
    </div>
    <Link
      to="/contact"
      className={cn(
        'paper-mono flex min-h-13 items-center justify-between border-t px-3 text-sm no-underline',
        'border-paper-ink bg-paper-ink text-paper-cream hover:bg-paper-ink/90',
        'dark:border-paper-cream dark:bg-paper-cream dark:text-paper-ink dark:hover:bg-paper-cream/90',
        'focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-paper-orange'
      )}
    >
      Send us a message
      <span aria-hidden="true">→</span>
    </Link>
  </PaperSection>
);

export default ContactCard;
