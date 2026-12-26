import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor } from 'storybook/test';

import NewProtocolDialog from './NewProtocolDialog.tsx';

const openDialog = async () => {
  const dialog = await screen.findByRole('dialog');
  await waitFor(() => expect(dialog).toBeVisible());
};

const meta = {
  title: 'Protocol file/NewProtocolDialog',
  component: NewProtocolDialog,
  args: {
    open: true,
    onOpenChange: () => undefined,
    onCreate: () => Promise.resolve(),
  },
  play: openDialog,
} satisfies Meta<typeof NewProtocolDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

/** A blank protocol: the researcher chooses its name and its languages. */
export const BlankProtocol: Story = {};

/** A template has its languages already, and proposes a name. */
export const FromTemplate: Story = {
  args: {
    title: 'Create a protocol from “Support networks”',
    initialName: 'Support networks',
    chooseLanguages: false,
  },
};

/** The protocol could not be created. The dialog keeps what was typed. */
export const NotCreated: Story = {
  args: {
    initialName: 'Support networks',
    onCreate: () => Promise.reject(new Error('offline')),
  },
  play: async () => {
    await openDialog();
    await userEvent.click(
      screen.getByRole('button', { name: 'Create Protocol' }),
    );
    await expect(await screen.findByRole('alert')).toBeVisible();
    await expect(
      screen.getByRole('textbox', { name: /Protocol Name/ }),
    ).toHaveValue('Support networks');
  },
};
