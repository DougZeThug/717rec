import React from 'react';

import LoginRequired from '@/components/auth/LoginRequired';
import PageHeader from '@/components/layout/PageHeader';
import PageLayout from '@/components/layout/PageLayout';

import TeamEditSection from './TeamEditSection';
import TeamMembershipSection from './TeamMembershipSection';

const TeamMembershipPage: React.FC = () => {
  return (
    <PageLayout paper className="paper-plain">
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        <div className="space-y-8">
          <PageHeader
            title="My Team"
            description="Manage your team membership and edit team details"
            className="mb-0"
          />

          {/* Joining a team needs an account. Signed out, the join form could
              only fail, so ask the visitor to sign in instead. */}
          <LoginRequired message="Sign in to join your team">
            <TeamMembershipSection />
          </LoginRequired>
          <TeamEditSection />
        </div>
      </div>
    </PageLayout>
  );
};

export default TeamMembershipPage;
