import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import { withToastProvider } from '../storybook-support/withToastProvider';
import FeedbackDialog, { FeedbackFormScope } from './FeedbackDialog';

const documentation = `
The feedback control shared by Architect, Interviewer and Fresco: a button
that opens a form in a popover attached to it, where the person chooses who
should see their feedback. Escape, or a click outside the popover, closes it,
and the draft is kept for the next time it opens.

- **Community forum** (the default) asks for a title, and opens the forum's
  new-topic composer in a new tab, in the Feedback & Feature Requests section
  with the post filled in, for the person to post under their own account.
  Nothing goes through \`onSubmit\`. The forum cannot open a link longer
  than about 8,000 characters, so a post too long for one shows an error in
  place of the link. Text in a non-Latin script, such as Arabic or Chinese,
  reaches that limit sooner, because each of its characters takes six or more
  characters of the link.
- **Our team** sends it privately through \`onSubmit\`, with an optional email
  for a reply. Once it has been sent, the popover closes and a notification
  thanks the person.

The text box takes lists and bold or italic text, sent as markdown. The next
opening after a send starts with an empty form. The notification needs the
host's \`Toast.Provider\` and \`Toaster\`, which Architect, Interviewer and
Fresco render at their roots. Hosts own where a private response goes; the copy
is shared and translated once.

\`\`\`tsx
import FeedbackDialog from '@codaco/fresco-ui/navigation/FeedbackDialog';
import { appFeedbackSurvey } from '@codaco/shared-consts';

<FeedbackDialog {...appFeedbackSurvey(capture)} />
\`\`\`

- **\`onSubmit\`** — called with \`{ feedback, email? }\` when the user sends
  it privately: the feedback as markdown, and the address if one was left.
  Send is disabled while the feedback is empty. A returned promise is awaited: if it
  rejects, the form stays with what the user wrote, under a line saying it
  could not be sent.
- **\`onShown\`** — called each time the popover opens.
- **\`maxLength\`** — the most characters the feedback may run to, as markdown.
- **\`display\`** — \`label\` (the default) shows "Feedback" beside the icon;
  \`icon\` renders an \`IconButton\` named "Feedback", with a tooltip.
- **\`variant\`** / **\`color\`** / **\`size\`** / **\`className\`** — the
  trigger's \`Button\` look, so it matches the controls beside it.
- **\`renderTrigger\`** — an element to render the trigger as instead of that
  \`Button\`, for a host whose bar dresses its own controls. The icon, and the
  label unless \`display\` is \`icon\`, are its children.
`;

const meta = {
  title: 'Navigation/FeedbackDialog',
  component: FeedbackDialog,
  tags: ['autodocs'],
  decorators: [
    withToastProvider,
    // Each story has its own form, rather than the one every Feedback control
    // on a page shares.
    (Story) => (
      <FeedbackFormScope>
        <Story />
      </FeedbackFormScope>
    ),
  ],
  parameters: {
    layout: 'centered',
    docs: { description: { component: documentation } },
  },
  argTypes: {
    display: { control: 'radio', options: ['label', 'icon'] },
    variant: {
      control: 'select',
      options: ['default', 'raised', 'text', 'glass'],
    },
    color: {
      control: 'select',
      options: ['default', 'primary', 'secondary'],
    },
    size: { control: 'radio', options: ['sm', 'md', 'lg'] },
    renderTrigger: { control: false },
  },
  args: {
    onSubmit: fn(),
    onShown: fn(),
    maxLength: 5000,
  },
} satisfies Meta<typeof FeedbackDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const IconOnly: Story = {
  args: { display: 'icon' },
};

export const Open: Story = {
  args: { defaultOpen: true },
};

/** A host's own navigation item as the trigger. */
export const HostTrigger: Story = {
  args: {
    renderTrigger: (
      // Named by the label the control puts inside it.
      // oxlint-disable-next-line jsx-a11y/control-has-associated-label
      <button
        type="button"
        className="focusable hover:text-accent inline-flex cursor-pointer items-center gap-2 font-semibold [&>.lucide]:size-4"
      />
    ),
  },
};

export const SendsFeedback: Story = {
  play: async ({ args, canvas, step }) => {
    await step('Open the form', async () => {
      await userEvent.click(canvas.getByRole('button', { name: 'Feedback' }));
      await expect(args.onShown).toHaveBeenCalledOnce();
    });

    await step('Switch to sending it privately', async () => {
      await userEvent.click(
        await screen.findByRole('button', { name: /Our team/ }),
      );
    });

    const box = await screen.findByRole('textbox', { name: 'Your feedback' });
    const send = screen.getByRole('button', { name: 'Send to our team' });

    await step('Send is disabled until something is written', async () => {
      await expect(send).toBeDisabled();
      await userEvent.click(box);
      await userEvent.keyboard('Add a dark theme.');
      await expect(send).toBeEnabled();
    });

    await step('Sending closes the popover and says thanks', async () => {
      await userEvent.type(
        screen.getByRole('textbox', { name: /^Email/ }),
        'someone@example.org',
      );
      await userEvent.click(send);
      await expect(args.onSubmit).toHaveBeenCalledOnce();
      await expect(args.onSubmit).toHaveBeenCalledWith({
        feedback: 'Add a dark theme.',
        email: 'someone@example.org',
      });
      await expect(
        await screen.findByRole('heading', {
          name: 'Thanks for your feedback. It has been sent to our team.',
        }),
      ).toBeVisible();
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Share feedback' }),
        ).not.toBeInTheDocument(),
      );
    });

    await step('Opening it again starts with an empty form', async () => {
      await userEvent.click(canvas.getByRole('button', { name: 'Feedback' }));
      await userEvent.click(
        await screen.findByRole('button', { name: /Our team/ }),
      );
      await expect(
        await screen.findByRole('textbox', { name: 'Your feedback' }),
      ).toHaveTextContent('');
      await expect(screen.getByRole('textbox', { name: /^Email/ })).toHaveValue(
        '',
      );
    });
  },
};

/**
 * Architect's control: the icon alone, in the bottom corner at the start edge
 * of the window. The form opens in a popover attached to the button, with the
 * "Who should see it?" switch beside its label and no Cancel button.
 */
export const InArchitect: Story = {
  args: {
    display: 'icon',
    variant: 'default',
    color: 'info',
    size: 'md',
    className: 'elevation-medium',
  },
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div className="relative h-[48rem]">
        <div className="absolute inset-s-4 bottom-5">
          <Story />
        </div>
      </div>
    ),
  ],
  play: async ({ args, canvas, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Feedback' });

    await step('The button shows its icon and no text', async () => {
      await expect(trigger).toHaveTextContent(/^$/);
      await expect(trigger.querySelector('svg')).not.toBeNull();
    });

    await step('The form opens attached to the button', async () => {
      await userEvent.click(trigger);
      const form = await screen.findByRole('dialog', {
        name: 'Share feedback',
      });
      await expect(args.onShown).toHaveBeenCalledOnce();
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      // Above the button, which sits at the bottom of the window, and close
      // to it: the popover's arrow spans the gap between them.
      await waitFor(() => {
        const button = trigger.getBoundingClientRect();
        const box = form.getBoundingClientRect();
        expect(box.bottom).toBeLessThanOrEqual(button.top);
        expect(button.top - box.bottom).toBeLessThan(24);
      });
    });

    const popup = screen.getByRole('dialog', { name: 'Share feedback' });

    await step('"Who should see it?" sits beside its label', async () => {
      const group = within(popup).getByRole('group', {
        name: 'Who should see it?',
      });
      const label = within(popup).getByText('Who should see it?');
      const labelBox = label.getBoundingClientRect();
      const groupBox = group.getBoundingClientRect();
      await expect(
        labelBox.right <= groupBox.left || groupBox.right <= labelBox.left,
      ).toBe(true);
    });

    await step('There is no Cancel button', async () => {
      await expect(
        within(popup).queryByRole('button', { name: 'Cancel' }),
      ).not.toBeInTheDocument();
    });

    await step('Escape closes it and keeps the draft', async () => {
      await userEvent.type(
        within(popup).getByRole('textbox', { name: 'Post title' }),
        'Dark theme',
      );
      await userEvent.keyboard('{Escape}');
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Share feedback' }),
        ).not.toBeInTheDocument(),
      );
      await expect(trigger).toHaveFocus();
      await userEvent.click(trigger);
      await expect(
        await screen.findByRole('textbox', { name: 'Post title' }),
      ).toHaveValue('Dark theme');
    });
  },
};
