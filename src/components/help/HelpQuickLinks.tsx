import {
  BarChart3,
  Calendar,
  GitCompareArrows,
  Lightbulb,
  type LucideIcon,
  Trophy,
  Users,
} from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { growingButton } from '@/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface QuickLinkProps {
  to: string;
  icon: LucideIcon;
  label: string;
}

const QuickLink: React.FC<QuickLinkProps> = ({ to, icon: Icon, label }) => (
  <Button asChild variant="outline" className={cn(growingButton, 'w-full flex-wrap justify-start')}>
    <Link to={to}>
      <Icon className="size-4 mr-2" aria-hidden="true" />
      {label}
    </Link>
  </Button>
);

interface FirstJob {
  to: string;
  label: string;
  /** One sentence, or one short instruction for each kind of reader. */
  text: string | { who: string; how: string }[];
}

const FIRST_JOBS: FirstJob[] = [
  { to: '/join', label: 'Join the league', text: 'Sign up with a partner or on your own.' },
  {
    to: '/schedule',
    label: 'Find your match',
    text: 'See the night, the time and your opponent.',
  },
  {
    to: '/',
    label: 'Report a score',
    text: [
      {
        who: 'Approved on your team',
        how: 'In Your matches on Home, tap Score on match night. Once the match says Score owed, tap Report final.',
      },
      {
        who: 'Everyone else',
        how: 'Look under Pending Scores on Home. A match with no score is there by the next afternoon. No list means nothing is ready to report yet.',
      },
    ],
  },
];

/** The three things most people open Help for, before the topics. */
export const HelpStartHere: React.FC = () => (
  <Card className="mb-8">
    <CardHeader className="pb-2">
      <CardTitle as="h2" className="text-lg">
        Start here
      </CardTitle>
    </CardHeader>
    <CardContent>
      <ul className="divide-y divide-border">
        {FIRST_JOBS.map(({ to, label, text }) => (
          <li key={to} className="py-1">
            <Link
              to={to}
              className="flex min-h-11 items-center font-semibold underline underline-offset-4"
            >
              {label}
            </Link>
            {typeof text === 'string' ? (
              <p className="pb-2 text-sm text-muted-foreground">{text}</p>
            ) : (
              <dl className="space-y-2 pb-2 text-sm">
                {text.map(({ who, how }) => (
                  <div key={who}>
                    <dt className="font-medium">{who}</dt>
                    <dd className="text-muted-foreground">{how}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
    </CardContent>
  </Card>
);

export const HelpQuickLinks: React.FC = () => {
  return (
    <Card className="mt-8">
      <CardHeader>
        <CardTitle className="text-lg">Quick Navigation</CardTitle>
      </CardHeader>
      <CardContent>
        {/* Two in a row on a phone, and one when large text needs the width. */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] sm:grid-cols-3 gap-3">
          <QuickLink to="/teams" icon={Users} label="Teams" />
          <QuickLink to="/schedule" icon={Calendar} label="Schedule" />
          <QuickLink to="/stats" icon={BarChart3} label="Standings" />
          <QuickLink to="/playoffs" icon={Trophy} label="Playoffs" />
          {/* X-02: both pages were missing from every menu in the app. The
              label is "Compare", not "Compare Teams", so it stays distinct
              from the Teams link beside it. */}
          <QuickLink to="/compare" icon={GitCompareArrows} label="Compare" />
          <QuickLink to="/insights" icon={Lightbulb} label="Insights" />
        </div>
      </CardContent>
    </Card>
  );
};
