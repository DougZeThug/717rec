import { format } from 'date-fns';
import type { LucideIcon } from 'lucide-react';
import { Calendar, Info, MapPin, Users } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import PageLayout from '@/components/layout/PageLayout';
import SeoHead from '@/components/seo/SeoHead';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { leagueDayDate } from '@/utils/leagueNight';
import { NEXT_SEASON_START } from '@/utils/nextSeason';

const SIGNUP_LINK = '/contact?type=join_league&source=join_page';

/** "Jan 7, 2027". The constant itself, so the page never loses its date. */
const START_DATE = format(leagueDayDate(NEXT_SEASON_START), 'MMM d, yyyy');

const JoinHeader: React.FC = () => (
  // paper-flyer: on the paper page the header is a navy flyer block with a
  // poster title (src/styles/paper.css).
  <div className="paper-flyer flex flex-col items-center text-center mb-8 md:mb-12">
    <img
      src="/images/logo/logo-717rec-300.webp"
      srcSet="/images/logo/logo-717rec-96.webp 96w, /images/logo/logo-717rec-192.webp 192w, /images/logo/logo-717rec-300.webp 300w, /images/logo/logo-717rec-600.webp 600w"
      sizes="(min-width: 768px) 128px, 96px"
      alt="717REC Logo"
      className="w-24 h-24 mb-6 md:w-32 md:h-32 drop-shadow-md"
    />
    <h1 className="paper-flyer-title text-4xl md:text-5xl font-bebas mb-4 text-foreground">
      Join the League
    </h1>
    <p className="text-lg md:text-xl text-muted-foreground max-w-2xl font-light italic">
      Thursday night cornhole in Lancaster, PA.
    </p>
    <Button asChild size="lg" className="paper-cta mt-6">
      <Link to={SIGNUP_LINK}>Sign up for the league</Link>
    </Button>
  </div>
);

interface InfoSectionProps {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

const InfoSection: React.FC<InfoSectionProps> = ({ icon: Icon, title, subtitle, children }) => (
  // paper-section: a section on a heavy ink rule.
  <section className="paper-section border-t border-border pt-6">
    <div className="mb-4">
      <h2 className="paper-caps flex items-center gap-2 text-xl font-semibold">
        <Icon className="paper-icon w-5 h-5 text-primary" />
        {title}
      </h2>
      <p className="text-sm text-muted-foreground">{subtitle}</p>
    </div>
    <div className="space-y-4">{children}</div>
  </section>
);

interface DetailRowProps {
  label: string;
  value: string;
  /** The last row in a section has no bottom rule. */
  last?: boolean;
  valueClassName?: string;
}

const DetailRow: React.FC<DetailRowProps> = ({ label, value, last = false, valueClassName }) => (
  <div
    className={cn('flex justify-between items-center', !last && 'border-b border-border/50 pb-2')}
  >
    <span className="paper-caps text-muted-foreground text-sm">{label}</span>
    <span className={cn('font-semibold', valueClassName)}>{value}</span>
  </div>
);

const SeasonDetails: React.FC = () => (
  <InfoSection icon={Calendar} title="Season Details" subtitle="When we play">
    <DetailRow label="Start Date" value={START_DATE} />
    <DetailRow label="Schedule" value="Thursdays" />
    <DetailRow label="Timeslots" value="6:00 PM – 10:00 PM" />
    <DetailRow label="Duration" value="One-hour slots" last />
  </InfoSection>
);

const LocationAndCost: React.FC = () => (
  <InfoSection icon={MapPin} title="Location & Cost" subtitle="Where and how much">
    <div className="flex flex-col border-b border-border/50 pb-2">
      <span className="paper-caps text-muted-foreground text-sm mb-1">Location</span>
      <span className="font-semibold">Marion Court Room</span>
      <span className="text-sm text-muted-foreground">7 E Marion St, Lancaster PA 17602</span>
    </div>
    <DetailRow
      label="Price"
      value="$50 per team"
      valueClassName="paper-price text-lg text-foreground"
    />
    <DetailRow label="Team Size" value="2 players (Solo allowed)" last />
  </InfoSection>
);

const JoinDetails: React.FC = () => (
  <div className="grid gap-6 md:grid-cols-2">
    <SeasonDetails />
    <LocationAndCost />
  </div>
);

const JoinButtons: React.FC = () => (
  <div className="flex flex-col sm:flex-row gap-4 w-full justify-center">
    <Button asChild size="lg" className="paper-cta h-14 px-8 text-lg font-semibold">
      <Link to={SIGNUP_LINK}>
        <Users className="mr-2 h-5 w-5" />
        Join as a Team
      </Link>
    </Button>
    <Button
      asChild
      size="lg"
      variant="outline"
      className="paper-button h-14 px-8 text-lg font-semibold"
    >
      <Link to="/contact?type=join_league&solo=true&source=join_page">Join as a Solo Player</Link>
    </Button>
  </div>
);

const JoinFooter: React.FC = () => (
  <div className="mt-10 flex flex-col items-center gap-6">
    <div className="paper-note border-t border-border py-4 flex gap-3 max-w-lg">
      <Info className="paper-icon w-5 h-5 text-primary shrink-0 mt-0.5" />
      <p className="text-sm text-muted-foreground">
        Registering a team? You&apos;ll need a team name and both players’ names. Joining solo? Let
        the league know you need a partner.
      </p>
    </div>
    <JoinButtons />
  </div>
);

const Join: React.FC = () => {
  return (
    <>
      <SeoHead
        title="Join the League — 717REC"
        description={`Register for the upcoming 717REC cornhole league season starting ${START_DATE} at Marion Court Room.`}
        path="/join"
      />
      <PageLayout className="flex flex-col gap-6 md:gap-10 pb-12">
        <div className="container mx-auto px-4 max-w-4xl pt-4 md:pt-8">
          <JoinHeader />
          <JoinDetails />
          <JoinFooter />
        </div>
      </PageLayout>
    </>
  );
};

export default Join;
