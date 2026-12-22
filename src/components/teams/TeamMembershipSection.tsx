import { CheckCircle, Clock, Edit, Loader2, LogOut, Users, XCircle } from 'lucide-react';
import React, { useState } from 'react';

import { TeamLogo } from '@/components/shared/TeamLogo';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionError } from '@/components/ui/SectionError';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTeamMembership } from '@/hooks/useTeamMembership';
import { formatDatelineDate } from '@/utils/dateline';

type Membership = NonNullable<ReturnType<typeof useTeamMembership>['membership']>;

// Team logo, name, approval badge and status text for the member's own team
const MembershipIdentity: React.FC<{ membership: Membership }> = ({ membership }) => (
  <div className="flex min-w-0 flex-1 items-center gap-3">
    <TeamLogo
      imageUrl={membership.team?.imageUrl || membership.team?.logoUrl}
      teamName={membership.team?.name || 'Team'}
      size="md"
      className="shrink-0"
    />
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <p className="truncate font-medium">{membership.team?.name}</p>
        {/* -700 fills with white text set here, 4.7:1 or better in every theme. White on
            green-600 was 3.1:1. The variants' own text colours change with the theme:
            "secondary" was white on yellow-600 in dark (2.8:1). */}
        {membership.is_approved ? (
          <Badge variant="default" tone="keep" className="bg-green-700 text-white">
            <CheckCircle className="size-3 mr-1" />
            Approved
          </Badge>
        ) : (
          <Badge variant="secondary" tone="keep" className="bg-yellow-700 text-white">
            <Clock className="size-3 mr-1" />
            Pending Approval
          </Badge>
        )}
      </div>
      <p className="text-xs text-muted-foreground" suppressHydrationWarning>
        {membership.is_approved && membership.approved_at
          ? `Approved ${formatDatelineDate(membership.approved_at)}`
          : `Requested ${formatDatelineDate(membership.joined_at)}`}
      </p>
      {membership.is_approved && (
        <p className="text-xs text-green-700 dark:text-green-400 mt-1">
          <Edit className="size-3 inline mr-1" />
          You can edit team details
        </p>
      )}
    </div>
  </div>
);

interface LeaveTeamDialogProps {
  teamName: string | undefined;
  onLeave: () => void;
}

const LeaveTeamDialog: React.FC<LeaveTeamDialogProps> = ({ teamName, onLeave }) => (
  <AlertDialog>
    <AlertDialogTrigger asChild>
      <Button
        variant="outline"
        size="sm"
        className="shrink-0 self-start text-destructive-text sm:self-auto"
      >
        <LogOut className="size-4 mr-2" />
        Leave Team
      </Button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Leave team?</AlertDialogTitle>
        <AlertDialogDescription>
          Are you sure you want to leave {teamName}? You will lose your association with this team
          and any editing privileges.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={onLeave} variant="danger">
          Leave Team
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

const DeclinedHeading: React.FC<{ teamName: string | undefined }> = ({ teamName }) => (
  <div className="flex items-center gap-2">
    <Badge variant="secondary" className="bg-red-600">
      <XCircle className="size-3 mr-1" />
      Request declined
    </Badge>
    <p className="font-medium">{teamName}</p>
  </div>
);

// Red card that says a join request was declined, with the date when we have it.
const DeclinedRequestCard: React.FC<{ membership: Membership | null | undefined }> = ({
  membership,
}) => (
  <Card className="mb-4 bg-red-50 dark:bg-red-950/20">
    <CardContent className="pt-6">
      <DeclinedHeading teamName={membership?.team?.name} />
      <p className="text-xs text-muted-foreground mt-2" suppressHydrationWarning>
        {membership?.rejected_at
          ? `An admin declined this request on ${formatDatelineDate(membership.rejected_at)}.`
          : 'An admin declined this request.'}{' '}
        You can ask to join a team again below.
      </p>
    </CardContent>
  </Card>
);

// The team picker on the join form.
const JoinTeamSelect: React.FC<{
  teams: ReturnType<typeof useTeamMembership>['availableTeams'];
  value: string;
  onValueChange: (teamId: string) => void;
}> = ({ teams, value, onValueChange }) => (
  <Select value={value} onValueChange={onValueChange}>
    <SelectTrigger aria-label="Team to join">
      <SelectValue placeholder="Select a team to join" />
    </SelectTrigger>
    <SelectContent>
      {teams.map((team) => (
        <SelectItem key={team.id} value={team.id}>
          <div className="flex items-center gap-2">
            <TeamLogo
              imageUrl={team.logoUrl || team.imageUrl}
              teamName={team.name}
              size="sm"
              decorative
            />
            <span>{team.name}</span>
          </div>
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

const SectionSpinner: React.FC = () => (
  <div className="flex justify-center py-4">
    <Loader2 className="size-6 animate-spin text-muted-foreground" />
  </div>
);

const TeamMembershipSection: React.FC = () => {
  const {
    membership,
    availableTeams,
    availableTeamsError,
    availableTeamsPending,
    refetchAvailableTeams,
    isLoading,
    isFetching,
    error,
    joinTeam,
    leaveTeam,
    refreshMembership,
  } = useTeamMembership({ withAvailableTeams: true });
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');

  // A refused request is a row like any other: is_approved false, rejected_at
  // set. Only rejected_at tells it apart from one still waiting.
  const isRefused = Boolean(membership?.rejected_at);

  // A failed load is not "no team" or "no teams": say it did not load. A row
  // held from an earlier load still shows, so a failed refresh changes nothing.
  // A team list not read yet (first load, or Try again, which clears the error
  // first and waits while offline) shows the spinner, not "No teams available".
  let notReady: React.ReactNode = null;
  if (error && !membership) {
    notReady = <SectionError title="Your team membership" onRetry={refreshMembership} />;
  } else if (availableTeamsError && availableTeams.length === 0) {
    notReady = (
      <SectionError
        title="The team list"
        error={availableTeamsError}
        onRetry={() => refetchAvailableTeams()}
      />
    );
  } else if (availableTeamsPending) {
    notReady = <SectionSpinner />;
  }

  const handleJoinTeam = async () => {
    if (!selectedTeamId) return;
    // Keep the pick after a failure so they can try again.
    const sent = await joinTeam(selectedTeamId);
    if (sent) setSelectedTeamId('');
  };

  if (isFetching) {
    return <SectionSpinner />;
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        {/* paper-title: Archivo poster type on paper, like the other card titles. */}
        <h3 className="paper-title text-lg font-medium">Team Membership</h3>
        <p className="text-sm text-muted-foreground">
          Join a team to participate in matches and track your stats. Admin approval is required.
        </p>
      </div>

      {/*
        A refused request keeps its row, so `membership` is truthy after a
        rejection. It must not be drawn as a membership: say it was declined,
        and put the join form back underneath so they can ask again. Asking
        again reuses this same row — one membership row per user is a database
        rule — and clears the refusal.
      */}
      {isRefused && <DeclinedRequestCard membership={membership} />}

      {membership && !isRefused ? (
        <Card
          className={
            membership.is_approved
              ? 'bg-green-50 dark:bg-green-950/20'
              : 'bg-yellow-50 dark:bg-yellow-950/20'
          }
        >
          <CardContent className="pt-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <MembershipIdentity membership={membership} />

              <LeaveTeamDialog teamName={membership.team?.name} onLeave={leaveTeam} />
            </div>
          </CardContent>
        </Card>
      ) : (
        (notReady ??
        (availableTeams.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No teams available"
            description="There are no teams to join at the moment. Check back later or contact an admin."
            className="py-8"
          />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-2">
              <JoinTeamSelect
                teams={availableTeams}
                value={selectedTeamId}
                onValueChange={setSelectedTeamId}
              />
            </div>

            <Button
              onClick={handleJoinTeam}
              disabled={!selectedTeamId || isLoading}
              className="w-full"
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" /> Submitting Request...
                </>
              ) : (
                'Request to Join Team'
              )}
            </Button>

            <p className="text-xs text-muted-foreground text-center">
              Your request will be reviewed by an admin before approval
            </p>
          </div>
        )))
      )}
    </div>
  );
};

export default TeamMembershipSection;
