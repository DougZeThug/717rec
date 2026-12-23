/**
 * The league's one message form.
 *
 * There used to be two: this page for support, and a second form at the bottom
 * of the home page for league business — different fields, and each telling the
 * reader to use the other one (UX audit H-02). The home page carries a card
 * pointing here now, and this page asks "What is this about?" first.
 */
import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';

import { ContactFormCard } from '@/components/contact/ContactFormCard';
import { MessageSentCard } from '@/components/contact/MessageSentCard';
import PageHeader from '@/components/layout/PageHeader';
import PageLayout from '@/components/layout/PageLayout';
import SeoHead from '@/components/seo/SeoHead';
import { useToast } from '@/hooks/useToast';

/** Constant, so it is built once rather than on every render. */
const SEO = (
  <SeoHead
    title="Contact | 717REC Cornhole League"
    description="Message the 717REC admins about a timeslot, a score, joining the league, your account, or anything else."
    path="/contact"
  />
);

const PageHeading = (
  <div className="mb-8">
    <PageHeader
      title="Contact the league"
      description="A timeslot, a score, joining the league, or anything else — it all starts here."
      className="mb-0"
    />
  </div>
);

function ContactPage() {
  const [isSuccess, setIsSuccess] = useState(false);
  const { toast } = useToast();

  const handleSent = () => {
    setIsSuccess(true);
    toast({ title: 'Message sent', description: 'The admins will get back to you.' });
  };

  return (
    <PageLayout className="paper-plain">
      {SEO}
      {/* 20px from a phone's edge like the other pages (container gave 36px); sm:px-8 keeps
          the desktop card 608px wide. */}
      <div className="container max-w-2xl py-12 px-4 sm:px-8">
        {isSuccess ? (
          <MessageSentCard onSendAnother={() => setIsSuccess(false)} />
        ) : (
          <>
            {PageHeading}
            <ContactFormCard onSent={handleSent} />
          </>
        )}
      </div>
    </PageLayout>
  );
}

export default function Contact() {
  const [searchParams] = useSearchParams();
  // Sign-up moved to the Join page, and old sign-up links still work. A link that
  // names its own source keeps it: the page reads the first one. `replace`, so
  // Back does not land here and get sent on again.
  if (searchParams.get('type') === 'join_league') {
    return <Navigate to={`/join?${searchParams}&source=contact_page`} replace />;
  }
  return <ContactPage />;
}
