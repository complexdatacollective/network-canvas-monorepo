import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor } from 'storybook/test';

import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import MigrationDialog from './MigrationDialog.tsx';

const meta = {
  title: 'Protocol file/MigrationDialog',
  component: MigrationDialog,
  args: {
    open: true,
    onOpenChange: () => undefined,
    title: 'Upgrade this protocol?',
    introduction: (
      <Paragraph>
        This protocol was made for an earlier version of Network Canvas. The
        original stays as it is, and a copy is upgraded.
      </Paragraph>
    ),
    changes: [
      {
        version: 8,
        notes:
          '- Amplify node and edge types.\n- Remove options from boolean variables.',
      },
      {
        version: 9,
        notes: '- Protocols can be written in more than one language.',
      },
    ],
    confirmLabel: 'Upgrade a copy',
    onConfirm: () => Promise.resolve(),
  },
  play: async () => {
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog).toBeVisible());
  },
} satisfies Meta<typeof MigrationDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The application can ask for what it needs to make the upgrade. */
export const WithField: Story = {
  args: {
    children: (
      <Field
        name="copyName"
        label="Name of the copy"
        component={InputField}
        initialValue="Support networks (copy)"
      />
    ),
  },
};

/** While the copy is upgraded, nothing in the dialog closes it. */
export const Upgrading: Story = {
  args: { onConfirm: () => new Promise(() => undefined) },
  play: async () => {
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog).toBeVisible());
    await expect(screen.getByRole('button', { name: 'Close' })).toBeVisible();
    await userEvent.click(
      screen.getByRole('button', { name: 'Upgrade a copy' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Close' }),
      ).not.toBeInTheDocument(),
    );
    await expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  },
};
