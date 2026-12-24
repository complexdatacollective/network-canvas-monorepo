import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { PreviewSession } from './PreviewSession.tsx';

const meta = {
  title: 'Preview/PreviewSession',
  component: PreviewSession,
  args: {
    readBlob: () => Promise.resolve(null),
    appName: 'Example app',
    reportError: () => undefined,
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The page of the preview window. It asks the page that opened it for the protocol, and runs the interview.',
      },
    },
  },
} satisfies Meta<typeof PreviewSession>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The page that opened the preview has gone, as after a restart. */
export const Ended: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole('heading', {
        name: 'This preview has ended',
      }),
    ).toBeVisible();
  },
};
