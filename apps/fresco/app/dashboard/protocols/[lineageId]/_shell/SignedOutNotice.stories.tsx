import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { expect, waitFor } from 'storybook/test';

import InputField from '@codaco/fresco-ui/form/fields/InputField';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';
import { createValue } from '~/lib/protocol-editing/createValue';

import TopBar from '../../../_components/navigation/TopBar';
import SignedOutNotice from './SignedOutNotice';

const signedOut = createValue(true);

const Example = () => {
  const [notes, setNotes] = useState<string | undefined>('');
  return (
    <div data-testid="dashboard-layout" className="h-dvh">
      <TopBar />
      <SignedOutNotice signedOut={signedOut.readable} />
      <div className="mt-60 px-8">
        <InputField aria-label="Notes" value={notes} onChange={setNotes} />
      </div>
    </div>
  );
};

const meta = {
  title: 'Dashboard/Protocol editor/Signed out',
  component: Example,
  decorators: [withFrescoLocale],
  parameters: { layout: 'fullscreen', nextjs: { appDirectory: true } },
  beforeEach: () => signedOut.set(true),
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The message stays until the person has signed in again in another tab. */
export const SignedOut: Story = {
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
