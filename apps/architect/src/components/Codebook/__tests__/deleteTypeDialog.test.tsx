import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { testTypeId } from '@codaco/protocol-builder/testing/testId';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';

// The architect test setup mocks `useDialog` globally; this suite is about
// what the REAL dialog does with a rejected `onConfirm`.
vi.unmock('@codaco/fresco-ui/dialogs/useDialog');

import type { NodeDefinition } from '@codaco/protocol-validation';
import {
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import { templateTypeId } from '~/templates/__tests__/templateCodebookIds';
import { developmentProtocol } from '~/templates/development-protocol';

import EntityType from '../EntityType';

/**
 * The type half of #1392, which was fixed for variables and left here.
 *
 * `deleteTypeAsync` deleted whatever it was handed and always resolved, so the
 * only thing standing between an in-use node type and its deletion was the
 * row's `inUse` prop — a render-time snapshot. When that snapshot disagreed
 * with the store, the researcher confirmed a deletion, the dialog closed
 * reporting success, and every stage referencing the type was left pointing at
 * something that no longer existed.
 *
 * Two things have to hold, exactly as they do for variables: the thunk REJECTS
 * an in-use type, and the caller `.unwrap()`s so the rejection reaches the
 * dialog instead of being swallowed by a dispatch promise that resolves anyway.
 */

// person — the development protocol's main node type, referenced by its name
// generators and sociograms.
const PERSON = templateTypeId(developmentProtocol, 'node', 'person');
// family member — used by the Family Pedigree stages and named by no endpoint
// rule, so deleting it is refused only because stages use it.
const FAMILY_MEMBER = templateTypeId(
  developmentProtocol,
  'node',
  'family member',
);

const makeStore = () => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(
    protocolActions.setActiveProtocol(structuredClone(developmentProtocol)),
  );
  return store;
};

describe('Codebook delete type confirmation', () => {
  it('keeps the dialog open and explains the refusal instead of reporting success', async () => {
    const store = makeStore();

    render(
      <Provider store={store}>
        <QueryClientProvider client={new QueryClient()}>
          <DialogProvider>
            {/* A stale snapshot: the store says this type IS used. */}
            <EntityType
              entity="node"
              type={FAMILY_MEMBER}
              inUse={false}
              usage={[]}
            />
          </DialogProvider>
        </QueryClientProvider>
      </Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete entity' }));

    const dialog = await screen.findByRole('dialog');
    expect(screen.getByTestId('dialog-primary')).toHaveTextContent(
      'Delete type',
    );

    fireEvent.click(screen.getByTestId('dialog-primary'));

    await waitFor(
      () => {
        expect(screen.getByRole('dialog')).toHaveTextContent(
          /in use and cannot be deleted/i,
        );
      },
      { timeout: 3000 },
    );
    expect(dialog).toBeInTheDocument();
    // The thing that actually matters: the type is still there.
    expect(getProtocol(store.getState())?.codebook.node).toHaveProperty(
      FAMILY_MEMBER,
    );
  });

  it('deletes a type nothing references', async () => {
    const store = makeStore();
    const unusedType = testTypeId('unused-node-type');
    const withUnusedType = structuredClone(developmentProtocol);
    withUnusedType.codebook.node = {
      ...withUnusedType.codebook.node,
      [unusedType]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
        name: 'Unused',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
      }),
    };
    store.dispatch(protocolActions.setActiveProtocol(withUnusedType));

    render(
      <Provider store={store}>
        <QueryClientProvider client={new QueryClient()}>
          <DialogProvider>
            <EntityType
              entity="node"
              type={unusedType}
              inUse={false}
              usage={[]}
            />
          </DialogProvider>
        </QueryClientProvider>
      </Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete entity' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByTestId('dialog-primary'));

    await waitFor(() => {
      expect(getProtocol(store.getState())?.codebook.node).not.toHaveProperty(
        unusedType,
      );
    });
  });

  it('blocks deleting a node type named by an endpoint rule', async () => {
    const store = makeStore();
    const ruledType = testTypeId('ruled-node-type');
    const ruledEdge = testTypeId('ruled-edge-type');
    const withRule = structuredClone(developmentProtocol);
    withRule.codebook.node = {
      ...withRule.codebook.node,
      [ruledType]: {
        name: 'Organisation',
        color: 'node-color-seq-1',
        ...defaultNodeLabel(englishNodeLabelWording()),
        shape: { default: 'circle' },
      },
    };
    withRule.codebook.edge = {
      ...withRule.codebook.edge,
      [ruledEdge]: {
        name: 'Works at',
        color: 'edge-color-seq-1',
        endpointRules: [{ sourceType: PERSON, targetType: ruledType }],
      },
    };
    store.dispatch(protocolActions.setActiveProtocol(withRule));

    render(
      <Provider store={store}>
        <QueryClientProvider client={new QueryClient()}>
          <DialogProvider>
            <EntityType
              entity="node"
              type={ruledType}
              inUse={false}
              usage={[]}
            />
          </DialogProvider>
        </QueryClientProvider>
      </Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete entity' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByTestId('dialog-primary'));

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toHaveTextContent(
        'This node type is used in the allowed connections of the edge type "Works at" and cannot be deleted. Remove it from those connections first.',
      );
    });
    expect(getProtocol(store.getState())?.codebook.node).toHaveProperty(
      ruledType,
    );
  });
});
