import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import MoreButton from './MoreButton.tsx';

const LABEL = 'More actions for “Consent Form”';

const meta = {
  title: 'Stages map/MoreButton',
  component: MoreButton,
  args: {
    ariaLabel: LABEL,
    isTabStop: true,
    isShown: true,
    onOpen: fn(),
    className: 'text-text hover:bg-text/10 inset-e-1.5 top-1.5',
  },
  argTypes: {
    isShown: {
      control: 'boolean',
      description:
        'Whether the button is visible while its item has neither the pointer nor the focus',
    },
    isTabStop: { control: 'boolean' },
    className: { control: false },
    style: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="p-10">
        <div className="group/item bg-surface relative h-24 w-60 rounded-[16px]">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof MoreButton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Point at the card to see how the button appears while it is hidden. */
export const Default: Story = {
  play: async ({ canvasElement, args: { ariaLabel, onOpen } }) => {
    const button = within(canvasElement).getByRole('button', {
      name: ariaLabel,
    });
    await userEvent.click(button);
    await expect(onOpen).toHaveBeenCalledOnce();
    await expect(button).toBeVisible();
    button.blur();
  },
};
