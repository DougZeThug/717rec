import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DeferredForm } from '../DeferredForm';
import { createFormLoader, type FormLoader } from '../formLoader';

const { captureError } = vi.hoisted(() => ({ captureError: vi.fn() }));
vi.mock('@/utils/sentry', () => ({ captureError }));

type FormProps = { label: string };
type FormComponent = ComponentType<FormProps>;

const ScoreForm: FormComponent = ({ label }) => <div role="dialog">{label}</div>;

// The wording Chrome uses when a page's code cannot be downloaded.
const chunkError = () =>
  new TypeError('Failed to fetch dynamically imported module: /assets/ScoreForm.js');

const deferred = () => {
  let resolve: (form: FormComponent) => void = () => undefined;
  const promise = new Promise<FormComponent>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const Page = ({
  loader,
  open = true,
  onDismiss = vi.fn(),
}: {
  loader: FormLoader<FormProps>;
  open?: boolean;
  onDismiss?: () => void;
}) => (
  <>
    <p>Rest of the page</p>
    <DeferredForm loader={loader} name="score form" open={open} onDismiss={onDismiss}>
      {(Form) => <Form label="Report a score" />}
    </DeferredForm>
  </>
);

describe('DeferredForm', () => {
  beforeEach(() => {
    // React logs every error a boundary catches. The failures here are the point.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('says the form is opening while its code downloads, then shows it', async () => {
    const download = deferred();
    render(<Page loader={createFormLoader(() => download.promise)} />);

    expect(screen.getByRole('status')).toHaveTextContent('Opening the score form…');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await act(() => {
      download.resolve(ScoreForm);
      return Promise.resolve();
    });

    expect(await screen.findByRole('dialog')).toHaveTextContent('Report a score');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('opens at once, with no notice, when the code is already here', async () => {
    const loader = createFormLoader(() => Promise.resolve(ScoreForm));
    loader.preload();
    await vi.waitFor(() => expect(loader.isLoaded()).toBe(true));

    render(<Page loader={loader} />);

    expect(screen.getByRole('dialog')).toHaveTextContent('Report a score');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  // A failed download used to reach the page-wide boundary and replace all of Home.
  it('keeps a failed download to a small card, and Try again downloads again', async () => {
    const user = userEvent.setup();
    const importForm = vi
      .fn<() => Promise<FormComponent>>()
      .mockRejectedValueOnce(chunkError())
      .mockResolvedValueOnce(ScoreForm);
    render(<Page loader={createFormLoader(importForm)} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The score form didn’t load.Check your connection and try again.'
    );
    expect(screen.getByText('Rest of the page')).toBeInTheDocument();
    expect(screen.queryByText('This page did not download')).not.toBeInTheDocument();
    // A lost connection is not a defect, so it is not reported.
    expect(captureError).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /try again/i }));

    expect(await screen.findByRole('dialog')).toHaveTextContent('Report a score');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(importForm).toHaveBeenCalledTimes(2);
  });

  it('closes the form from the error card', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(
      <Page loader={createFormLoader(() => Promise.reject(chunkError()))} onDismiss={onDismiss} />
    );

    await user.click(await screen.findByRole('button', { name: 'Close' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  // The schedule keeps its match form mounted after it closes, so it can animate shut.
  it('hides the error while closed and tries again when opened again', async () => {
    const importForm = vi
      .fn<() => Promise<FormComponent>>()
      .mockRejectedValueOnce(chunkError())
      .mockResolvedValueOnce(ScoreForm);
    const loader = createFormLoader(importForm);
    const { rerender } = render(<Page loader={loader} />);
    await screen.findByRole('alert');

    rerender(<Page loader={loader} open={false} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    rerender(<Page loader={loader} open />);

    expect(await screen.findByRole('dialog')).toHaveTextContent('Report a score');
    expect(importForm).toHaveBeenCalledTimes(2);
  });

  it('keeps a crash inside the form to the card too, and reports it', async () => {
    const Broken: FormComponent = () => {
      throw new Error('form bug');
    };
    render(<Page loader={createFormLoader(() => Promise.resolve(Broken))} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The score form didn’t load.Check your connection and try again.'
    );
    expect(screen.getByText('Rest of the page')).toBeInTheDocument();
    expect(captureError).toHaveBeenCalledTimes(1);
  });
});
