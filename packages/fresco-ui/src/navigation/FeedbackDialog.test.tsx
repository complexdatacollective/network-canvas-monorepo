import { Toast } from '@base-ui/react/toast';
import {
  render as renderUnwrapped,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { withSafeTypingIntoRichText } from '../testing/withSafeTypingIntoRichText';
import { Toaster } from '../Toast';
import FeedbackDialog, {
  FeedbackFormScope,
  type FeedbackResponse,
} from './FeedbackDialog';

const TITLE = 'Share feedback';
const THANKS = 'Thanks for your feedback. It has been sent to our team.';
const DESCRIPTION =
  'This project depends on ideas and feedback from our users. If you have a suggestion for how the software could be improved, please share it with us. Thank you for your time!';
const EMAIL_HINT =
  'If you would like us to contact you about your feedback, please provide your email address. Anonymous feedback is also welcome.';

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

/** The thanks, shown as a notification once the dialog has closed. */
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

/** Opens the dialog, and returns its feedback box. */
async function openForm(user: ReturnType<typeof setup>) {
  await user.click(screen.getByRole('button', { name: 'Feedback' }));
  await screen.findByRole('dialog', { name: TITLE });
  return screen.findByRole('textbox', { name: 'Your feedback' });
}

const sendButton = () =>
  screen.getByRole('button', { name: 'Send to our team' });
const emailBox = () => screen.getByRole('textbox', { name: /^Email/ });

describe('FeedbackDialog', () => {
  it('opens a dialog with the feedback box focused', async () => {
    const user = setup();
    const onShown = vi.fn();
    render(<FeedbackDialog onSubmit={vi.fn()} onShown={onShown} />);

    expect(onShown).not.toHaveBeenCalled();
    const box = await openForm(user);

    await waitFor(() => expect(box).toHaveFocus());
    expect(onShown).toHaveBeenCalledOnce();
  });

  it('asks for the feedback and an optional email', async () => {
    const user = setup();
    render(<FeedbackDialog onSubmit={vi.fn()} />);

    await openForm(user);
    expect(
      screen.getByRole('dialog', { name: TITLE }),
    ).toHaveAccessibleDescription(DESCRIPTION);
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    expect(emailBox()).toHaveAccessibleName('Email');
    expect(emailBox()).toHaveAccessibleDescription(EMAIL_HINT);
  });

  it('sends nothing while the feedback is empty', async () => {
    const user = setup();
    const onSubmit = vi.fn();
    render(<FeedbackDialog onSubmit={onSubmit} />);

    await user.type(await openForm(user), '   ');

    expect(sendButton()).toBeDisabled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends the feedback alone, then closes and says thanks', async () => {
    const user = setup();
    const onSubmit = vi.fn<(response: FeedbackResponse) => void>();
    render(<FeedbackDialog onSubmit={onSubmit} />);

    await user.type(await openForm(user), 'Add a dark theme.');
    await user.click(sendButton());

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
      feedback: 'Add a dark theme.',
    });
    await expectThanksAfterClosing();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('sends the email left for a reply', async () => {
    const user = setup();
    const onSubmit = vi.fn<(response: FeedbackResponse) => void>();
    render(<FeedbackDialog onSubmit={onSubmit} />);

    await user.type(await openForm(user), 'Add a dark theme.');
    await user.type(emailBox(), ' someone@example.org ');
    await user.click(sendButton());

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
      feedback: 'Add a dark theme.',
      email: 'someone@example.org',
    });
  });

  it('refuses an email that is not an address, and says so', async () => {
    const user = setup();
    const onSubmit = vi.fn();
    render(<FeedbackDialog onSubmit={onSubmit} />);

    await user.type(await openForm(user), 'Add a dark theme.');
    await user.type(emailBox(), 'not-an-address');
    await user.click(sendButton());

    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      await screen.findByText('Enter a valid email address.'),
    ).toBeInTheDocument();
  });

  it('refuses feedback longer than the host allows, and says so', async () => {
    const user = setup();
    const onSubmit = vi.fn();
    render(<FeedbackDialog onSubmit={onSubmit} maxLength={5} />);

    await user.type(await openForm(user), 'Too long');
    await user.click(sendButton());

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Enter at most 5 characters.')).toBeInTheDocument();
  });

  it('keeps what was written when sending fails, and sends it on another try', async () => {
    const user = setup();
    const onSubmit = vi
      .fn<(response: FeedbackResponse) => Promise<void>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce();
    render(<FeedbackDialog onSubmit={onSubmit} />);

    const box = await openForm(user);
    await user.type(box, 'Add a dark theme.');
    await user.click(sendButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An error occurred while submitting the form.',
    );
    expect(screen.getByRole('dialog', { name: TITLE })).toBeVisible();
    expect(box).toHaveTextContent('Add a dark theme.');
    expect(screen.queryByText(THANKS)).not.toBeInTheDocument();

    await user.click(sendButton());

    await expectThanksAfterClosing();
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it('does not send twice while a send is still under way', async () => {
    const user = setup();
    let finish = () => {};
    const onSubmit = vi.fn(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    render(<FeedbackDialog onSubmit={onSubmit} />);

    await user.type(await openForm(user), 'Add a dark theme.');
    await user.click(sendButton());
    expect(sendButton()).toBeDisabled();
    await user.click(sendButton());
    expect(onSubmit).toHaveBeenCalledOnce();

    finish();
    await expectThanksAfterClosing();
  });

  it('keeps an unsent draft when closed and reopened', async () => {
    const user = setup();
    render(<FeedbackDialog onSubmit={vi.fn()} />);

    await user.type(await openForm(user), 'Half a thought');
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    expect(await openForm(user)).toHaveTextContent('Half a thought');
  });

  // A host may render a control in a drawer that unmounts when it closes, and
  // another for a different screen width. The draft is the page's, so none of
  // them takes it away, and every one opens it.
  it('keeps one draft for the page, across controls and after one unmounts', async () => {
    const user = setup();
    const onSubmit = vi.fn();
    const view = renderOnPage(
      <FeedbackDialog
        onSubmit={onSubmit}
        // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- FeedbackDialog adds the label to this button
        renderTrigger={<button type="button" data-testid="in-drawer" />}
      />,
    );

    await user.type(await openForm(user), 'Half a thought');
    await user.type(emailBox(), 'someone@example.org');
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    view.unmount();

    renderOnPage(<FeedbackDialog onSubmit={onSubmit} />);
    expect(await openForm(user)).toHaveTextContent('Half a thought');
    expect(emailBox()).toHaveValue('someone@example.org');

    // Sending empties the page's form, for the next test as for the person.
    await user.click(sendButton());
    await expectThanksAfterClosing();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
      feedback: 'Half a thought',
      email: 'someone@example.org',
    });
    await openForm(user);
    expect(
      screen.getByRole('textbox', { name: 'Your feedback' }),
    ).toHaveTextContent('');
  });

  it('starts again with an empty form the next time it opens', async () => {
    const user = setup();
    const onShown = vi.fn();
    render(<FeedbackDialog onSubmit={vi.fn()} onShown={onShown} />);

    await user.type(await openForm(user), 'Add a dark theme.');
    await user.type(emailBox(), 'someone@example.org');
    await user.click(sendButton());
    await expectThanksAfterClosing();

    expect(await openForm(user)).toHaveTextContent('');
    expect(emailBox()).toHaveValue('');
    expect(onShown).toHaveBeenCalledTimes(2);
  });

  it('names an icon-only trigger in English', () => {
    render(<FeedbackDialog onSubmit={vi.fn()} display="icon" />);

    const trigger = screen.getByRole('button', { name: 'Feedback' });
    expect(trigger).toHaveAttribute('lang', 'en');
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
  });

  it('lets the host place the icon and the label in a control of its own', async () => {
    const user = userEvent.setup();
    render(
      <FeedbackDialog
        onSubmit={vi.fn()}
        renderTrigger={({ icon, label }) => (
          <button type="button">
            <span data-testid="icon">{icon}</span>
            <span data-testid="label">{label}</span>
          </button>
        )}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Feedback' });
    expect(screen.getByTestId('icon').querySelector('svg')).not.toBeNull();
    expect(screen.getByTestId('label')).toHaveTextContent('Feedback');
    await user.click(trigger);
    expect(
      await screen.findByRole('dialog', { name: 'Share feedback' }),
    ).toBeInTheDocument();
  });

  it('renders the host’s own trigger with the icon and label inside it', () => {
    render(
      <FeedbackDialog
        onSubmit={vi.fn()}
        // Named by the label the dialog puts inside it.
        // oxlint-disable-next-line jsx-a11y/control-has-associated-label
        renderTrigger={<button type="button" className="underline" />}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Feedback' });
    expect(trigger).toHaveClass('underline');
    expect(
      trigger.querySelector('.lucide-message-square-text'),
    ).toBeInTheDocument();
  });
});
