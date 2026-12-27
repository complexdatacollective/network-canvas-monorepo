import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import {
  defineToolbarChild,
  SegmentedToolbar,
  ToolbarButton,
  type ToolbarButtonProps,
  ToolbarGroup,
} from '../SegmentedToolbar/SegmentedToolbar';
import { withToastProvider } from '../storybook-support/withToastProvider';
import FeedbackDialog, {
  type FeedbackDialogProps,
  FeedbackFormScope,
} from './FeedbackDialog';

const documentation = `
The feedback control shared by Architect and Interviewer: a button
that opens a form in a popover attached to it. The feedback is sent privately
to the team through \`onSubmit\`, with an optional email for a reply. Once it
has been sent, the popover closes and a notification thanks the person.
Escape, or a click outside the popover, closes it, and the draft is kept for
the next time it opens.

The text box takes lists and bold or italic text, sent as markdown. The next
opening after a send starts with an empty form. The notification needs the
host's \`Toast.Provider\` and \`Toaster\`, which Architect and Interviewer
render at their roots. Hosts own where the response goes; the copy
is shared and translated once.

\`\`\`tsx
import FeedbackDialog from '@codaco/fresco-ui/navigation/FeedbackDialog';
import { appFeedbackSurvey } from '@codaco/shared-consts';

<FeedbackDialog {...appFeedbackSurvey(capture)} />
\`\`\`

- **\`onSubmit\`** — called with \`{ feedback, email? }\` when the user sends
  it: the feedback as markdown, and the address if one was left.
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
  label unless \`display\` is \`icon\`, are its children. Or a function that
  receives \`{ icon, label }\` and returns the element, for a control that
  takes them as separate props.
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
      await expect(
        await screen.findByRole('textbox', { name: 'Your feedback' }),
      ).toHaveTextContent('');
      await expect(screen.getByRole('textbox', { name: /^Email/ })).toHaveValue(
        '',
      );
    });
  },
};

const ToolbarFeedback = defineToolbarChild(function ToolbarFeedback({
  ref,
  ...props
}: FeedbackDialogProps & { ref?: ToolbarButtonProps['ref'] }) {
  return (
    <FeedbackDialog
      {...props}
      renderTrigger={({ icon, label }) => (
        <ToolbarButton ref={ref} icon={icon}>
          {label}
        </ToolbarButton>
      )}
    />
  );
});

/**
 * Architect's control: a button of the toolbar in the bottom corner at the
 * start edge of the window. The form opens in a popover attached to the
 * button, with no Cancel button.
 */
export const InArchitect: Story = {
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <div className="relative h-screen">
      <div className="absolute inset-s-4 bottom-5">
        <SegmentedToolbar aria-label="Actions">
          <ToolbarGroup aria-label="Actions">
            <ToolbarFeedback {...args} />
          </ToolbarGroup>
        </SegmentedToolbar>
      </div>
    </div>
  ),
  play: async ({ args, canvas, step }) => {
    const trigger = canvas.getByRole('button', { name: 'Feedback' });

    await step('The button shows its icon and its label', async () => {
      await expect(trigger).toHaveTextContent('Feedback');
      await expect(trigger.querySelector('svg')).not.toBeNull();
    });

    await step('The form opens attached to the button', async () => {
      await userEvent.click(trigger);
      const form = await screen.findByRole('dialog', {
        name: 'Share feedback',
      });
      await expect(args.onShown).toHaveBeenCalledOnce();
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      // Next to the button, on whichever side has room for it (above it in
      // a window tall enough, beside it in a short one), with only the gap
      // that the popover's arrow spans between them.
      await waitFor(() => {
        const button = trigger.getBoundingClientRect();
        const box = form.getBoundingClientRect();
        const gap = Math.max(
          box.left - button.right,
          button.left - box.right,
          box.top - button.bottom,
          button.top - box.bottom,
        );
        expect(gap).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThan(24);
      });
    });

    const popup = screen.getByRole('dialog', { name: 'Share feedback' });

    await step('There is no Cancel button', async () => {
      await expect(
        within(popup).queryByRole('button', { name: 'Cancel' }),
      ).not.toBeInTheDocument();
    });

    await step('Escape closes it and keeps the draft', async () => {
      await userEvent.type(
        within(popup).getByRole('textbox', { name: 'Your feedback' }),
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
        await screen.findByRole('textbox', { name: 'Your feedback' }),
      ).toHaveTextContent('Dark theme');
    });
  },
};
