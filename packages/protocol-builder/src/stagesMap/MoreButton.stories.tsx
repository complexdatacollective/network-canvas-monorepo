import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import MoreButton from './MoreButton.tsx';

const LABEL = 'More actions for “Consent Form”';

const meta = {
  title: 'Stages map/MoreButton',
  component: MoreButton,
  args: {
    label: LABEL,
    isTabStop: true,
    isShown: true,
    onOpen: fn(),
    className: 'text-text hover:bg-text/10 inset-e-1.5 top-1.5',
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

export const Default: Story = {
  play: async ({ canvasElement, args: { onOpen } }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: LABEL }),
    );
    await expect(onOpen).toHaveBeenCalledOnce();
  },
};

/** It is hidden until its item has the pointer or the focus. */
export const ShownWithTheFocus: Story = {
  args: { isShown: false },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: LABEL });
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await expect(button).toBeVisible();
  },
};
