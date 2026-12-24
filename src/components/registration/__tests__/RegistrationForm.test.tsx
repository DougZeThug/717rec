import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  submit: vi.fn(),
  signup: vi.fn(),
  contact: vi.fn(),
  toast: vi.fn(),
  start: '2027-01-07' as string | null,
  user: null as { email?: string } | null,
  profile: null as { full_name?: string; username?: string } | null,
  membership: null as { team: { name: string } } | null,
}));

vi.mock('@/services/contact/ContactSubmissionService', () => ({
  submitContactMessage: mocks.submit,
}));
vi.mock('@/utils/analytics', () => ({
  trackLeagueSignup: mocks.signup,
  trackContactForm: mocks.contact,
}));
vi.mock('@/hooks/useToast', () => ({ toast: mocks.toast }));
vi.mock('@/utils/nextSeason', () => ({ upcomingSeasonStart: () => mocks.start }));
vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: mocks.user, profile: mocks.profile }),
}));
vi.mock('@/hooks/useTeamMembership', () => ({
  useTeamMembership: () => ({ activeMembership: mocks.membership }),
}));

import { BusinessLogicError } from '@/types/errors';

import RegistrationForm from '../RegistrationForm';
import { NOTE_LIMIT } from '../useRegistration';

const onSent = vi.fn();

const renderForm = (path = '/join') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <RegistrationForm onSent={onSent} />
    </MemoryRouter>
  );

const type = (label: string | RegExp, text: string) =>
  userEvent.type(screen.getByLabelText(label), text);
const send = () =>
  userEvent.click(screen.getByRole('button', { name: 'Send registration request' }));
const team = () => screen.getByRole('radio', { name: /i have a partner/i });
const solo = () => screen.getByRole('radio', { name: /i need a partner/i });

const fillTeam = async () => {
  await type('Team name', 'Bag Boys');
  await type('Your name', 'Casey Captain');
  await type('Email or phone', '717-555-1234');
};

beforeEach(() => {
  mocks.start = '2027-01-07';
  mocks.user = null;
  mocks.profile = null;
  mocks.membership = null;
  mocks.submit.mockReset();
  mocks.submit.mockResolvedValue(undefined); // skipcq: JS-W1042
  onSent.mockReset();
});

describe('RegistrationForm', () => {
  it('starts as a team, and asks a solo player for less', async () => {
    renderForm();
    expect(team()).toBeChecked();
    expect(screen.getByLabelText('Team name')).toBeInTheDocument();
    expect(screen.getByLabelText('Partner’s name (optional)')).toBeInTheDocument();

    await userEvent.click(solo());

    expect(solo()).toBeChecked();
    expect(solo()).toHaveAccessibleName(
      expect.stringContaining(
        'The league looks for a partner for you. You can play solo until then.'
      )
    );
    expect(screen.queryByLabelText('Team name')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Partner’s name (optional)')).not.toBeInTheDocument();
  });

  it('starts solo when the address says so', () => {
    renderForm('/join?solo=true');
    expect(solo()).toBeChecked();
  });

  it('keeps the team name when the player changes their mind and back', async () => {
    renderForm();
    await type('Team name', 'Bag Boys');
    await userEvent.click(solo());
    await userEvent.click(team());
    expect(screen.getByLabelText('Team name')).toHaveValue('Bag Boys');
  });

  it('sends a team with both players, and no note needed', async () => {
    renderForm();
    await fillTeam();
    await type('Partner’s name (optional)', 'Sam Smith');
    await send();

    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(mocks.submit).toHaveBeenCalledWith({
      topic: expect.objectContaining({ value: 'join_league', requestType: 'join_league' }),
      name: 'Casey Captain',
      contact: '717-555-1234',
      team: 'Bag Boys',
      players: 'Casey Captain and Sam Smith',
      message: 'Registration request: team of two. For the season that starts Jan 7, 2027.',
      website: '',
    });
    expect(onSent).toHaveBeenCalledWith({
      team: 'Bag Boys',
      players: 'Casey Captain and Sam Smith',
      contact: '717-555-1234',
    });
  });

  it('tells the league when the partner is not named', async () => {
    renderForm();
    await fillTeam();
    await send();

    await waitFor(() => expect(mocks.submit).toHaveBeenCalled());
    expect(mocks.submit.mock.calls[0][0]).toMatchObject({
      players: 'Casey Captain',
      message: expect.stringContaining('Partner not named yet.'),
    });
  });

  it('sends a solo player, who needs a partner, with the note after the app’s own line', async () => {
    renderForm('/join?solo=true');
    await type('Your name', 'Sam Solo');
    await type('Email or phone', 'sam@example.com');
    await type('Note (optional)', 'New here');
    await send();

    await waitFor(() => expect(mocks.submit).toHaveBeenCalled());
    expect(mocks.submit.mock.calls[0][0]).toMatchObject({
      team: 'Solo player',
      players: 'Sam Solo',
      message:
        'Registration request: solo player, needs a partner. For the season that starts Jan 7, 2027.\n\nNote: New here',
    });
  });

  it('names no season once the posted start date has passed', async () => {
    mocks.start = null;
    renderForm('/join?solo=true');
    await type('Your name', 'Sam Solo');
    await type('Email or phone', 'sam@example.com');
    await send();

    await waitFor(() => expect(mocks.submit).toHaveBeenCalled());
    expect(mocks.submit.mock.calls[0][0].message).toBe(
      'Registration request: solo player, needs a partner.'
    );
  });

  it('takes the longest note it allows', async () => {
    renderForm();
    await fillTeam();
    await userEvent.click(screen.getByLabelText('Note (optional)'));
    await userEvent.paste('n'.repeat(NOTE_LIMIT + 50));
    await send();

    await waitFor(() => expect(mocks.submit).toHaveBeenCalled());
    const { message } = mocks.submit.mock.calls[0][0];
    expect(message.length).toBeGreaterThan(NOTE_LIMIT);
    expect(message.length).toBeLessThanOrEqual(2000);
  });

  it('shows what is missing and moves to the first field to fix', async () => {
    renderForm();
    await send();

    expect(await screen.findByText(/give the team name/i)).toBeInTheDocument();
    expect(screen.getByText(/name of at least 2 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/email address or a phone number/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Team name')).toHaveFocus();
    expect(mocks.submit).not.toHaveBeenCalled();
  });

  it.each(['jane@gmail', '717-555', 'none'])('refuses %s: nobody could reply', async (contact) => {
    renderForm('/join?solo=true');
    await type('Your name', 'Sam Solo');
    await type('Email or phone', contact);
    await send();

    expect(await screen.findByText(/email address or a phone number/i)).toBeInTheDocument();
    expect(mocks.submit).not.toHaveBeenCalled();
  });

  it('keeps the fields and says so when the send fails', async () => {
    mocks.submit.mockRejectedValue(
      new BusinessLogicError('Too many requests. Please try again later.')
    );
    renderForm();
    await fillTeam();
    await send();

    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith({
        title: 'Could not send',
        description: 'Not sent: Too many requests. Please try again later.',
        variant: 'destructive',
      })
    );
    expect(onSent).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Team name')).toHaveValue('Bag Boys');
  });

  it('keeps the bot trap out of sight, passes it on and does not count the bot', async () => {
    const { container } = renderForm();
    const trap = container.querySelector<HTMLInputElement>('input[name="website"]');
    if (!trap) throw new Error('The bot trap is missing');
    expect(trap).toHaveAttribute('aria-hidden', 'true');
    expect(trap).toHaveAttribute('tabindex', '-1');

    await fillTeam();
    fireEvent.change(trap, { target: { value: 'https://spam.example' } });
    await send();

    await waitFor(() => expect(mocks.submit).toHaveBeenCalled());
    expect(mocks.submit.mock.calls[0][0]).toMatchObject({ website: 'https://spam.example' });
    expect(mocks.signup).not.toHaveBeenCalled();
  });

  it('fills in a member’s details and leaves them open to change', async () => {
    mocks.user = { email: 'captain@example.com' };
    mocks.profile = { username: 'cap717' };
    mocks.membership = { team: { name: 'Rail Riders' } };
    renderForm();

    expect(screen.getByLabelText('Team name')).toHaveValue('Rail Riders');
    expect(screen.getByLabelText('Email or phone')).toHaveValue('captain@example.com');
    expect(screen.getByText(/marked verified/i)).toBeInTheDocument();

    const name = screen.getByLabelText('Your name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Casey Captain');
    expect(name).toHaveValue('Casey Captain');
  });
});

describe('sign-up attribution', () => {
  it.each([
    ['/join?solo=true', 'join_page', 'solo'],
    ['/join?source=contact_page', 'contact_page', 'team'],
    ['/join?source=untrusted-value', 'join_page', 'team'],
    // The address an old link from the Join page is sent on to.
    ['/join?type=join_league&source=join_page&source=contact_page', 'join_page', 'team'],
  ])('counts %s as %s', async (path, source, kind) => {
    renderForm(path);
    if (kind === 'team') await type('Team name', 'Bag Boys');
    await type('Your name', 'Test Player');
    await type('Email or phone', 'test@example.com');
    await send();

    await waitFor(() =>
      expect(mocks.signup).toHaveBeenCalledExactlyOnceWith({ source, signup_kind: kind })
    );
    expect(mocks.contact).toHaveBeenCalledExactlyOnceWith('join_league');
  });
});
