import { supabase } from '@/integrations/supabase/client';
import { throwEdgeFunctionError } from '@/utils/edgeFunctionError';

/** One support message. The form checks it first (contactFormSchema.ts). */
interface SupportMessage {
  name: string;
  email: string;
  subject: string;
  message: string;
  /** Honeypot: hidden from people, filled in by bots. */
  website?: string;
}

export const submitContactRequest = async (data: SupportMessage): Promise<void> => {
  const { error } = await supabase.functions.invoke('send-support-email', {
    body: {
      name: data.name,
      email: data.email,
      subject: data.subject,
      message: data.message,
      website: data.website ?? '',
    },
  });

  if (error) {
    await throwEdgeFunctionError(error, 'Failed to send message');
  }
};
