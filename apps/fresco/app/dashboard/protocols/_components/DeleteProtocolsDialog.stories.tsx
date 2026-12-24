import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, fn, mocked, screen, userEvent, waitFor } from 'storybook/test';

import { deleteProtocols, getDeletionSummary } from '~/actions/protocols';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';
import type { DeletionSummary } from '~/lib/protocol/deletionSummary';

import { DeleteProtocolsDialog } from './DeleteProtocolsDialog';
import { storyParameters } from './testing/storyParameters';

const version = (
  versionNumber: number,
  interviews: number,
  notExported = 0,
  inProgress = 0,
) => ({
  id: `row-${versionNumber}`,
  versionNumber,
  interviews,
  notExported,
  inProgress,
});

const summary: DeletionSummary = {
  lineageId: 'transnational',
  name: 'Transnational Networks',
  versions: [version(3, 9, 5, 4), version(2, 20), version(1, 12)],
  editor: { username: 'Ana Ruiz Ortega', isYou: false },
  hasUnpublishedChanges: true,
  draftSequence: '3',
};

const meta = {
  title: 'Dashboard/Protocols/Delete protocol dialog',
  component: DeleteProtocolsDialog,
  decorators: [withFrescoLocale],
  parameters: storyParameters,
  globals: { viewport: { value: 'wide' } },
  args: {
    open: true,
    onClose: fn(),
    protocol: { lineageId: 'transnational', name: 'Transnational Networks' },
  },
  beforeEach: () => {
    mocked(getDeletionSummary).mockResolvedValue([summary]);
    mocked(deleteProtocols).mockResolvedValue({ status: 'deleted' });
  },
} satisfies Meta<typeof DeleteProtocolsDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithInterviews: Story = {
  play: async ({ args }) => {
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Delete protocol and 41 interviews',
      }),
    );
    await waitFor(() => expect(args.onClose).toHaveBeenCalledWith(true));
  },
};

export const OnAPhone: Story = {
  globals: { viewport: { value: 'phone' } },
  play: async () => {
    await expect(await screen.findByText('Unpublished changes')).toBeVisible();
  },
};

export const NeverPublished: Story = {
  args: { protocol: { lineageId: 'isolation', name: 'Social Connection' } },
  beforeEach: () => {
    mocked(getDeletionSummary).mockResolvedValue([
      { ...summary, versions: [], editor: null },
    ]);
  },
  play: async () => {
    await expect(await screen.findByText('Unpublished changes')).toBeVisible();
    await expect(
      screen.getByRole('button', { name: 'Delete protocol' }),
    ).toBeEnabled();
  },
};

/** Until Fresco knows what would be deleted, nothing can be deleted. */
export const Loading: Story = {
  beforeEach: () => {
    mocked(getDeletionSummary).mockReturnValue(new Promise(() => undefined));
  },
  play: async () => {
    await expect(
      await screen.findByRole('button', { name: 'Delete protocol' }),
    ).toBeDisabled();
  },
};

/** Someone started an interview while the dialog was open. */
export const ChangedInTheMeantime: Story = {
  beforeEach: () => {
    mocked(deleteProtocols).mockResolvedValue({ status: 'changed' });
  },
  play: async ({ args }) => {
    await userEvent.click(
      await screen.findByRole('button', { name: /41 interviews/ }),
    );
    await expect(await screen.findByText('Nothing was deleted')).toBeVisible();
    await expect(args.onClose).not.toHaveBeenCalled();
  },
};
