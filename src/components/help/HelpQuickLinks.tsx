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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface QuickLinkProps {
  to: string;
  icon: LucideIcon;
  label: string;
}

const QuickLink: React.FC<QuickLinkProps> = ({ to, icon: Icon, label }) => (
  <Button asChild variant="outline" className="w-full justify-start">
    <Link to={to}>
      <Icon className="size-4 mr-2" aria-hidden="true" />
      {label}
    </Link>
  </Button>
);

const FIRST_JOBS = [
  { to: '/join', label: 'Join the league', text: 'Sign up with a partner or on your own.' },
  {
    to: '/schedule',
    label: 'Find your match',
    text: 'See the night, the time and your opponent.',
  },
  {
    to: '/',
    label: 'Report a score',
    text: 'Approved on your team? In Your matches on Home, tap Score on match night, or Report final once the match says Score owed. Everyone else: a match with no score shows on Home under Pending Scores by the next afternoon. No list there means nothing is ready to report yet.',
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
            <p className="pb-2 text-sm text-muted-foreground">{text}</p>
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
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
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
