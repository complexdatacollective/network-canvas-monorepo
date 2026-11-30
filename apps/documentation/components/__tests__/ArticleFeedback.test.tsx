import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/en.json';
import ArticleFeedback from '../ArticleFeedback';

const { capture, sendArticleFeedback, route } = vi.hoisted(() => ({
  capture: vi.fn(),
  sendArticleFeedback:
    vi.fn<(properties: Record<string, unknown>) => Promise<void>>(),
  route: { pathname: '/get-started/glossary', section: 'get-started' },
}));

vi.mock('posthog-js', () => {
  const posthog = { capture, __loaded: true };
  return { default: posthog, posthog };
});

vi.mock('~/lib/analytics/sendArticleFeedback', () => ({
  sendArticleFeedback,
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ section: route.section }),
}));

vi.mock('~/navigation', () => ({ usePathname: () => route.pathname }));

const RATING = '$survey_response_c5b666c2-1e43-4ff8-b212-ea3b3bd327ae';
const COMMENT = '$survey_response_220d2d7a-3cb1-4061-9c03-dc02ff1b44e4';
const QUESTION = 'Did you get what you needed from this article?';
const COMMENT_LABEL = 'How could this article be improved?';

let observers: IntersectionObserverCallback[] = [];

function scrollPromptIntoView(isIntersecting = true) {
  act(() => {
    for (const notify of observers) {
      notify(
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only isIntersecting is read
        [{ isIntersecting } as IntersectionObserverEntry],
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the observer argument is unused
        {} as IntersectionObserver,
      );
    }
  });
}

const feedback = () => (
  <NextIntlClientProvider locale="en" messages={messages}>
    <ArticleFeedback />
  </NextIntlClientProvider>
);

const sent = (): Record<string, unknown>[] =>
  sendArticleFeedback.mock.calls.map(([properties]) => properties);

const SENT = 'Thanks, feedback sent.';
const FAILED =
  "Your feedback couldn't be sent. Check your connection and try again.";

describe('ArticleFeedback', () => {
  beforeEach(() => {
    capture.mockClear();
    sendArticleFeedback.mockReset();
    sendArticleFeedback.mockResolvedValue(undefined);
    route.pathname = '/get-started/glossary';
    route.section = 'get-started';
    observers = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        private readonly callback: IntersectionObserverCallback;
        constructor(callback: IntersectionObserverCallback) {
          this.callback = callback;
        }
        observe() {
          observers.push(this.callback);
        }
        disconnect() {
          observers = observers.filter((entry) => entry !== this.callback);
        }
      },
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('records a rating as a complete response as soon as it is pressed, without a comment', async () => {
    render(feedback());

    expect(screen.getByRole('group', { name: QUESTION })).toBeInTheDocument();
    const no = screen.getByRole('button', { name: 'No' });
    fireEvent.click(no);

    await waitFor(() => expect(no).toHaveAttribute('aria-pressed', 'true'));
    expect(sent()).toHaveLength(1);
    expect(capture).not.toHaveBeenCalledWith('survey sent', expect.anything());
    expect(sendArticleFeedback).toHaveBeenLastCalledWith({
      $survey_id: '01a1fa2f-5595-0000-a91f-b16efc12bc06',
      $survey_submission_id: expect.any(String),
      $survey_completed: true,
      [RATING]: 'No',
      doc_path: '/get-started/glossary',
      section: 'get-started',
      locale: 'en',
    });
    expect(screen.getByRole('status')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent(SENT);
  });

  it('keeps a rating when its button is pressed again, and changes it under the same submission', async () => {
    render(feedback());

    const yes = screen.getByRole('button', { name: 'Yes' });
    const no = screen.getByRole('button', { name: 'No' });
    fireEvent.click(yes);
    await waitFor(() => expect(yes).toHaveAttribute('aria-pressed', 'true'));
    fireEvent.click(yes);

    expect(sent()).toHaveLength(1);

    fireEvent.click(no);
    await waitFor(() => expect(no).toHaveAttribute('aria-pressed', 'true'));
    expect(yes).toHaveAttribute('aria-pressed', 'false');
    const [first, second] = sent();
    expect(second).toMatchObject({ [RATING]: 'No', $survey_completed: true });
    expect(second?.$survey_submission_id).toBe(first?.$survey_submission_id);
  });

  it('sends a comment under the same submission as the rating, then only thanks the reader', async () => {
    render(feedback());

    expect(
      screen.queryByRole('textbox', { name: COMMENT_LABEL }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    const box = await screen.findByRole('textbox', { name: COMMENT_LABEL });
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    fireEvent.change(box, { target: { value: 'Add an example' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Thanks for your feedback.')).toHaveFocus();
    const [first, second] = sent();
    expect(second).toMatchObject({
      [RATING]: 'Yes',
      [COMMENT]: 'Add an example',
    });
    expect(second?.$survey_submission_id).toBe(first?.$survey_submission_id);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText(QUESTION)).not.toBeInTheDocument();
  });

  it('replaces the announcement for every rating, even though the message repeats', async () => {
    render(feedback());

    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(SENT),
    );
    const first = screen.getByRole('status').firstElementChild;
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    await waitFor(() =>
      expect(screen.getByRole('status').firstElementChild).not.toBe(first),
    );

    expect(screen.getByRole('status')).toHaveTextContent(SENT);
  });

  it('works where crypto.randomUUID is unavailable, as on an insecure origin or an older browser', async () => {
    const { getRandomValues } = globalThis.crypto;
    vi.stubGlobal('crypto', {
      getRandomValues: getRandomValues.bind(globalThis.crypto),
    });

    render(feedback());
    const yes = screen.getByRole('button', { name: 'Yes' });
    fireEvent.click(yes);

    await waitFor(() => expect(yes).toHaveAttribute('aria-pressed', 'true'));
    expect(sent()[0]?.$survey_submission_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('marks the buttons unavailable while a send is in flight, and ignores them until it ends', async () => {
    let finish: () => void = () => {};
    sendArticleFeedback.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    render(feedback());

    const yes = screen.getByRole('button', { name: 'Yes' });
    const no = screen.getByRole('button', { name: 'No' });
    fireEvent.click(yes);

    expect(yes).toHaveAttribute('aria-disabled', 'true');
    expect(no).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(no);
    expect(sent()).toHaveLength(1);

    await act(async () => finish());

    expect(yes).toHaveAttribute('aria-pressed', 'true');
    expect(no).not.toHaveAttribute('aria-disabled');
    fireEvent.click(no);
    await waitFor(() => expect(no).toHaveAttribute('aria-pressed', 'true'));
    expect(sent()).toHaveLength(2);
  });

  it('keeps the comment from being edited while it is being sent', async () => {
    render(feedback());

    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    const box = await screen.findByRole('textbox', { name: COMMENT_LABEL });
    fireEvent.change(box, { target: { value: 'Add an example' } });
    let finish: () => void = () => {};
    sendArticleFeedback.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(box).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    await act(async () => finish());
    expect(await screen.findByText('Thanks for your feedback.')).toHaveFocus();
  });

  it('says a rating was not sent, and leaves it unselected so it can be pressed again', async () => {
    sendArticleFeedback.mockRejectedValueOnce(new Error('offline'));
    render(feedback());

    const yes = screen.getByRole('button', { name: 'Yes' });
    fireEvent.click(yes);

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(FAILED),
    );
    expect(yes).toHaveAttribute('aria-pressed', 'false');
    expect(
      screen.queryByRole('textbox', { name: COMMENT_LABEL }),
    ).not.toBeInTheDocument();

    fireEvent.click(yes);
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(SENT),
    );
    expect(yes).toHaveAttribute('aria-pressed', 'true');
    const [first, second] = sent();
    expect(second?.$survey_submission_id).toBe(first?.$survey_submission_id);
  });

  it('keeps a comment that was not sent, so it can be sent again', async () => {
    render(feedback());

    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    const box = await screen.findByRole('textbox', { name: COMMENT_LABEL });
    fireEvent.change(box, { target: { value: 'Add an example' } });
    sendArticleFeedback.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(FAILED),
    );
    expect(box).toHaveValue('Add an example');
    expect(
      screen.queryByText('Thanks for your feedback.'),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Thanks for your feedback.')).toHaveFocus();
    expect(sent()).toHaveLength(3);
  });

  it('reports the prompt as shown once, when it scrolls into view', () => {
    render(feedback());

    scrollPromptIntoView(false);
    expect(capture).not.toHaveBeenCalled();

    scrollPromptIntoView();
    scrollPromptIntoView();

    expect(capture).toHaveBeenCalledTimes(1);
    expect(sendArticleFeedback).not.toHaveBeenCalled();
    expect(capture).toHaveBeenCalledWith('survey shown', {
      $survey_id: '01a1fa2f-5595-0000-a91f-b16efc12bc06',
      doc_path: '/get-started/glossary',
      section: 'get-started',
      locale: 'en',
    });
  });

  it('starts a new response on another article', async () => {
    const { rerender } = render(feedback());

    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(SENT),
    );
    route.pathname = '/design-protocols/stages/sociogram';
    route.section = 'design-protocols';
    rerender(feedback());

    expect(screen.getByRole('button', { name: 'Yes' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    await waitFor(() => expect(sent()).toHaveLength(2));
    const [first, second] = sent();
    expect(second?.doc_path).toBe('/design-protocols/stages/sociogram');
    expect(second?.$survey_submission_id).not.toBe(
      first?.$survey_submission_id,
    );
  });
});
