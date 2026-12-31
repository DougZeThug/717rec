import React from 'react';

import { Card, CardContent } from '@/components/ui/card';

import { ContactForm } from './ContactForm';

interface ContactFormCardProps {
  onSent: () => void;
}

/** The form, and the line saying where what you write ends up. */
export const ContactFormCard: React.FC<ContactFormCardProps> = ({ onSent }) => (
  <Card className="paper-sheet">
    <CardContent className="space-y-4 pt-6">
      <ContactForm onSent={onSent} />
      <p className="text-sm text-muted-foreground">
        Your message goes to the admins, and they get an email about it.
      </p>
    </CardContent>
  </Card>
);
