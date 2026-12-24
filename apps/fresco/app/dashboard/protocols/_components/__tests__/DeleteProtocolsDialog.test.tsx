import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import type * as Actions from '~/actions/protocols';
import type { ProtocolWithInterviews } from '~/app/dashboard/_components/ProtocolsTable/ProtocolsTableClient';
import { DeleteProtocolsDialog } from '~/app/dashboard/protocols/_components/DeleteProtocolsDialog';
import { frescoLocales } from '~/i18n/locales';
import type { DeletionSummary } from '~/lib/protocol/deletionSummary';
import { frescoCatalogSource } from '~/src/locales/catalogs';

const { deleteProtocols, getDeletionSummary } = vi.hoisted(() => ({
  deleteProtocols: vi.fn<typeof Actions.deleteProtocols>(),
  getDeletionSummary: vi.fn<typeof Actions.getDeletionSummary>(),
}));
vi.mock('~/actions/protocols', () => ({ deleteProtocols, getDeletionSummary }));

const protocol: ProtocolWithInterviews = {
  id: 'protocol-1',
  liveVersionId: 'protocol-1',
  versionNumber: 1,
  name: 'My Protocol.netcanvas',
  schemaVersion: 9,
  description: null,
  importedAt: new Date(0),
  lastModified: new Date(0),
  originalFileUrl: null,
  interviews: [],
  versions: [
    {
      id: 'protocol-2',
      versionNumber: 2,
      hash: 'hash-2',
      name: 'My Protocol',
      schemaVersion: 9,
      importedAt: new Date(0),
      publishedAt: new Date(0),
      interviews: [],
    },
    {
      id: 'protocol-1',
      versionNumber: 1,
      hash: 'hash-1',
      name: 'My Protocol.netcanvas',
      schemaVersion: 9,
      importedAt: new Date(0),
      publishedAt: null,
      interviews: [],
    },
  ],
};

const summary = (
  interviews: number,
  notExported = interviews,
): DeletionSummary => ({
  lineageId: 'protocol-1',
  name: 'My Protocol',
  versions: [
    {
      id: 'protocol-2',
      versionNumber: 2,
      interviews,
      notExported,
      inProgress: 0,
    },
  ],
  editor: null,
  hasUnpublishedChanges: false,
  draftSequence: null,
});

const renderDialog = () => {
  const setOpen = vi.fn();
  // A new list each time, as after a refresh of the page.
  const dialog = () => (
    <AppI18nProvider
      locale="en"
      locales={frescoLocales}
      messages={frescoCatalogSource.peek('en')}
    >
      <DeleteProtocolsDialog
        open
        setOpen={setOpen}
        protocolsToDelete={[protocol]}
      />
    </AppI18nProvider>
  );
  const { rerender } = render(dialog());
  return { setOpen, refresh: () => rerender(dialog()) };
};

const confirmButton = () =>
  screen.findByRole('button', { name: 'Permanently Delete' });

const confirm = async () => {
  const button = await confirmButton();
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
};

describe('DeleteProtocolsDialog', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getDeletionSummary.mockResolvedValue([summary(0)]);
  });

  it('cannot be cancelled or dismissed while the deletion runs', async () => {
    const deletion = Promise.withResolvers<{ status: 'deleted' }>();
    deleteProtocols.mockReturnValue(deletion.promise);
    const { setOpen } = renderDialog();

    const dialog = await screen.findByRole('dialog');
    await confirm();

    expect(
      await screen.findByRole('button', { name: 'Deleting…' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(setOpen).not.toHaveBeenCalled();

    deletion.resolve({ status: 'deleted' });
    await waitFor(() => expect(setOpen).toHaveBeenCalledWith(false));
    expect(deleteProtocols).toHaveBeenCalledWith({
      lineageIds: ['protocol-1'],
      expected: [summary(0)],
    });
  });

  it('cannot delete before it knows what would be deleted', async () => {
    const loading = Promise.withResolvers<DeletionSummary[]>();
    getDeletionSummary.mockReturnValue(loading.promise);
    renderDialog();
    expect(await confirmButton()).toBeDisabled();

    loading.resolve([summary(2, 1)]);
    expect(await screen.findByText(/has not yet been/)).toBeVisible();
    expect(await confirmButton()).toBeEnabled();
    expect(getDeletionSummary.mock.calls).toEqual([[['protocol-1']]]);
  });

  it('stays open with the new information when something changed', async () => {
    deleteProtocols.mockResolvedValueOnce({ status: 'changed' });
    const { setOpen } = renderDialog();
    await waitFor(async () => expect(await confirmButton()).toBeEnabled());
    expect(screen.queryByText(/has not yet been/)).not.toBeInTheDocument();
    getDeletionSummary.mockResolvedValue([summary(1)]);

    await confirm();

    expect(await screen.findByText('Nothing was deleted')).toBeVisible();
    expect(screen.getByText(/has not yet been/)).toBeVisible();
    expect(setOpen).not.toHaveBeenCalled();

    deleteProtocols.mockResolvedValueOnce({ status: 'deleted' });
    await confirm();
    await waitFor(() => expect(setOpen).toHaveBeenCalledWith(false));
    expect(deleteProtocols).toHaveBeenLastCalledWith({
      lineageIds: ['protocol-1'],
      expected: [summary(1)],
    });
  });

  it('stays open when the deletion failed', async () => {
    deleteProtocols.mockResolvedValue({ status: 'failed', error: 'Failed' });
    const { setOpen, refresh } = renderDialog();
    await confirm();
    expect(await screen.findByText('An error occurred')).toBeVisible();
    refresh();
    expect(screen.getByText('An error occurred')).toBeVisible();
    expect(await confirmButton()).toBeEnabled();
    expect(setOpen).not.toHaveBeenCalled();
  });

  it('cannot delete when it could not find out what would be deleted', async () => {
    getDeletionSummary.mockRejectedValue(new Error('down'));
    renderDialog();
    expect(
      await screen.findByText('The protocols cannot be deleted now'),
    ).toBeVisible();
    expect(await confirmButton()).toBeDisabled();
  });
});
