import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => invokeMock(...args) },
  },
}));

import { DatabaseError } from '@/types/errors';

import { submitContactRequest } from '../ContactService';

describe('ContactService honeypot', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue({ error: null });
  });

  it('forwards website honeypot value to the edge function', async () => {
    await submitContactRequest({
      name: 'Bot',
      email: 'bot@example.com',
      subject: 'other',
      message: 'spam spam spam spam',
      website: 'http://spam.example',
    });

    expect(invokeMock).toHaveBeenCalledWith('send-support-email', {
      body: {
        name: 'Bot',
        email: 'bot@example.com',
        subject: 'other',
        message: 'spam spam spam spam',
        website: 'http://spam.example',
      },
    });
  });

  it('sends empty website when omitted', async () => {
    await submitContactRequest({
      name: 'Alice',
      email: 'alice@example.com',
      subject: 'other',
      message: 'a real message here',
    });

    expect(invokeMock).toHaveBeenCalledWith('send-support-email', {
      body: expect.objectContaining({ website: '' }),
    });
  });

  it('throws DatabaseError when the edge function returns rate-limit (429)', async () => {
    invokeMock.mockResolvedValueOnce({
      data: null,
      error: new Error('Too many requests. Please try again later.'),
    });

    await expect(
      submitContactRequest({
        name: 'Alice',
        email: 'alice@example.com',
        subject: 'other',
        message: 'a real message here',
      })
    ).rejects.toMatchObject({
      message: expect.stringContaining('Too many requests'),
    });
  });

  it('throws DatabaseError when the edge function rejects an invalid email', async () => {
    invokeMock.mockResolvedValueOnce({
      data: null,
      error: new Error('Invalid email'),
    });

    await expect(
      submitContactRequest({
        name: 'Alice',
        email: 'alice@example.com',
        subject: 'other',
        message: 'a real message here',
      })
    ).rejects.toBeInstanceOf(DatabaseError);
  });

  it('throws DatabaseError when the edge function returns a generic 400', async () => {
    invokeMock.mockResolvedValueOnce({
      data: null,
      error: new Error('All fields are required'),
    });

    await expect(
      submitContactRequest({
        name: 'Alice',
        email: 'alice@example.com',
        subject: 'other',
        message: 'a real message here',
      })
    ).rejects.toMatchObject({
      message: expect.stringContaining('All fields are required'),
    });
  });
});
