import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { v4 as uuid } from 'uuid';
import { describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { timelineActions } from '~/ducks/middleware/timeline';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';

// The architect test setup mocks `useDialog` globally; these cases are about
// what the REAL dialog puts in front of the researcher.
vi.unmock('@codaco/fresco-ui/dialogs/useDialog');

import {
  templateTypeId,
  templateVariableId,
} from '~/templates/__tests__/templateCodebookIds';
import { developmentProtocol } from '~/templates/development-protocol';

import { useCodebookDeletion } from '../useCodebookDeletion';

/**
 * #1400: the stage, variable and type delete confirmations all told the
 * researcher the deletion "cannot be undone". Every one of those actions is
 * inside the protocol timeline (`ducks/modules/root.ts` admits `stages/`,
 * `codebook/` and `assetManifest/`), so the toolbar's Undo puts all of them
 * back — the copy was simply false, and a researcher who believed it lost work
 * they never had to lose.
 *
 * These cases assert both halves together: the sentence the dialog shows, and
 * that the sentence is true. A copy assertion on its own would keep passing if
 * a later change took the action out of the timeline.
 *
 * Coverage note. The stage dialog is covered end to end in
 * `e2e/specs/timeline.spec.ts` ("restores a deleted stage…"), where the real
 * toolbar Undo is clicked; mounting `Timeline` here would need a router and the
 * reorder machinery for no extra confidence. The resource dialog
 * (`AssetBrowser.tsx`) already carried this sentence — it is where the wording
 * used here comes from (#1396) — and is left alone. `Home/LibraryPanel.tsx`'s
 * two "This cannot be undone." dialogs are deliberately NOT in this family:
 * they delete protocols and app data from the device, outside any protocol
 * timeline, and are correct as they stand.
 */

const UNDO_PROMISE =
  'You can restore it with Undo while this protocol remains open.';

const PERSON = templateTypeId(developmentProtocol, 'node', 'person');
// Used by the Family Pedigree stages and named by no endpoint rule, so its
// deletion is refused only because stages use it.
const FAMILY_MEMBER = templateTypeId(
  developmentProtocol,
  'node',
  'family member',
);
// In use in the development protocol, through the sorting of a prompt.
const LAST_NAME = templateVariableId(
  developmentProtocol,
  { entity: 'node', typeName: 'person' },
  'last_name',
);

// A variable and a type invented for this suite, so neither can be in use by a
// stage — `deleteVariableAsync` refuses a used variable, and a used type is
// refused as well.
const SPARE_VARIABLE = uuid();
const SPARE_TYPE = uuid();
const SPARE_LAYOUT = uuid();
const SPARE_DYNAMIC = uuid();

const makeStore = (prepare: (protocol: CurrentProtocol) => void = () => {}) => {
  const protocol = structuredClone(developmentProtocol);

  const personVariables = protocol.codebook.node?.[PERSON]?.variables;
  if (!personVariables) throw new Error('fixture is missing the person type');
  personVariables[SPARE_VARIABLE] = {
    name: 'spare_variable',
    type: 'text',
  };

  const nodeTypes = protocol.codebook.node;
  const personType = nodeTypes?.[PERSON];
  if (!nodeTypes || !personType) throw new Error('fixture has no node types');
  // Cloned from the fixture's own person type rather than hand-authored, so
  // this stays a valid node definition (shape, icon, colour) without this
  // suite having to restate the schema.
  nodeTypes[SPARE_TYPE] = {
    ...structuredClone(personType),
    name: 'Spare',
    variables: {},
  };

  protocol.codebook.layouts = {
    ...protocol.codebook.layouts,
    [SPARE_LAYOUT]: { name: 'spareLayout' },
  };
  personType.dynamicAttributes = {
    [SPARE_DYNAMIC]: {
      name: 'spare_dynamic',
      type: 'number',
      value: { number: 1 },
    },
  };
  prepare(protocol);

  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(protocolActions.setActiveProtocol(protocol));
  return store;
};

// The action the toolbar's Undo ends up dispatching. `undoWithNavigation`
// wraps it with tab-ownership and route-restoration concerns, neither of which
// has anything to say about whether the deletion itself is reversible.
const undo = (store: ReturnType<typeof makeStore>) =>
  store.dispatch(timelineActions.undo());

type Deletion = (deletion: ReturnType<typeof useCodebookDeletion>) => void;

/** A button that asks to delete something, whatever the page would offer. */
const DeleteButton = ({ ask }: { ask: Deletion }) => {
  const deletion = useCodebookDeletion();
  return <button onClick={() => ask(deletion)}>Ask</button>;
};

const askToDelete = async (
  store: ReturnType<typeof makeStore>,
  ask: Deletion,
) => {
  render(
    <Provider store={store}>
      <DialogProvider>
        <DeleteButton ask={ask} />
      </DialogProvider>
    </Provider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
  return screen.findByRole('dialog');
};

const noFocus = () => null;
const codebookOf = (store: ReturnType<typeof makeStore>) =>
  getProtocol(store.getState())?.codebook;

describe('Codebook delete confirmations', () => {
  it.each<{
    what: string;
    title: string;
    ask: Deletion;
    find: (store: ReturnType<typeof makeStore>) => unknown;
  }>([
    {
      what: 'a dynamic attribute',
      title: 'Delete attribute',
      ask: ({ deleteDynamicAttribute }) =>
        deleteDynamicAttribute(
          { entity: 'node', type: PERSON },
          { id: SPARE_DYNAMIC, name: 'spare_dynamic' },
          noFocus,
        ),
      find: (store) =>
        codebookOf(store)?.node?.[PERSON]?.dynamicAttributes?.[SPARE_DYNAMIC],
    },
    {
      what: 'an attribute',
      title: 'Delete attribute',
      ask: ({ deleteAttribute }) =>
        deleteAttribute(
          { entity: 'node', type: PERSON },
          { id: SPARE_VARIABLE, name: 'spare_variable' },
          noFocus,
        ),
      find: (store) =>
        codebookOf(store)?.node?.[PERSON]?.variables?.[SPARE_VARIABLE],
    },
    {
      what: 'a type',
      title: 'Delete type',
      ask: ({ deleteType }) =>
        deleteType({ entity: 'node', type: SPARE_TYPE }, 'Spare', noFocus),
      find: (store) => codebookOf(store)?.node?.[SPARE_TYPE],
    },
    {
      what: 'a layout',
      title: 'Delete layout',
      ask: ({ deleteLayout }) =>
        deleteLayout({ id: SPARE_LAYOUT, name: 'spareLayout' }, noFocus),
      find: (store) => codebookOf(store)?.layouts?.[SPARE_LAYOUT],
    },
  ])(
    'promises Undo for $what, and Undo brings it back',
    async ({ title, ask, find }) => {
      const store = makeStore();
      expect(find(store)).toBeDefined();

      const dialog = await askToDelete(store, ask);
      expect(dialog).toHaveTextContent(UNDO_PROMISE);
      expect(dialog).not.toHaveTextContent(/cannot be undone/i);
      expect(screen.getByTestId('dialog-primary')).toHaveTextContent(title);

      fireEvent.click(screen.getByTestId('dialog-primary'));
      await waitFor(() => expect(find(store)).toBeUndefined());

      undo(store);
      expect(find(store)).toBeDefined();
    },
  );
});

/**
 * #1392: a confirmation reported success for a deletion that never happened.
 * The page offers to delete only what was unused when it was drawn, so
 * something can have come into use by the time that the researcher confirms:
 * the thunk has to refuse, and the refusal has to reach the dialog.
 */
describe('a deletion that is refused', () => {
  it.each<{ what: string; ask: Deletion; reason: RegExp | string }>([
    {
      what: 'an attribute that a stage uses',
      ask: ({ deleteAttribute }) =>
        deleteAttribute(
          { entity: 'node', type: PERSON },
          { id: LAST_NAME, name: 'last_name' },
          noFocus,
        ),
      reason: /attribute is in use and cannot be deleted/,
    },
    {
      what: 'a type that a stage uses',
      ask: ({ deleteType }) =>
        deleteType(
          { entity: 'node', type: FAMILY_MEMBER },
          'family member',
          noFocus,
        ),
      reason: /type is in use and cannot be deleted/,
    },
    {
      what: 'a node type that only an edge type names',
      ask: ({ deleteType }) =>
        deleteType({ entity: 'node', type: SPARE_TYPE }, 'Spare', noFocus),
      reason:
        'This node type is used in the allowed connections of the edge type "Works at" and cannot be deleted. Remove it from those connections first.',
    },
  ])('explains why $what stays', async ({ ask, reason }) => {
    const store = makeStore((protocol) => {
      protocol.codebook.edge = {
        ...protocol.codebook.edge,
        [uuid()]: {
          name: 'Works at',
          color: 'edge-color-seq-1',
          endpointRules: [{ sourceType: PERSON, targetType: SPARE_TYPE }],
        },
      };
    });
    const before = codebookOf(store);

    await askToDelete(store, ask);
    fireEvent.click(screen.getByTestId('dialog-primary'));

    await waitFor(() =>
      expect(screen.getByRole('dialog')).toHaveTextContent(reason),
    );
    expect(codebookOf(store)).toEqual(before);
  });
});
