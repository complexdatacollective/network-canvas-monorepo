import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, fn, mocked, screen, userEvent, waitFor } from 'storybook/test';

import { resolveInterviewIds } from '~/actions/interviews';
import { deleteProtocols, getDeletionSummary } from '~/actions/protocols';
import { ExportProgressProvider } from '~/components/ExportProgressProvider';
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
  decorators: [
    (Story) => (
      <ExportProgressProvider>
        <Story />
      </ExportProgressProvider>
    ),
    withFrescoLocale,
  ],
  parameters: storyParameters,
  globals: { viewport: { value: 'wide' } },
  args: {
    open: true,
    onClose: fn(),
    protocols: [{ lineageId: 'transnational', name: 'Transnational Networks' }],
  },
  beforeEach: () => {
    mocked(getDeletionSummary).mockResolvedValue([summary]);
    mocked(deleteProtocols).mockResolvedValue({ status: 'deleted' });
    mocked(resolveInterviewIds).mockResolvedValue({
      error: null,
      ids: ['one', 'two'],
    });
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
  args: { protocols: [{ lineageId: 'isolation', name: 'Social Connection' }] },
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

const several: DeletionSummary[] = [
  summary,
  {
    lineageId: 'health',
    name: 'Health Study 2024',
    versions: [version(1, 126, 23)],
    editor: null,
    hasUnpublishedChanges: false,
    draftSequence: null,
  },
];

export const SeveralProtocols: Story = {
  args: { protocols: several },
  beforeEach: () => {
    mocked(getDeletionSummary).mockResolvedValue(several);
  },
  play: async ({ args }) => {
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Delete 2 protocols and 167 interviews',
      }),
    );
    await waitFor(() => expect(args.onClose).toHaveBeenCalledWith(true));
  },
};

export const SeveralProtocolsOnAPhone: Story = {
  ...SeveralProtocols,
  globals: { viewport: { value: 'phone' } },
};

/** The options of the export open over the dialog, which stays open. */
export const ExportFirst: Story = {
  play: async () => {
    const button = await screen.findByRole('button', { name: 'Export' });
    await userEvent.click(button);
    const options = await screen.findByRole('dialog', {
      name: 'Confirm File Export Options',
    });
    await waitFor(() => expect(options).toBeVisible());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(options).not.toBeInTheDocument());
    await expect(
      screen.getByRole('dialog', { name: 'Delete Transnational Networks?' }),
    ).toBeVisible();
    await waitFor(() => expect(button).toHaveFocus());
  },
};

export const Exporting: Story = {
  beforeEach: () => {
    const fetch = window.fetch.bind(window);
    window.fetch = (input, init) =>
      input === '/api/export-interviews/batch'
        ? new Promise(() => undefined)
        : fetch(input, init);
    return () => {
      window.fetch = fetch;
    };
  },
  play: async () => {
    await userEvent.click(
      await screen.findByRole('button', { name: 'Export' }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Start export process' }),
    );
    await expect(
      await screen.findByText(/^The export is in progress/),
    ).toBeVisible();
    await expect(
      screen.getByRole('button', { name: /^Delete protocol/ }),
    ).toBeDisabled();
  },
};

/** Another person deleted the protocol after the list was opened. */
export const AlreadyDeleted: Story = {
  beforeEach: () => {
    mocked(getDeletionSummary).mockResolvedValue([]);
  },
  play: async () => {
    await expect(
      await screen.findByText('The protocol was already deleted'),
    ).toBeVisible();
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
