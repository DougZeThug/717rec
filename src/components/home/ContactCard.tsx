import { ArrowRight, Mail } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import PaperSection from '@/components/home/PaperSection';
import { Button } from '@/components/ui/button';
import { useSeasonalTheme } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

const ContactLinkButton: React.FC = () => (
  <Button asChild className="gap-2">
    <Link to="/contact">
      Send us a message
      <ArrowRight className="size-4" aria-hidden />
    </Link>
  </Button>
);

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
const PaperContactCard: React.FC = () => (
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
        'paper-mono flex min-h-13 items-center justify-between border-t px-4 text-sm no-underline',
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

const WinterContactCard: React.FC = () => (
  <section
    id="contact-panel"
    className={cn(
      'relative mt-6 overflow-hidden rounded-xl border border-border bg-card/60 px-4 py-6 md:px-8 md:py-8',
      'shadow-xs'
    )}
  >
    <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 text-center">
      <div className="rounded-full bg-primary/10 p-3">
        <Mail className="size-6 text-primary" aria-hidden />
      </div>
      <div>
        <h2 className="text-xl font-semibold text-foreground md:text-2xl">
          Need something from the league?
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          A timeslot change, a score to fix, joining the league, a bug, or just a question — it all
          goes through one form.
        </p>
      </div>
      <ContactLinkButton />
    </div>
  </section>
);

const ContactCard: React.FC = () => {
  const { shouldApplyWinter } = useSeasonalTheme();
  return shouldApplyWinter ? <WinterContactCard /> : <PaperContactCard />;
};

export default ContactCard;
