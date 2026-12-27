import { Toast } from '@base-ui/react/toast';
import { configureStore } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MotionGlobalConfig } from 'motion/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setProtocolLockState } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import { developmentProtocol } from '~/templates/development-protocol';

import ProtocolStages from '../ProtocolStages';

const renderStages = (protocol: CurrentProtocol = developmentProtocol) => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(setActiveProtocol(protocol));
  render(
    <Provider store={store}>
      <ArchitectEditorHostProvider>
        <Toast.Provider>
          <DialogProvider>
            <ProtocolStages />
          </DialogProvider>
        </Toast.Provider>
      </ArchitectEditorHostProvider>
    </Provider>,
  );
  return store;
};

const addButtons = () =>
  screen.findAllByRole('button', { name: /^Add a stage/ });
const chooser = () =>
  screen.findByRole('dialog', { name: 'Select an Interface Type' });

beforeEach(() => {
  MotionGlobalConfig.skipAnimations = true;
});
afterEach(() => {
  MotionGlobalConfig.skipAnimations = false;
  window.history.replaceState(null, '', '/');
});

describe('ProtocolStages', () => {
  it('adds a stage of the chosen type at the chosen place', async () => {
    renderStages();
    const [, second] = await addButtons();
    if (second === undefined) throw new Error('There is no second place');

    fireEvent.click(second);
    fireEvent.click(
      within(await chooser()).getByRole('button', {
        name: 'Name Generator (quick add)',
      }),
    );

    expect(window.location.pathname).toBe('/protocol/stage/new');
    const asked = new URLSearchParams(window.location.search);
    expect(asked.get('type')).toBe('NameGeneratorQuickAdd');
    expect(asked.get('insertAtIndex')).toBe('1');
  });

  it('highlights the type under a pointer that moved before the dialog opened', async () => {
    renderStages();
    const [first] = await addButtons();
    if (first === undefined) throw new Error('There is no first place');

    fireEvent.mouseMove(window);
    fireEvent.click(first);
    const row = within(await chooser()).getByRole('button', {
      name: 'Name Generator (quick add)',
    });
    expect(row).not.toHaveClass('bg-builder-highlight');

    fireEvent.mouseEnter(row);

    expect(row).toHaveClass('bg-builder-highlight');
  });

  it('closes the choice of a type when another tab takes the protocol', async () => {
    const store = renderStages();
    const [first] = await addButtons();
    if (first === undefined) throw new Error('There is no first place');
    fireEvent.click(first);
    await chooser();

    act(() => {
      store.dispatch(setProtocolLockState('open-elsewhere'));
    });

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('button', { name: /^Add a stage/ })).toBeNull();
  });

  it('has a button for the first stage of an empty protocol', async () => {
    renderStages({ ...developmentProtocol, stages: [] });

    fireEvent.click(screen.getByRole('button', { name: 'Add stage' }));

    expect(await chooser()).toBeInTheDocument();
  });
});
