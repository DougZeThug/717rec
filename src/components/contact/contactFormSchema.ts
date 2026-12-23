import { z } from 'zod';

import {
  CONTACT_TOPICS,
  findContactTopic,
  messageLimitFor,
  nameLimitFor,
  topicNeedsEmail,
} from '@/services/contact/contactTopics';

const NO_CONTACT = 'Please give an email address or a phone number';

/**
 * The one message form's rules (UX audit H-02).
 *
 * Four of them depend on the topic, which is why they are refinements rather
 * than field rules: a team name is only required for joining the league, the
 * support inbox emails back so it needs a real address where the league inbox
 * takes a phone number, and the two inboxes accept different name and message
 * lengths.
 */
export const contactFormSchema = z
  .object({
    topic: z.enum(CONTACT_TOPICS),
    name: z.string().trim().min(2, 'Please give a name of at least 2 characters'),
    contact: z.string().trim().min(1, NO_CONTACT),
    team: z.string().trim().max(120).optional(),
    players: z.string().trim().max(1000).optional(),
    message: z.string().trim().min(10, 'Please write at least 10 characters'),
    // Honeypot: hidden from real users, filled in by bots.
    website: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    const topic = findContactTopic(values.topic);
    if (!topic) return;

    if (topic.needsTeam && !values.team) {
      ctx.addIssue({
        code: 'custom',
        path: ['team'],
        message: 'Please give the team name you want to register',
      });
    }

    // Without a way to reply, the league can never answer. For league business an
    // address or a number with 7 digits or more will do.
    const canReply = topicNeedsEmail(topic)
      ? z.email().safeParse(values.contact).success
      : /\S@\S+\.\S|(\d\D*){7}/.test(values.contact);
    if (!canReply) {
      ctx.addIssue({
        code: 'custom',
        path: ['contact'],
        message: topicNeedsEmail(topic)
          ? 'Please give an email address — this one is answered by email'
          : NO_CONTACT,
      });
    }

    const limit = messageLimitFor(topic);
    if (values.message.length > limit) {
      ctx.addIssue({
        code: 'custom',
        path: ['message'],
        message: `Please keep the message under ${limit} characters`,
      });
    }

    // The support inbox stops at 100 where the league inbox takes 120. Without
    // this the form let a name through that its own inbox then refused, and the
    // refusal came back as a bare "Invalid request" with no field named — a
    // dead end the user could not act on.
    const nameLimit = nameLimitFor(topic);
    if (values.name.length > nameLimit) {
      ctx.addIssue({
        code: 'custom',
        path: ['name'],
        message: `Please keep the name under ${nameLimit} characters`,
      });
    }
  });

/** The fields that can carry a message under them. */
export type ContactFieldErrors = Partial<Record<'name' | 'contact' | 'team' | 'message', string>>;

const REPORTABLE_FIELDS = new Set(['name', 'contact', 'team', 'message']);

/**
 * The first complaint about each field, keyed by field.
 *
 * Only the first: two rules can object to the same value, and stacking both
 * under one input says less than either alone.
 */
export const toFieldErrors = (error: z.ZodError): ContactFieldErrors => {
  const errors: ContactFieldErrors = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0]);
    if (REPORTABLE_FIELDS.has(field)) {
      errors[field as keyof ContactFieldErrors] ??= issue.message;
    }
  }
  return errors;
};
