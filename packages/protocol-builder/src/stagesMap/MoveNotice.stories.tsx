import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { MoveNotice } from './MovingStage.tsx';

const meta = {
  title: 'Stages map/MoveNotice',
  component: MoveNotice,
  args: {
    name: 'Consent Form',
    onCancel: fn(),
    className: 'absolute top-4',
  },
  decorators: [
    (Story) => (
      <div className="relative h-48">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MoveNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args: { onCancel } }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Cancel' }),
    );
    await expect(onCancel).toHaveBeenCalledOnce();
  },
};
