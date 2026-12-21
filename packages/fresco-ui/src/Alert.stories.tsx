import type { Meta, StoryObj } from '@storybook/react-vite';
import { Bell, CheckCircle, Clock } from 'lucide-react';
import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';

import { Alert, AlertDescription, AlertTitle } from './Alert';
import { Button } from './Button';
import { NativeLink } from './NativeLink';
import { ThemedRegion } from './ThemedRegion';
import Heading from './typography/Heading';
import { UnorderedList } from './typography/UnorderedList';

const iconMap = {
  default: undefined,
  checkCircle: CheckCircle,
  bell: Bell,
  none: false as const,
};

const meta = {
  title: 'Components/Alert',
  component: Alert,
  parameters: {
    layout: 'padded',
  },
  tags: ['autodocs'],
  argTypes: {
    variant: {
      control: 'select',
      options: [
        'default',
        'info',
        'success',
        'warning',
        'destructive',
        'accent',
      ],
      description: 'The visual style variant of the alert',
    },
    fullWidth: {
      control: 'boolean',
      description:
        'Renders a banner across the full width of an app: square corners, no edge or border, and no margins.',
    },
    dismissible: {
      control: 'boolean',
      description:
        'Shows a close button. Pressing it hides the alert and calls `onDismissed`.',
    },
    onDismissed: { control: false },
    icon: {
      control: 'select',
      options: Object.keys(iconMap),
      mapping: iconMap,
      description:
        'Custom icon to display. The default info, success, and warning/destructive variants use illustrated Fresco icons. Use "none" to hide the icon entirely.',
    },
    contextLabel: {
      control: 'text',
      description:
        'Optional visually hidden semantic label announced before the content. Defaults to the selected variant label.',
    },
  },
} satisfies Meta<typeof Alert>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    variant: 'default',
  },
  render: (args) => (
    <Alert {...args}>
      <AlertTitle>Heads up!</AlertTitle>
      <AlertDescription>
        You can add components to your app using the CLI.
      </AlertDescription>
    </Alert>
  ),
};

export const Variants: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Outside the interview theme an alert is a light tint of its colour with a darker band along the bottom edge, and its title is in sentence case. The info and accent variants use the illustrated light bulb, success uses the illustrated badge, and warning and destructive share the illustrated sign, each drawn in the alert's colour. Each icon moves once when the alert first scrolls into view, unless reduced motion is on: see the Icon Animations story.",
      },
    },
  },
  render: () => (
    <div className="flex flex-col gap-4">
      <Alert variant="default">
        <AlertTitle>Default</AlertTitle>
        <AlertDescription>
          This is a default alert without any specific semantic meaning.
        </AlertDescription>
      </Alert>

      <Alert variant="info">
        <AlertTitle>Information</AlertTitle>
        <AlertDescription>
          This alert provides helpful information to the user.
        </AlertDescription>
      </Alert>

      <Alert variant="success">
        <AlertTitle>Success</AlertTitle>
        <AlertDescription>
          Your changes have been saved successfully!
        </AlertDescription>
      </Alert>

      <Alert variant="warning">
        <AlertTitle>Warning</AlertTitle>
        <AlertDescription>
          Please review your changes before proceeding.
        </AlertDescription>
      </Alert>

      <Alert variant="destructive">
        <AlertTitle>Error</AlertTitle>
        <AlertDescription>
          An error occurred while processing your request.
        </AlertDescription>
      </Alert>

      <Alert variant="accent">
        <AlertTitle>Key concept</AlertTitle>
        <AlertDescription>
          The accent variant highlights a note or key concept without a
          particular meaning.
        </AlertDescription>
      </Alert>
    </div>
  ),
};

const allVariants = [
  ['default', 'Notice', 'A default alert has no particular meaning.'],
  ['info', 'Information', 'Changes made while reviewing will not be saved.'],
  ['success', 'Success', 'Your changes have been saved.'],
  ['warning', 'Warning', 'Review your changes before you continue.'],
  ['destructive', 'Error', 'Something went wrong.'],
  ['accent', 'Key concept', 'A note that highlights an idea.'],
] as const;

export const InterviewTheme: Story = {
  name: 'Interview Theme',
  parameters: {
    docs: {
      description: {
        story:
          'Inside the interview theme an alert keeps the solid treatment: a full fill in its colour, a pressed-in edge, the illustrated icons in their own colours, and a small all-caps title. Each icon plays the animation of its variant when it first scrolls into view, as it does outside the interview theme.',
      },
    },
  },
  render: () => (
    <ThemedRegion theme="interview" className="bg-background rounded p-6">
      <div className="flex flex-col gap-4">
        {allVariants.map(([variant, title, description]) => (
          <Alert key={variant} variant={variant}>
            <AlertTitle>{title}</AlertTitle>
            <AlertDescription>{description}</AlertDescription>
          </Alert>
        ))}
        <Alert variant="info">
          <AlertTitle>Read-only review</AlertTitle>
          <AlertDescription>
            Changes made while reviewing this interview will not be saved.{' '}
            <NativeLink href="https://example.com/review">
              About reviewing
            </NativeLink>
          </AlertDescription>
        </Alert>
      </div>
    </ThemedRegion>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByText('Information');
    await expect(getComputedStyle(title).textTransform).toBe('uppercase');

    // The warning alert's text is white, like the other solid alerts.
    const warning = canvas
      .getByText('Review your changes before you continue.')
      .closest('[role]');
    const info = canvas
      .getByText('Changes made while reviewing will not be saved.')
      .closest('[role]');
    if (!(warning instanceof HTMLElement) || !(info instanceof HTMLElement)) {
      throw new Error('Missing alert');
    }
    await expect(getComputedStyle(warning).color).toBe(
      getComputedStyle(info).color,
    );

    // A link takes the alert's own ink.
    const link = canvas.getByRole('link', { name: 'About reviewing' });
    const alert = link.closest('[role]');
    if (!(alert instanceof HTMLElement)) throw new Error('No alert');
    await expect(getComputedStyle(link).color).toBe(
      getComputedStyle(alert).color,
    );
  },
};

export const TintedTitle: Story = {
  name: 'Tinted Title',
  parameters: {
    docs: {
      description: {
        story:
          "Outside the interview theme the title is in sentence case, at the size of the alert's text.",
      },
    },
  },
  render: () => (
    <Alert variant="info">
      <AlertTitle>Information</AlertTitle>
      <AlertDescription>
        Interviews that were exported keep their export date.
      </AlertDescription>
    </Alert>
  ),
  play: async ({ canvasElement }) => {
    const title = within(canvasElement).getByText('Information');
    await expect(getComputedStyle(title).textTransform).toBe('none');
  },
};

export const FullWidthBanner: Story = {
  name: 'Full-Width Banner',
  args: { onDismissed: fn() },
  parameters: {
    docs: {
      description: {
        story:
          "A banner across the top of an app, such as the install banner in Architect and Interviewer. `fullWidth` removes the rounded corners, the edge and the margins, and `dismissible` adds a close button that hides the banner and calls `onDismissed`. The banner sets its own padding, which replaces the alert's own padding in both themes.",
      },
    },
  },
  render: ({ onDismissed }) => (
    <div className="flex flex-col gap-6">
      <Alert
        variant="info"
        fullWidth
        dismissible
        onDismissed={onDismissed}
        data-testid="tinted-banner"
        className="px-6 py-2"
      >
        <AlertDescription>
          Chrome rarely removes data stored in a browser tab, but it is not
          guaranteed. Install the app to protect your work.
        </AlertDescription>
      </Alert>
      <ThemedRegion theme="interview" className="bg-background py-6">
        <Alert
          variant="warning"
          fullWidth
          dismissible
          data-testid="interview-banner"
          className="px-6 py-2"
        >
          <AlertDescription>
            Firefox may remove data stored in a browser tab when this device
            runs low on storage.
          </AlertDescription>
        </Alert>
      </ThemedRegion>
    </div>
  ),
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    for (const id of ['tinted-banner', 'interview-banner']) {
      const style = getComputedStyle(canvas.getByTestId(id));
      await expect(style.paddingTop).toBe('8px');
      await expect(style.paddingInlineStart).toBe('24px');
      await expect(style.borderTopLeftRadius).toBe('0px');
      await expect(style.borderTopWidth).toBe('0px');
      await expect(style.boxShadow).toBe('none');
    }

    const [close] = canvas.getAllByRole('button', { name: 'Close' });
    if (close === undefined) throw new Error('No close button');
    await userEvent.click(close);
    await expect(args.onDismissed).toHaveBeenCalledTimes(1);
    await expect(canvas.queryByTestId('tinted-banner')).toBeNull();
  },
};

function IconAnimationsDemo() {
  const [run, setRun] = useState(0);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button size="sm" onClick={() => setRun((count) => count + 1)}>
          Play again
        </Button>
      </div>
      <div key={run} className="flex flex-col gap-4">
        <Alert variant="info">
          <AlertTitle>Switches on</AlertTitle>
          <AlertDescription>
            The bulb drops into place, and then its rays spring out.
          </AlertDescription>
        </Alert>
        <Alert variant="accent">
          <AlertTitle>Rocks and settles</AlertTitle>
          <AlertDescription>
            The bulb rocks on its base, and its rays brighten as it slows.
          </AlertDescription>
        </Alert>
        <Alert variant="success">
          <AlertTitle>Stamped</AlertTitle>
          <AlertDescription>
            The badge turns and grows into place, the ribbons drop in, and the
            tick pops in last.
          </AlertDescription>
        </Alert>
        <Alert variant="warning">
          <AlertTitle>Set down</AlertTitle>
          <AlertDescription>
            The sign lands with a squash and a small hop, and the exclamation
            mark settles a moment later.
          </AlertDescription>
        </Alert>
        <Alert variant="destructive">
          <AlertTitle>Shudders</AlertTitle>
          <AlertDescription>
            The sign shudders on its base and comes to rest.
          </AlertDescription>
        </Alert>
        <Alert variant="success" icon={Clock}>
          <AlertDescription>
            A custom icon has no parts, so the whole icon moves.
          </AlertDescription>
        </Alert>
      </div>
    </div>
  );
}

export const IconAnimations: Story = {
  name: 'Icon Animations',
  parameters: {
    docs: {
      description: {
        story:
          'Each variant moves its icon once, on springs with some mass, when the alert first scrolls into view. Nothing moves when reduced motion is on. Use Play again to watch them again.',
      },
    },
  },
  render: () => <IconAnimationsDemo />,
};

export const WithCustomIcons: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Alert variant="info" icon={Bell}>
        <AlertTitle>Custom Icon</AlertTitle>
        <AlertDescription>
          You can override the default icon with any Lucide icon.
        </AlertDescription>
      </Alert>

      <Alert variant="success" icon={CheckCircle}>
        <AlertTitle>Using CheckCircle</AlertTitle>
        <AlertDescription>
          This success alert uses a custom CheckCircle icon.
        </AlertDescription>
      </Alert>
    </div>
  ),
};

export const WithoutIcons: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Alert variant="info" icon={false}>
        <AlertTitle>No Icon</AlertTitle>
        <AlertDescription>
          Set icon to false to hide the icon completely.
        </AlertDescription>
      </Alert>

      <Alert variant="warning" icon={false}>
        <AlertTitle>Warning Without Icon</AlertTitle>
        <AlertDescription>This works with any variant.</AlertDescription>
      </Alert>
    </div>
  ),
};

export const DescriptionOnly: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Alert variant="info">
        <AlertDescription>
          A simple alert with just a description, no title.
        </AlertDescription>
      </Alert>

      <Alert variant="warning">
        <AlertDescription>
          Please check your internet connection and try again.
        </AlertDescription>
      </Alert>
    </div>
  ),
};

export const LongContent: Story = {
  render: () => (
    <Alert variant="info">
      <AlertTitle>Important Update</AlertTitle>
      <AlertDescription>
        We&apos;ve made significant changes to our terms of service. Please take
        a moment to review the updated terms. Your continued use of our service
        constitutes acceptance of these changes. If you have any questions or
        concerns, please don&apos;t hesitate to contact our support team.
        We&apos;re here to help you understand these changes and ensure your
        experience remains positive.
      </AlertDescription>
    </Alert>
  ),
};

export const WithLinks: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Alert variant="info">
        <AlertTitle>New Feature Available</AlertTitle>
        <AlertDescription>
          We&apos;ve added a new export feature.{' '}
          <NativeLink href="https://example.com/learn">Learn more</NativeLink>{' '}
          about how to use it.
        </AlertDescription>
      </Alert>

      <Alert variant="warning">
        <AlertTitle>Action Required</AlertTitle>
        <AlertDescription>
          Your subscription expires soon.{' '}
          <NativeLink href="https://example.com/renew">Renew now</NativeLink> to
          avoid interruption.
        </AlertDescription>
      </Alert>
    </div>
  ),
};

export const RealWorldExamples: Story = {
  name: 'Real-World Examples',
  render: () => (
    <div className="flex flex-col gap-4">
      <Alert variant="info">
        <AlertTitle>Interview in Progress</AlertTitle>
        <AlertDescription>
          The participant has not yet completed the interview. Data will be
          automatically saved as they progress.
        </AlertDescription>
      </Alert>

      <Alert variant="success">
        <AlertTitle>Export Complete</AlertTitle>
        <AlertDescription>
          Your network data has been successfully exported. Check your downloads
          folder for the CSV file.
        </AlertDescription>
      </Alert>

      <Alert variant="warning">
        <AlertTitle>Unsaved Changes</AlertTitle>
        <AlertDescription>
          You have unsaved changes to this protocol. Make sure to save before
          navigating away.
        </AlertDescription>
      </Alert>

      <Alert variant="destructive">
        <AlertTitle>Upload Failed</AlertTitle>
        <AlertDescription>
          There was an error uploading your protocol file. Please check the file
          format and try again.
        </AlertDescription>
      </Alert>
    </div>
  ),
};

export const IconAlignment: Story = {
  name: 'Icon Alignment',
  parameters: {
    docs: {
      description: {
        story:
          'The leading icon aligns with the top of whichever child renders first — `AlertTitle` or `AlertDescription` — without per-variant magic-number offsets. The icon wrapper has stable dimensions, so alignment stays correct regardless of which child comes first or what mix of children is rendered.',
      },
    },
  },
  render: () => (
    <div className="flex flex-col gap-4">
      <Alert variant="info">
        <AlertDescription>
          Description only — icon should align with the first line of this
          description, not float above it.
        </AlertDescription>
      </Alert>

      <Alert variant="info">
        <AlertTitle>Title and description</AlertTitle>
        <AlertDescription>Icon aligns with the title line.</AlertDescription>
      </Alert>

      <Alert variant="info">
        <AlertDescription>
          Multi-line description with no title. The icon should sit on the first
          line — even when the body wraps onto several lines because the alert
          is narrow, the icon stays anchored to the top of the first line of
          text and does not drift downward.
        </AlertDescription>
      </Alert>

      <Alert variant="info">
        <AlertDescription>
          Longer description-only content keeps the icon aligned with this first
          line.
        </AlertDescription>
      </Alert>
    </div>
  ),
};

export const AccessibilityDemo: Story = {
  name: 'Accessibility Features',
  parameters: {
    docs: {
      description: {
        story:
          'Live-region semantics are derived from the variant. Destructive alerts use `role="alert"` (implicit `aria-live="assertive"` + `aria-atomic="true"`) and interrupt the screen reader immediately. Every other variant uses `role="status"` (implicit `aria-live="polite"`), which waits for the user to be idle. A visually-hidden context prefix (e.g. "Error:", "Warning:") is announced before the content so screen-reader users get the variant meaning that sighted users get from colour + icon. The icon itself is `aria-hidden` so it isn\'t re-announced.',
      },
    },
  },
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg border p-4">
        <Heading level="h3" margin="none" className="mb-2 text-base">
          Live-region semantics by variant
        </Heading>
        <UnorderedList className="space-y-1 text-sm">
          <li>
            <strong>destructive</strong> → <code>{'role="alert"'}</code>{' '}
            (implicit <code>aria-live=&quot;assertive&quot;</code>) — interrupts
            the user immediately for errors that need attention now
          </li>
          <li>
            <strong>info / success / warning / default</strong> →{' '}
            <code>{'role="status"'}</code> (implicit{' '}
            <code>aria-live=&quot;polite&quot;</code>) — announced when the
            screen reader is idle
          </li>
          <li>
            A visually-hidden{' '}
            <code>
              &lt;span className=&quot;sr-only&quot;&gt;Error:&lt;/span&gt;
            </code>{' '}
            prefix is rendered before the content so screen-reader users hear
            the variant&apos;s meaning (no <code>aria-label</code> override,
            which would have masked the visible content)
          </li>
          <li>
            <code>{'aria-hidden="true"'}</code> on the icon prevents redundant
            announcements
          </li>
          <li>
            <code>aria-live</code> and <code>aria-atomic</code> are <em>not</em>{' '}
            set explicitly — the role implies them, and setting both can confuse
            some screen readers
          </li>
        </UnorderedList>
      </div>

      <Alert variant="destructive">
        <AlertTitle>Critical error</AlertTitle>
        <AlertDescription>
          Announced as &ldquo;Error: Critical error. …&rdquo; immediately,
          interrupting whatever the screen reader was reading.
        </AlertDescription>
      </Alert>

      <Alert variant="warning">
        <AlertTitle>Heads up</AlertTitle>
        <AlertDescription>
          Announced as &ldquo;Warning: Heads up. …&rdquo; when the user pauses.
        </AlertDescription>
      </Alert>

      <Alert variant="info">
        <AlertTitle>Informational</AlertTitle>
        <AlertDescription>
          Announced as &ldquo;Information: Informational. …&rdquo; politely.
        </AlertDescription>
      </Alert>

      <Alert variant="success">
        <AlertTitle>All done</AlertTitle>
        <AlertDescription>
          Announced as &ldquo;Success: All done. …&rdquo; politely.
        </AlertDescription>
      </Alert>
    </div>
  ),
};
