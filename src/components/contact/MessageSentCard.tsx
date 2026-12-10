import { CheckCircle } from 'lucide-react';
import React from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

interface MessageSentCardProps {
  onSendAnother: () => void;
}

const SentIcon: React.FC = () => (
  <div className="paper-hide flex justify-center mb-6">
    <div className="p-4 bg-primary/10 rounded-full">
      <CheckCircle className="size-12 text-primary" />
    </div>
  </div>
);

/** Replaces the form once a message is on its way. */
export const MessageSentCard: React.FC<MessageSentCardProps> = ({ onSendAnother }) => (
  <Card className="paper-sheet">
    <CardContent className="pt-12 pb-8 text-center">
      <SentIcon />
      <h1 className="paper-title text-2xl font-bold mb-2">Message Sent!</h1>
      <p className="text-muted-foreground mb-6">
        Thank you for contacting us. We&apos;ll get back to you within 24-48 hours.
      </p>
      <Button onClick={onSendAnother}>Send Another Message</Button>
    </CardContent>
  </Card>
);
