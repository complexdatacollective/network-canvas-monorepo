import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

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

/** An app draws its own page around the preview, and says how to go on. */
export const EndedInAnApp: Story = {
  args: {
    ended: (
      <Paragraph className="p-8">Open it again from the protocol.</Paragraph>
    ),
    renderPage: ({ content, restart }) => (
      <main className="flex h-dvh flex-col">
        {restart && <Button onClick={restart}>Start again</Button>}
        {content}
      </main>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByText('Open it again from the protocol.'),
    ).toBeVisible();
    await expect(canvas.queryByRole('button')).not.toBeInTheDocument();
  },
};
