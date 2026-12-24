import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import type { ProtocolWithInterviews } from '~/app/dashboard/_components/ProtocolsTable/ProtocolsTableClient';
import { DeleteProtocolsDialog } from '~/app/dashboard/protocols/_components/DeleteProtocolsDialog';
import { frescoLocales } from '~/i18n/locales';
import { frescoCatalogSource } from '~/src/locales/catalogs';

const { deleteProtocols } = vi.hoisted(() => ({
  deleteProtocols: vi.fn<(hashes: string[]) => Promise<void>>(),
}));
vi.mock('~/actions/protocols', () => ({ deleteProtocols }));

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

describe('DeleteProtocolsDialog', () => {
  it('cannot be cancelled or dismissed while the deletion runs', async () => {
    const deletion = Promise.withResolvers<void>();
    deleteProtocols.mockReturnValue(deletion.promise);
    const setOpen = vi.fn();
    render(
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
      </AppI18nProvider>,
    );

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Permanently Delete' }));

    expect(
      await screen.findByRole('button', { name: 'Deleting…' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(setOpen).not.toHaveBeenCalled();

    deletion.resolve();
    await waitFor(() => expect(setOpen).toHaveBeenCalledWith(false));
    expect(deleteProtocols).toHaveBeenCalledWith(['hash-2', 'hash-1']);
  });
});
