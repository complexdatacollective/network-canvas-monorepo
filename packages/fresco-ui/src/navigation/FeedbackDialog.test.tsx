import { Toast } from '@base-ui/react/toast';
import {
  act,
  render as renderUnwrapped,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type AnonymousFeedback,
  FeedbackRejectedError,
} from '@codaco/shared-consts';

import { withSafeTypingIntoRichText } from '../testing/withSafeTypingIntoRichText';
import { Toaster } from '../Toast';
import FeedbackDialog, { FeedbackFormScope } from './FeedbackDialog';

const TITLE = 'Share feedback';
const THANKS =
  'Thanks for your feedback. It has been posted on the community forum.';
const SESSION_URL = 'https://community.networkcanvas.com/session/current.json';

/** Answers the forum's session check: 200 when signed in, 404 when not. */
function forumSession(signedIn: boolean) {
  const fetchMock = vi.fn(
    async () => new Response(null, { status: signedIn ? 200 : 404 }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  forumSession(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Renders inside a toast provider, as every host does. */
function renderOnPage(ui: ReactElement) {
  return renderUnwrapped(
    <Toast.Provider>
      {ui}
      <Toaster />
    </Toast.Provider>,
  );
}

/** Renders with a form of its own, so tests do not share a draft. */
function render(ui: ReactElement) {
  return renderOnPage(<FeedbackFormScope>{ui}</FeedbackFormScope>);
}

/** The thanks, shown as a notification once the popover has closed. */
async function expectThanksAfterClosing() {
  const notifications = await screen.findByRole('region', {
    name: 'Notifications',
  });
  expect(
    await within(notifications).findByRole('heading', { name: THANKS }),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: TITLE }),
    ).not.toBeInTheDocument(),
  );
}

function setup() {
  return withSafeTypingIntoRichText(userEvent.setup());
}

/** Opens the popover and returns its two fields. */
async function openForm(user: ReturnType<typeof setup>) {
  await user.click(await screen.findByRole('button', { name: 'Feedback' }));
  await screen.findByRole('dialog', { name: TITLE });
  return {
    title: screen.getByRole('textbox', { name: 'Post title' }),
    feedback: await screen.findByRole('textbox', { name: 'Your feedback' }),
  };
}

async function fillIn(
  user: ReturnType<typeof setup>,
  title: string,
  feedback: string,
) {
  const fields = await openForm(user);
  await user.type(fields.title, title);
  await user.type(fields.feedback, feedback);
  return fields;
}

const postButton = () =>
  screen.getByRole('button', { name: 'Post anonymously' });

describe('FeedbackDialog', () => {
  it('opens a form with a title and the feedback, and the title focused', async () => {
    const user = setup();
    render(<FeedbackDialog onSubmit={vi.fn()} />);

    const { title } = await openForm(user);

    await waitFor(() => expect(title).toHaveFocus());
    expect(
      screen.queryByRole('group', { name: 'Who should see it?' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: /^Email/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'community forum' }),
    ).toHaveAttribute('href', 'https://community.networkcanvas.com/');
  });

  it('checks the forum session with the forum’s cookies', async () => {
    const fetchMock = forumSession(false);
    render(<FeedbackDialog onSubmit={vi.fn()} />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      new URL(SESSION_URL),
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('posts nothing until both the title and the feedback are written', async () => {
    const user = setup();
    const onSubmit = vi.fn();
    render(<FeedbackDialog onSubmit={onSubmit} />);

    const { feedback } = await openForm(user);
    await user.type(feedback, 'Add a dark theme.');

    expect(postButton()).toBeDisabled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('posts the title and the feedback, then closes and says thanks', async () => {
    const user = setup();
    const onSubmit = vi.fn<(feedback: AnonymousFeedback) => void>();
    render(<FeedbackDialog onSubmit={onSubmit} />);

    await fillIn(user, ' Dark theme ', 'Add a dark theme.');
    await user.click(postButton());

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
      title: 'Dark theme',
      body: 'Add a dark theme.',
    });
    await expectThanksAfterClosing();
  });

  it('keeps what was written when posting fails, and posts it on another try', async () => {
    const user = setup();
    const onSubmit = vi
      .fn<(feedback: AnonymousFeedback) => Promise<void>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce();
    render(<FeedbackDialog onSubmit={onSubmit} />);

    const { feedback } = await fillIn(user, 'Dark theme', 'Add a dark theme.');
    await user.click(postButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An error occurred while submitting the form.',
    );
    expect(feedback).toHaveTextContent('Add a dark theme.');

    await user.click(postButton());
    await expectThanksAfterClosing();
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it('shows the forum’s reasons when it refuses the post', async () => {
    const user = setup();
    const onSubmit = vi
      .fn<(feedback: AnonymousFeedback) => Promise<void>>()
      .mockRejectedValueOnce(
        new FeedbackRejectedError(['Title must be at least 15 characters']),
      );
    render(<FeedbackDialog onSubmit={onSubmit} />);

    await fillIn(user, 'Dark', 'Add a dark theme.');
    await user.click(postButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Title must be at least 15 characters',
    );
    expect(screen.getByRole('dialog', { name: TITLE })).toBeVisible();
  });

  it('starts again with an empty form the next time it opens', async () => {
    const user = setup();
    render(<FeedbackDialog onSubmit={vi.fn()} />);

    await fillIn(user, 'Dark theme', 'Add a dark theme.');
    await user.click(postButton());
    await expectThanksAfterClosing();

    const { title, feedback } = await openForm(user);
    expect(title).toHaveValue('');
    expect(feedback).toHaveTextContent('');
  });

  it('keeps an unsent draft when closed and reopened', async () => {
    const user = setup();
    render(<FeedbackDialog onSubmit={vi.fn()} />);

    await fillIn(user, 'Dark theme', 'Half a thought');
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const { title, feedback } = await openForm(user);
    expect(title).toHaveValue('Dark theme');
    expect(feedback).toHaveTextContent('Half a thought');
  });

  it('is a link to the forum’s composer for someone signed in to the forum', async () => {
    forumSession(true);
    render(<FeedbackDialog onSubmit={vi.fn()} display="icon" />);

    const link = await screen.findByRole('link', { name: 'Feedback' });
    const url = new URL(link.getAttribute('href') ?? '');
    expect(url.origin + url.pathname).toBe(
      'https://community.networkcanvas.com/new-topic',
    );
    expect(url.searchParams.get('category')).toBe(
      'feedback-and-feature-requests',
    );
    expect(link).toHaveAttribute('target', '_blank');
    expect(
      screen.queryByRole('button', { name: 'Feedback' }),
    ).not.toBeInTheDocument();
  });

  it('checks again when the window comes back into focus', async () => {
    const fetchMock = forumSession(false);
    render(<FeedbackDialog onSubmit={vi.fn()} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());

    forumSession(true);
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });

    expect(
      await screen.findByRole('link', { name: 'Feedback' }),
    ).toBeInTheDocument();
  });

  it('names an icon-only trigger in English', async () => {
    render(<FeedbackDialog onSubmit={vi.fn()} display="icon" />);

    const trigger = await screen.findByRole('button', { name: 'Feedback' });
    expect(trigger).toHaveAttribute('lang', 'en');
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
  });
});
