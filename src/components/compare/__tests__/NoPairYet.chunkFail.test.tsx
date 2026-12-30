import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { expect, it, vi } from 'vitest';

import { NoPairYet } from '../NoPairYet';

vi.mock('@/components/insights/offseason/OffseasonEdition', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

it('says its one line when the code of the ticket does not download', async () => {
  const client = new QueryClient();
  client.setQueryData(['record-book'], {});
  render(
    <QueryClientProvider client={client}>
      <NoPairYet teams={[]} />
    </QueryClientProvider>
  );

  expect(await screen.findByText('Pick two teams to see how they match up.')).toBeInTheDocument();
});
