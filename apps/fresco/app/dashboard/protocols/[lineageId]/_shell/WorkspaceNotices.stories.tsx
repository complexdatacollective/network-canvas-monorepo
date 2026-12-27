import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { expect, waitFor } from 'storybook/test';

import InputField from '@codaco/fresco-ui/form/fields/InputField';
import { createValue } from '@codaco/protocol-builder/host/createValue';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import { NavigationBar } from '../../../_components/NavigationBar';
import WorkspaceNotices from './WorkspaceNotices';

const signedOut = createValue(false);
const lost = createValue(false);

const Example = () => {
  const [notes, setNotes] = useState<string | undefined>('');
  return (
    <div data-testid="dashboard-layout" className="h-dvh">
      <NavigationBar />
      <WorkspaceNotices
        signedOut={signedOut.readable}
        lost={{ ...lost.readable, dismiss: () => lost.set(false) }}
      />
      <div className="mt-60 px-8">
        <InputField aria-label="Notes" value={notes} onChange={setNotes} />
      </div>
    </div>
  );
};

const meta = {
  title: 'Dashboard/Protocol editor/Notices',
  component: Example,
  decorators: [withFrescoLocale],
  parameters: { layout: 'fullscreen', nextjs: { appDirectory: true } },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The message stays until the person has signed in again in another tab. */
export const SignedOut: Story = {
  beforeEach: () => {
    signedOut.set(true);
    lost.set(false);
  },
  play: async ({ canvas, userEvent, step }) => {
    const notes = canvas.getByRole('textbox', { name: 'Notes' });
    await userEvent.type(notes, 'Not saved');
    const link = await canvas.findByRole('link', { name: /Sign in again/ });
    await expect(link).toHaveAttribute('href', '/signin');
    await expect(link).toHaveAttribute('target', '_blank');

    await step('sign in in the other tab', async () => {
      signedOut.set(false);
      await waitFor(() =>
        expect(canvas.queryByText('You are signed out')).toBeNull(),
      );
      await expect(notes).toHaveValue('Not saved');
      signedOut.set(true);
      await canvas.findByText('You are signed out');
    });
  },
};

/** A change got no answer, and then the person lost the right to edit. */
export const ChangeLost: Story = {
  beforeEach: () => {
    signedOut.set(false);
    lost.set(true);
  },
  play: async ({ canvas, userEvent, step }) => {
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'Your last changes may not be saved',
    );
    await step('close the message, and lose another change', async () => {
      await userEvent.click(
        canvas.getByRole('button', { name: 'Close this message' }),
      );
      await waitFor(() => expect(canvas.queryByRole('alert')).toBeNull());
      lost.set(true);
      await canvas.findByRole('alert');
    });
  },
};

export const SignedOutWithChangeLost: Story = {
  beforeEach: () => {
    signedOut.set(true);
    lost.set(true);
  },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getAllByRole('alert')).toHaveLength(2));
  },
};
