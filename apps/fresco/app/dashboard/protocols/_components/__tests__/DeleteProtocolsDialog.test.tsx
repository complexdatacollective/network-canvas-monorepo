import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import type * as InterviewActions from '~/actions/interviews';
import type * as Actions from '~/actions/protocols';
import { DeleteProtocolsDialog } from '~/app/dashboard/protocols/_components/DeleteProtocolsDialog';
import { frescoLocales } from '~/i18n/locales';
import type { DeletionSummary } from '~/lib/protocol/deletionSummary';
import { frescoCatalogSource } from '~/src/locales/catalogs';

const {
  deleteProtocols,
  getDeletionSummary,
  resolveInterviewIds,
  startExport,
} = vi.hoisted(() => ({
  deleteProtocols: vi.fn<typeof Actions.deleteProtocols>(),
  getDeletionSummary: vi.fn<typeof Actions.getDeletionSummary>(),
  resolveInterviewIds: vi.fn<typeof InterviewActions.resolveInterviewIds>(),
  startExport: vi.fn<(ids: string[]) => Promise<void>>(),
}));
vi.mock('~/actions/protocols', () => ({ deleteProtocols, getDeletionSummary }));
vi.mock('~/actions/interviews', () => ({ resolveInterviewIds }));
vi.mock('~/components/ExportProgressProvider', () => ({
  useExportProgress: () => ({ startExport }),
}));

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

const mine = { lineageId: 'protocol-1', name: 'My Protocol' };
const other = { lineageId: 'other', name: 'Other Protocol' };

const renderDialog = (protocols = [mine]) => {
  const onClose = vi.fn();
  // A new object each time, as after a refresh of the page.
  const dialog = (open: boolean) => (
    <AppI18nProvider
      locale="en"
      locales={frescoLocales}
      messages={frescoCatalogSource.peek('en')}
    >
      <DeleteProtocolsDialog
        open={open}
        onClose={onClose}
        protocols={protocols.map((protocol) => ({ ...protocol }))}
      />
    </AppI18nProvider>
  );
  const { rerender } = render(dialog(true));
  return {
    onClose,
    refresh: () => rerender(dialog(true)),
    openAgain: () => {
      rerender(dialog(false));
      rerender(dialog(true));
    },
  };
};

const confirmButton = () =>
  screen.findByRole('button', { name: /^Delete (\d+ )?protocol/ });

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

  describe('when the interviews are found after the dialog has opened again', () => {
    const exportAndOpenAgain = async () => {
      getDeletionSummary.mockResolvedValue([summary(2)]);
      const answer =
        Promise.withResolvers<
          Awaited<ReturnType<typeof InterviewActions.resolveInterviewIds>>
        >();
      resolveInterviewIds.mockReturnValueOnce(answer.promise);
      const { openAgain } = renderDialog();
      fireEvent.click(await screen.findByRole('button', { name: /^Export/ }));
      openAgain();
      await screen.findByRole('button', { name: /^Export/ });
      return answer;
    };

    it('does not ask how to export them', async () => {
      const answer = await exportAndOpenAgain();
      await act(async () => {
        answer.resolve({ error: null, ids: ['one', 'two'] });
        await answer.promise;
      });
      expect(
        screen.queryByRole('dialog', { name: 'Confirm File Export Options' }),
      ).not.toBeInTheDocument();
    });

    it('does not say that they cannot be exported', async () => {
      const answer = await exportAndOpenAgain();
      await act(async () => {
        answer.reject(new Error('offline'));
        await answer.promise.catch(() => undefined);
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  it('no longer asks how to export after the dialog has opened again', async () => {
    getDeletionSummary.mockResolvedValue([summary(2)]);
    resolveInterviewIds.mockResolvedValue({ error: null, ids: ['one'] });
    const { openAgain } = renderDialog();
    fireEvent.click(await screen.findByRole('button', { name: /^Export/ }));
    const options = { name: 'Confirm File Export Options' };
    await screen.findByRole('dialog', options);
    openAgain();
    await screen.findByRole('button', { name: /^Export/ });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', options)).not.toBeInTheDocument(),
    );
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

  it('shows a draft without changes only while somebody edits it', async () => {
    const unchanged = { ...summary(0), draftSequence: '3' };
    getDeletionSummary.mockResolvedValue([
      unchanged,
      {
        ...unchanged,
        lineageId: 'other',
        name: 'Other Protocol',
        editor: { username: 'Ana Ruiz Ortega', isYou: false },
      },
    ]);
    renderDialog([mine, other]);

    const list = await screen.findByRole('list', { name: 'My Protocol' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(
      within(screen.getByRole('list', { name: 'Other Protocol' })).getByText(
        'No unpublished changes',
      ),
    ).toBeVisible();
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

  it('deletes several protocols in one step', async () => {
    const shown = [summary(2, 1), { ...summary(3, 0), ...other }];
    getDeletionSummary.mockResolvedValue(shown);
    deleteProtocols.mockResolvedValue({ status: 'deleted' });
    const { onClose, refresh } = renderDialog([mine, other]);

    expect(
      await screen.findByRole('dialog', { name: 'Delete 2 protocols?' }),
    ).toBeVisible();
    const lists = await screen.findAllByRole('list');
    expect(lists).toHaveLength(2);
    expect(screen.getByRole('list', { name: 'My Protocol' })).toHaveTextContent(
      '2 interviews',
    );
    expect(
      screen.getByRole('list', { name: 'Other Protocol' }),
    ).toHaveTextContent('3 interviews');
    expect(
      screen.getByText('1 interview has not been exported.'),
    ).toBeVisible();
    refresh();
    expect(getDeletionSummary.mock.calls).toEqual([[['protocol-1', 'other']]]);

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Delete 2 protocols and 5 interviews',
      }),
    );
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    expect(deleteProtocols).toHaveBeenCalledExactlyOnceWith({
      lineageIds: ['protocol-1', 'other'],
      expected: shown,
    });
  });

  it('deletes only the protocols that still exist', async () => {
    getDeletionSummary.mockResolvedValue([summary(0)]);
    deleteProtocols.mockResolvedValue({ status: 'deleted' });
    const { onClose } = renderDialog([mine, other]);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete protocol' }),
    );
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    expect(deleteProtocols).toHaveBeenCalledExactlyOnceWith({
      lineageIds: ['protocol-1'],
      expected: [summary(0)],
    });
  });

  it('says so when someone else deleted the protocol already', async () => {
    getDeletionSummary.mockResolvedValue([]);
    const { onClose } = renderDialog();
    expect(
      await screen.findByText('The protocol was already deleted'),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /^Delete/ }),
    ).not.toBeInTheDocument();
    // Then the list is out of date, as after a deletion.
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
    expect(onClose).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('exports the interviews of the protocols first', async () => {
    getDeletionSummary.mockResolvedValue([
      summary(2),
      { ...summary(1), ...other },
    ]);
    resolveInterviewIds.mockResolvedValue({ error: null, ids: ['a', 'b'] });
    const running = Promise.withResolvers<void>();
    startExport.mockReturnValue(running.promise);
    renderDialog([mine, other]);

    fireEvent.click(await screen.findByRole('button', { name: 'Export' }));
    const options = await screen.findByRole('dialog', {
      name: 'Confirm File Export Options',
    });
    expect(resolveInterviewIds).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        protocol: [
          { lineageId: 'protocol-1', versions: 'all' },
          { lineageId: 'other', versions: 'all' },
        ],
      }),
    );
    fireEvent.click(
      within(options).getByRole('button', { name: 'Start export process' }),
    );
    expect(startExport).toHaveBeenCalledExactlyOnceWith(
      ['a', 'b'],
      expect.anything(),
    );

    // A deletion now would take the interviews away from the export.
    expect(await screen.findByText(/^The export is in progress/)).toBeVisible();
    await waitFor(() => expect(options).not.toBeInTheDocument());
    expect(await confirmButton()).toBeDisabled();

    getDeletionSummary.mockResolvedValue([
      summary(2, 0),
      { ...summary(1, 0), ...other },
    ]);
    running.resolve();
    await waitFor(async () => expect(await confirmButton()).toBeEnabled());
    await waitFor(() =>
      expect(screen.queryByText(/not been exported/)).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/in progress/)).not.toBeInTheDocument();
  });

  it('says so when it cannot find the interviews for the export', async () => {
    getDeletionSummary.mockResolvedValue([summary(2)]);
    resolveInterviewIds.mockResolvedValue({ error: 'Failed', ids: [] });
    renderDialog();
    fireEvent.click(await screen.findByRole('button', { name: 'Export' }));
    expect(
      await screen.findByText('The interviews cannot be exported now'),
    ).toBeVisible();
    expect(
      screen.queryByRole('dialog', { name: 'Confirm File Export Options' }),
    ).not.toBeInTheDocument();
  });
});
