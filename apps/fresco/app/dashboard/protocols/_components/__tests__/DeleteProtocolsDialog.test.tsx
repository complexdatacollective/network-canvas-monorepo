import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import type * as Actions from '~/actions/protocols';
import { DeleteProtocolsDialog } from '~/app/dashboard/protocols/_components/DeleteProtocolsDialog';
import { frescoLocales } from '~/i18n/locales';
import type { DeletionSummary } from '~/lib/protocol/deletionSummary';
import { frescoCatalogSource } from '~/src/locales/catalogs';

const { deleteProtocols, getDeletionSummary } = vi.hoisted(() => ({
  deleteProtocols: vi.fn<typeof Actions.deleteProtocols>(),
  getDeletionSummary: vi.fn<typeof Actions.getDeletionSummary>(),
}));
vi.mock('~/actions/protocols', () => ({ deleteProtocols, getDeletionSummary }));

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
  const onClose = vi.fn();
  // A new object each time, as after a refresh of the page.
  const dialog = () => (
    <AppI18nProvider
      locale="en"
      locales={frescoLocales}
      messages={frescoCatalogSource.peek('en')}
    >
      <DeleteProtocolsDialog
        open
        onClose={onClose}
        protocol={{ lineageId: 'protocol-1', name: 'My Protocol' }}
      />
    </AppI18nProvider>
  );
  const { rerender } = render(dialog());
  return { onClose, refresh: () => rerender(dialog()) };
};

const confirmButton = () =>
  screen.findByRole('button', { name: /^Delete protocol/ });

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
    const { onClose } = renderDialog();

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
    expect(onClose).not.toHaveBeenCalled();

    deletion.resolve({ status: 'deleted' });
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(deleteProtocols).toHaveBeenCalledWith({
      lineageIds: ['protocol-1'],
      expected: [summary(0)],
    });
  });

  it('says what is deleted with every version and with the draft', async () => {
    getDeletionSummary.mockResolvedValue([
      {
        ...summary(0),
        versions: [
          {
            id: 'protocol-3',
            versionNumber: 3,
            interviews: 9,
            notExported: 5,
            inProgress: 4,
          },
          {
            id: 'protocol-1',
            versionNumber: 1,
            interviews: 32,
            notExported: 0,
            inProgress: 0,
          },
        ],
        editor: { username: 'Ana Ruiz Ortega', isYou: false },
        hasUnpublishedChanges: true,
        draftSequence: '12',
      },
    ]);
    renderDialog();

    const [draft, third, first, ...others] =
      await screen.findAllByRole('listitem');
    expect(others).toEqual([]);
    expect(draft).toHaveTextContent('Unpublished changes');
    expect(draft).toHaveTextContent('Ana Ruiz Ortega is editing');
    expect(third).toHaveTextContent('9 interviews');
    expect(third).toHaveTextContent('5 not exported, 4 in progress');
    expect(first).toHaveTextContent('32 interviews');
    expect(first).toHaveTextContent('All exported');
    expect(
      screen.getByText('5 interviews have not been exported.'),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Delete protocol and 41 interviews' }),
    ).toBeEnabled();
  });

  it('cannot delete before it knows what would be deleted', async () => {
    const loading = Promise.withResolvers<DeletionSummary[]>();
    getDeletionSummary.mockReturnValue(loading.promise);
    renderDialog();
    expect(await confirmButton()).toBeDisabled();

    loading.resolve([summary(2, 1)]);
    expect(
      await screen.findByText('1 interview has not been exported.'),
    ).toBeVisible();
    expect(await confirmButton()).toBeEnabled();
    expect(getDeletionSummary.mock.calls).toEqual([[['protocol-1']]]);
  });

  it('stays open with the new information when something changed', async () => {
    deleteProtocols.mockResolvedValueOnce({ status: 'changed' });
    const { onClose } = renderDialog();
    await waitFor(async () => expect(await confirmButton()).toBeEnabled());
    expect(screen.queryByText(/not been exported/)).not.toBeInTheDocument();
    getDeletionSummary.mockResolvedValue([summary(1)]);

    await confirm();

    expect(await screen.findByText('Nothing was deleted')).toBeVisible();
    expect(screen.getByText(/not been exported/)).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();

    deleteProtocols.mockResolvedValueOnce({ status: 'deleted' });
    await confirm();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(deleteProtocols).toHaveBeenLastCalledWith({
      lineageIds: ['protocol-1'],
      expected: [summary(1)],
    });
  });

  it('stays open when the deletion failed', async () => {
    deleteProtocols.mockResolvedValue({ status: 'failed', error: 'Failed' });
    const { onClose, refresh } = renderDialog();
    await confirm();
    expect(await screen.findByText('An error occurred')).toBeVisible();
    refresh();
    expect(screen.getByText('An error occurred')).toBeVisible();
    expect(await confirmButton()).toBeEnabled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('cannot delete when it could not find out what would be deleted', async () => {
    getDeletionSummary.mockRejectedValue(new Error('down'));
    renderDialog();
    expect(
      await screen.findByText('The protocol cannot be deleted now'),
    ).toBeVisible();
    expect(await confirmButton()).toBeDisabled();
  });
});
