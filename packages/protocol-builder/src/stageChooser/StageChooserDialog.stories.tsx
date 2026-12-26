import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, screen, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';

import StageChooserDialog from './StageChooserDialog.tsx';

const meta = {
  title: 'Stage chooser/Stage chooser dialog',
  component: StageChooserDialog,
  parameters: { layout: 'fullscreen' },
  args: { open: true, onOpenChange: fn(), onChoose: fn() },
  render: function Render({ open: openAtFirst, onOpenChange, onChoose }) {
    const [open, setOpen] = useState(openAtFirst);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Add new stage</Button>
        <StageChooserDialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            onOpenChange(next);
          }}
          onChoose={onChoose}
        />
      </>
    );
  },
} satisfies Meta<typeof StageChooserDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const AllInterfaces: Story = {
  play: async () => {
    const dialog = await screen.findByRole('dialog', {
      name: 'Select an Interface Type',
    });
    await expect(
      within(dialog).getByRole('button', { name: 'Finish Screen' }),
    ).toBeInTheDocument();
  },
};

/** A search highlights its first result, and the Enter key chooses it. */
export const ChosenWithTheKeyboard: Story = {
  play: async ({ args, userEvent }) => {
    const dialog = await screen.findByRole('dialog', {
      name: 'Select an Interface Type',
    });
    await userEvent.type(
      within(dialog).getByRole('searchbox', { name: 'Search interfaces' }),
      'sociogram{Enter}',
    );
    await expect(args.onChoose).toHaveBeenCalledWith('Sociogram');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  },
};

/** Nothing matches, and the filters can be cleared. */
export const NoResults: Story = {
  play: async ({ userEvent }) => {
    const dialog = await screen.findByRole('dialog', {
      name: 'Select an Interface Type',
    });
    await userEvent.type(
      within(dialog).getByRole('searchbox', { name: 'Search interfaces' }),
      'nothing has this name',
    );
    await expect(
      await within(dialog).findByRole('button', {
        name: 'Clear search and filter',
      }),
    ).toBeVisible();
  },
};
