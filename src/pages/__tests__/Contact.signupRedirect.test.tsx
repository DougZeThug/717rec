import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/contact/ContactFormCard', () => ({
  ContactFormCard: () => <p>contact form</p>,
}));
vi.mock('@/components/seo/SeoHead', () => ({ default: () => null }));

import Contact from '../Contact';

const Landed = () => {
  const params = new URLSearchParams(useLocation().search);
  return (
    <p>
      join solo={params.get('solo') ?? 'no'} source={params.get('source')}
    </p>
  );
};

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/contact" element={<Contact />} />
        <Route path="/join" element={<Landed />} />
      </Routes>
    </MemoryRouter>
  );

describe('old sign-up links to the contact page', () => {
  it.each([
    ['/contact?type=join_league', 'join solo=no source=contact_page'],
    ['/contact?type=join_league&source=join_page', 'join solo=no source=join_page'],
    ['/contact?type=join_league&solo=true', 'join solo=true source=contact_page'],
  ])('sends %s on to the Join page', (path, landed) => {
    open(path);
    expect(screen.getByText(landed)).toBeInTheDocument();
  });

  it('leaves every other topic where it was', () => {
    open('/contact?type=score');
    expect(screen.getByText('contact form')).toBeInTheDocument();
  });
});
