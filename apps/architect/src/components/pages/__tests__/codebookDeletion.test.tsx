import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { v4 as uuid } from 'uuid';
import { expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { timelineActions } from '~/ducks/middleware/timeline';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId, setProtocolLockState } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import { getProtocol } from '~/selectors/protocol';
import { templateTypeId } from '~/templates/__tests__/templateCodebookIds';
import { developmentProtocol } from '~/templates/development-protocol';

import CodebookPage from '../CodebookPage';

// The architect test setup mocks `useDialog` globally; these cases are about
// what the REAL dialog puts in front of the researcher.
vi.unmock('@codaco/fresco-ui/dialogs/useDialog');

/**
 * #1400: the delete confirmations told the researcher that the deletion
 * "cannot be undone", although the protocol's timeline takes in every change to
 * the codebook. These cases assert both halves together: the sentence that the
 * dialog shows, and that the sentence is true.
 */
const UNDO_PROMISE =
  'You can restore it with Undo while this protocol remains open.';

const PERSON = templateTypeId(developmentProtocol, 'node', 'person');
const SPARE_VARIABLE = uuid();
const SPARE_TYPE = uuid();
const SPARE_LAYOUT = uuid();

const makeStore = () => {
  const protocol = structuredClone(developmentProtocol);
  const person = protocol.codebook.node?.[PERSON];
  if (!person) throw new Error('The protocol has no person type.');
  person.variables = {
    ...person.variables,
    [SPARE_VARIABLE]: { name: 'spare_variable', type: 'text' },
  };
  protocol.codebook.node = {
    ...protocol.codebook.node,
    [SPARE_TYPE]: {
      ...structuredClone(person),
      name: 'Spare',
      variables: {},
    },
  };
  protocol.codebook.layouts = {
    ...protocol.codebook.layouts,
    [SPARE_LAYOUT]: { name: 'spareLayout' },
  };

  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(protocolActions.setActiveProtocol(protocol));
  store.dispatch(setActiveProtocolId('protocol-1'));
  store.dispatch(setProtocolLockState('owned'));
  return store;
};

const codebookOf = (store: ReturnType<typeof makeStore>) =>
  getProtocol(store.getState())?.codebook;

const press = async (name: string) =>
  fireEvent.click(await screen.findByRole('button', { name }));

it.each<{
  what: string;
  title: string;
  ask: () => Promise<unknown>;
  find: (store: ReturnType<typeof makeStore>) => unknown;
}>([
  {
    what: 'an attribute',
    title: 'Delete attribute',
    ask: async () => {
      await press('Edit attribute spare_variable');
      await press('Delete attribute');
    },
    find: (store) =>
      codebookOf(store)?.node?.[PERSON]?.variables?.[SPARE_VARIABLE],
  },
  {
    what: 'a type',
    title: 'Delete type',
    ask: () => press('Delete type Spare'),
    find: (store) => codebookOf(store)?.node?.[SPARE_TYPE],
  },
  {
    what: 'a layout',
    title: 'Delete layout',
    ask: async () => {
      await press('View layout spareLayout');
      await press('Delete layout');
    },
    find: (store) => codebookOf(store)?.layouts?.[SPARE_LAYOUT],
  },
])(
  'promises Undo for $what, and Undo brings it back',
  async ({ title, ask, find }) => {
    const store = makeStore();
    render(
      <Provider store={store}>
        <DialogProvider>
          <ArchitectEditorHostProvider>
            <CodebookPage />
          </ArchitectEditorHostProvider>
        </DialogProvider>
      </Provider>,
    );
    expect(find(store)).toBeDefined();

    await ask();
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(UNDO_PROMISE);
    expect(dialog).not.toHaveTextContent(/cannot be undone/i);
    expect(screen.getByTestId('dialog-primary')).toHaveTextContent(title);

    fireEvent.click(screen.getByTestId('dialog-primary'));
    await waitFor(() => expect(find(store)).toBeUndefined());

    store.dispatch(timelineActions.undo());
    expect(find(store)).toBeDefined();
  },
);
