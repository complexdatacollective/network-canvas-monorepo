import { configureStore } from '@reduxjs/toolkit';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { expect, it, vi } from 'vitest';

// The question before a deletion is part of these tests.
vi.unmock('@codaco/fresco-ui/dialogs/useDialog');
// The files are kept in IndexedDB, which this environment does not have.
vi.mock('~/utils/assetUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/assetUtils')>()),
  getAssetById: () => Promise.resolve(undefined),
  getUnresolvedAssetIds: () => Promise.resolve([]),
}));

import { Toast } from '@base-ui/react/toast';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { ActionToolbarProvider } from '~/components/ProjectNav/ActionToolbar';
import ProjectActions from '~/components/ProjectNav/ProjectActions';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import {
  type ProtocolLockState,
  setActiveProtocolId,
  setProtocolLockState,
} from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import { getProtocol } from '~/selectors/protocol';
import { developmentProtocol } from '~/templates/development-protocol';

import AssetsPage from '../AssetsPage';

const renderPage = (lock: ProtocolLockState) => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(
    setActiveProtocol({
      ...developmentProtocol,
      assetManifest: {
        ...developmentProtocol.assetManifest,
        spare: { type: 'image', name: 'Spare photo', source: 'spare.png' },
      },
    }),
  );
  store.dispatch(setActiveProtocolId('protocol-1'));
  store.dispatch(setProtocolLockState(lock));
  render(
    <Provider store={store}>
      <DialogProvider>
        <ArchitectEditorHostProvider>
          <Toast.Provider>
            <ActionToolbarProvider>
              <ProjectActions />
            </ActionToolbarProvider>
          </Toast.Provider>
          <AssetsPage />
        </ArchitectEditorHostProvider>
      </DialogProvider>
    </Provider>,
  );
  const stored = () => getProtocol(store.getState())?.assetManifest?.spare;
  return { stored, user: userEvent.setup() };
};

const openMenu = async (user: ReturnType<typeof userEvent.setup>) => {
  const card = await screen.findByRole('gridcell', { name: /Spare photo/ });
  expect(card).toHaveTextContent('Unused');
  await user.click(within(card).getByRole('button'));
  return screen.findByRole('menuitem', { name: 'Delete resource' });
};

it('deletes an unused resource from the protocol, and Undo brings it back', async () => {
  const { stored, user } = renderPage('owned');
  await user.click(await openMenu(user));
  await user.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Delete Resource',
    }),
  );
  await waitFor(() => expect(stored()).toBeUndefined());

  await user.click(await screen.findByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(stored()).toBeDefined());
  expect(
    await screen.findByRole('gridcell', { name: /Spare photo/ }),
  ).toBeInTheDocument();
});

it('names each resource with a heading below that of the library', () => {
  renderPage('owned');
  expect(
    within(screen.getByRole('grid', { name: 'Resource library' })).getByRole(
      'heading',
      { level: 3, name: 'Spare photo' },
    ),
  ).toBeInTheDocument();
});

it('changes nothing while the protocol is open in another tab', async () => {
  const { user } = renderPage('open-elsewhere');
  expect(await openMenu(user)).toHaveAttribute('aria-disabled', 'true');
  expect(screen.getByRole('button', { name: 'Upload file' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
});
