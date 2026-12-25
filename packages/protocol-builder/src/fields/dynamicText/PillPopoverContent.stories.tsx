import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import { Popover } from '@codaco/fresco-ui/Popover';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import {
  PillPopoverContent,
  PillPopoverHeading,
} from './PillPopoverContent.tsx';

/**
 * A pill that opens a popover of `paragraphs` paragraphs under a heading, as
 * the popovers of a Label, a dynamic attribute and a function do.
 */
function PillWithPopover({ paragraphs }: Readonly<{ paragraphs: number }>) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <div className="p-8">
      <Button ref={setAnchor} onClick={() => setOpen(true)}>
        Pill
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PillPopoverContent
          anchor={anchor}
          aria-labelledby="pill-popover-heading"
          className="w-[min(32rem,90vw)]"
        >
          <PillPopoverHeading>
            <Heading id="pill-popover-heading" level="h4" margin="none">
              Settings of the pill
            </Heading>
          </PillPopoverHeading>
          {Array.from({ length: paragraphs }, (_, index) => (
            <Paragraph key={index}>
              Paragraph {index + 1} of what the popover contains.
            </Paragraph>
          ))}
          <Button onClick={() => setOpen(false)}>Done</Button>
        </PillPopoverContent>
      </Popover>
    </div>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Pill popover content',
  component: PillWithPopover,
  parameters: {
    docs: {
      description: {
        component:
          'The content of a popover opened from a pill in text: a label, a dynamic attribute, a function or conditional text. It opens below the pill, or above it where that leaves more of it in sight, and is never taller than the room on its side: what does not fit scrolls within it, under its heading, which stays in sight. Tab moves round its own controls.',
      },
    },
  },
  args: { paragraphs: 3 },
  tags: ['autodocs'],
} satisfies Meta<typeof PillWithPopover>;

export default meta;
type Story = StoryObj<typeof meta>;

const openPopover = async (canvasElement: HTMLElement) => {
  await userEvent.click(
    within(canvasElement).getByRole('button', { name: 'Pill' }),
  );
  return within(canvasElement.ownerDocument.body).findByRole('dialog', {
    name: 'Settings of the pill',
  });
};

/** The heading is drawn above what scrolls, and Tab stays inside. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openPopover(canvasElement);
    const heading = within(dialog).getByRole('heading', {
      name: 'Settings of the pill',
    });
    await expect(heading.closest('[data-pill-popover-heading]')).not.toBeNull();

    const done = within(dialog).getByRole('button', { name: 'Done' });
    done.focus();
    await userEvent.tab();
    await expect(dialog.contains(document.activeElement)).toBe(true);
    await userEvent.click(done);
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  },
};

/**
 * Content taller than the window scrolls within the popover, whose heading
 * stays in sight.
 */
export const TallContent: Story = {
  args: { paragraphs: 60 },
  play: async ({ canvasElement }) => {
    const dialog = await openPopover(canvasElement);
    await waitFor(() =>
      expect(dialog.getBoundingClientRect().height).toBeLessThanOrEqual(
        window.innerHeight,
      ),
    );
    const heading = within(dialog).getByRole('heading', {
      name: 'Settings of the pill',
    });
    const done = within(dialog).getByRole('button', { name: 'Done' });
    done.scrollIntoView();
    await waitFor(() => expect(done).toBeVisible());
    const top = dialog.getBoundingClientRect().top;
    await expect(heading.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      top,
    );
  },
};
