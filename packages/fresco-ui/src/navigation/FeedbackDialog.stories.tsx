import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  expect,
  fireEvent,
  fn,
  screen,
  userEvent,
  waitFor,
  within,
} from 'storybook/test';

import { postAnonymousFeedback } from '@codaco/shared-consts';

import { withToastProvider } from '../storybook-support/withToastProvider';
import FeedbackDialog, { FeedbackFormScope } from './FeedbackDialog';

const documentation = `
The feedback control shared by Architect and Interviewer.

- For a person signed in to the community forum, it is a link that opens the
  forum's new-topic composer in a new tab, in the Feedback & Feature Requests
  section, where they post under their own account. A draft that they wrote
  before signing in goes with them.
- For anyone else, it is a button that opens a form in a popover attached to
  it, with a title and the feedback. Sending it calls \`onSubmit\`, which
  hosts point at \`postAnonymousFeedback\` from \`@codaco/shared-consts\`: the
  community-feedback Worker posts it on the forum under an anonymous account.
  Once it has been posted, the popover closes and a notification thanks the
  person. Escape, or a click outside the popover, closes it, and the draft is
  kept for the next time it opens.

The control asks the forum whether the person is signed in when it mounts and
whenever the window comes back into view. The forum answers only the origins
listed in its CORS settings, and sends its cookies only to sites on
\`networkcanvas.com\`; anywhere else, everyone appears to be signed out. These
stories answer that request, and the Worker's, themselves.

The text box takes lists and bold or italic text, sent as markdown. The
notification needs the host's \`Toast.Provider\` and \`Toaster\`.

\`\`\`tsx
import FeedbackDialog from '@codaco/fresco-ui/navigation/FeedbackDialog';
import { postAnonymousFeedback } from '@codaco/shared-consts';

<FeedbackDialog onSubmit={postAnonymousFeedback} />
\`\`\`

- **\`onSubmit\`** — called with \`{ title, body }\`, the body as markdown.
  A returned promise is awaited: if it rejects, the form stays with what the
  user wrote, under the forum's reasons for a \`FeedbackRejectedError\`, or a
  line saying it could not be sent.
- **\`display\`** — \`label\` (the default) shows "Feedback" beside the icon;
  \`icon\` shows the icon alone, named "Feedback", with a tooltip.
- **\`variant\`** / **\`color\`** / **\`size\`** / **\`className\`** — the
  trigger's \`Button\` look, so it matches the controls beside it.
`;

const SESSION_PATH = '/session/current.json';

/**
 * Answers the forum's session check, as signed in or not, and the Worker's
 * post, which succeeds unless the title is shorter than the forum's minimum.
 */
function stubNetwork(signedIn: boolean) {
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname === SESSION_PATH) {
      return new Response(null, { status: signedIn ? 200 : 404 });
    }
    if (url.hostname === 'feedback.networkcanvas.com') {
      const body: unknown =
        typeof init?.body === 'string' ? JSON.parse(init.body) : null;
      const title =
        typeof body === 'object' &&
        body !== null &&
        'title' in body &&
        typeof body.title === 'string'
          ? body.title
          : '';
      return title.length < 15
        ? Response.json(
            { errors: ['Title must be at least 15 characters'] },
            { status: 422 },
          )
        : Response.json({ url: null }, { status: 201 });
    }
    return original(input, init);
  };
  return () => {
    globalThis.fetch = original;
  };
}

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
    forumSignedIn: false,
  },
  beforeEach: ({ parameters }) => {
    return stubNetwork(parameters.forumSignedIn === true);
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
  },
  args: {
    onSubmit: fn(postAnonymousFeedback),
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

/**
 * Signed in to the forum: the control is a link to the forum's new-topic
 * composer, which opens in a new tab.
 */
export const SignedInToForum: Story = {
  args: { display: 'icon' },
  parameters: { forumSignedIn: true },
  play: async ({ canvas, step }) => {
    await step('The control is a link to the forum’s composer', async () => {
      const link = await canvas.findByRole('link', { name: 'Feedback' });
      const url = new URL(link.getAttribute('href') ?? '');
      await expect(url.origin + url.pathname).toBe(
        'https://community.networkcanvas.com/new-topic',
      );
      await expect(url.searchParams.get('category')).toBe(
        'feedback-and-feature-requests',
      );
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(
        canvas.queryByRole('button', { name: 'Feedback' }),
      ).not.toBeInTheDocument();
    });
  },
};

/**
 * Signed out of the forum: the form posts through the community-feedback
 * Worker, answered here by the story. The Worker refuses a title shorter than
 * the forum's minimum, as the forum does.
 */
export const PostsAnonymously: Story = {
  play: async ({ args, canvas, step }) => {
    await step('Open the form', async () => {
      await userEvent.click(
        await canvas.findByRole('button', { name: 'Feedback' }),
      );
    });

    const title = await screen.findByRole('textbox', { name: 'Post title' });
    const box = await screen.findByRole('textbox', { name: 'Your feedback' });
    const post = screen.getByRole('button', { name: 'Post anonymously' });

    await step('Post is disabled until both fields are written', async () => {
      // The form opens with the feedback box focused.
      await waitFor(() => expect(box).toHaveFocus());
      await expect(post).toBeDisabled();
      await userEvent.keyboard('Add a dark theme.');
      await expect(post).toBeDisabled();
      // Set through the input's native setter: user-event's typing into an
      // input after the rich-text editor has had focus does not reach React
      // in a real browser, though a keyboard's does.
      fireEvent.change(title, { target: { value: 'Dark' } });
      await expect(post).toBeEnabled();
    });

    await step('The forum’s reasons are shown when it refuses', async () => {
      await userEvent.click(post);
      await expect(
        await screen.findByText('Title must be at least 15 characters'),
      ).toBeVisible();
      await expect(box).toHaveTextContent('Add a dark theme.');
    });

    await step('Posting closes the popover and says thanks', async () => {
      fireEvent.change(title, {
        target: { value: 'Dark theme for the canvas' },
      });
      await userEvent.click(post);
      await expect(args.onSubmit).toHaveBeenLastCalledWith({
        title: 'Dark theme for the canvas',
        body: 'Add a dark theme.',
      });
      await expect(
        await screen.findByRole('heading', {
          name: 'Thanks for your feedback. It has been posted on the community forum.',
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
        await screen.findByRole('textbox', { name: 'Post title' }),
      ).toHaveValue('');
      await expect(
        screen.getByRole('textbox', { name: 'Your feedback' }),
      ).toHaveTextContent('');
    });
  },
};

/**
 * Architect's control: the icon alone, in the bottom corner at the start edge
 * of the window. The form opens in a popover attached to the button, with no
 * Cancel button.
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
      <div className="relative h-screen">
        <div className="absolute inset-s-4 bottom-5">
          <Story />
        </div>
      </div>
    ),
  ],
  play: async ({ canvas, step }) => {
    const trigger = await canvas.findByRole('button', { name: 'Feedback' });

    await step('The button shows its icon and no text', async () => {
      await expect(trigger).toHaveTextContent(/^$/);
      await expect(trigger.querySelector('svg')).not.toBeNull();
    });

    await step('The form opens attached to the button', async () => {
      await userEvent.click(trigger);
      const form = await screen.findByRole('dialog', {
        name: 'Share feedback',
      });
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

    await step('There is no Cancel button and no audience switch', async () => {
      await expect(
        within(popup).queryByRole('button', { name: 'Cancel' }),
      ).not.toBeInTheDocument();
      await expect(
        within(popup).queryByRole('group', { name: 'Who should see it?' }),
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
