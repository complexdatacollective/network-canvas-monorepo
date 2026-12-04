import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { RemoveFromWordingButton } from './RemoveFromWordingButton.tsx';

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Remove from this wording',
  component: RemoveFromWordingButton,
  parameters: {
    docs: {
      description: {
        component:
          'The button at the foot of the popover that a pill in text opens: a node’s label, a dynamic attribute or a function. It takes the pill out of the text and deletes nothing else, so it is a plain button with an X rather than a destructive one.',
      },
    },
  },
  args: { onRemove: fn() },
  tags: ['autodocs'],
} satisfies Meta<typeof RemoveFromWordingButton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Pressing it asks for the pill to be taken out of the text. */
export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button', {
      name: 'Remove from this wording',
    });
    await expect(button).not.toHaveAttribute('data-block-button', 'delete');
    await userEvent.click(button);
    await expect(args.onRemove).toHaveBeenCalledOnce();
  },
};
