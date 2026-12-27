import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, fn, mocked, screen, userEvent, waitFor } from 'storybook/test';

import {
  createBlankProtocol,
  createProtocolFromTemplate,
} from '~/actions/createProtocol';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import NewProtocolDialog from './NewProtocolDialog';
import { storyParameters } from './testing/storyParameters';

const meta = {
  title: 'Dashboard/Protocols/New protocol dialog',
  component: NewProtocolDialog,
  decorators: [withFrescoLocale],
  parameters: storyParameters,
  globals: { viewport: { value: 'wide' } },
  args: { open: true, onOpenChange: fn(), onCreated: fn() },
  beforeEach: () => {
    mocked(createBlankProtocol).mockResolvedValue({
      status: 'created',
      lineageId: 'new',
      name: 'Friendship study',
    });
    mocked(createProtocolFromTemplate).mockResolvedValue({
      status: 'created',
      lineageId: 'new',
      name: 'Risk Networks',
    });
  },
} satisfies Meta<typeof NewProtocolDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const findName = () =>
  screen.findByRole('textbox', { name: /name/i }, { timeout: 10_000 });

export const BlankProtocol: Story = {
  play: async ({ args }) => {
    await userEvent.type(await findName(), 'Friendship study');
    await userEvent.click(screen.getByRole('button', { name: /^Create/ }));
    await waitFor(() => expect(args.onCreated).toHaveBeenCalledWith('new'));
  },
};

export const FromATemplate: Story = {
  args: { template: { id: 'risk', name: 'Risk Networks' } },
  play: async () => {
    await expect(await findName()).toHaveValue('Risk Networks');
  },
};

const closeWithInput: Story['play'] = async ({ args }) => {
  await userEvent.type(await findName(), 'Friendship study');
  await userEvent.keyboard('{Escape}');
  const question = await screen.findByRole('dialog', {
    name: 'Leave without creating the protocol?',
  });
  await waitFor(() => expect(question).toBeVisible());
  await expect(args.onOpenChange).not.toHaveBeenCalled();
};

/** Closing the dialog would lose the name that was typed. */
export const BeforeInputIsLost: Story = { play: closeWithInput };

export const BeforeInputIsLostOnAPhone: Story = {
  globals: { viewport: { value: 'phone' } },
  play: closeWithInput,
};
