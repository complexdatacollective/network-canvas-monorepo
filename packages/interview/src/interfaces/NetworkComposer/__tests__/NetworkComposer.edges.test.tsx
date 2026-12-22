import { configureStore } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { asEntityAttributeReference } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { InterviewQueryClientProvider } from '../../../contexts/InterviewQueryClientProvider';
import { StageMetadataContext } from '../../../contexts/StageMetadataContext';
import { ContractProvider } from '../../../contract/context';
import protocol from '../../../store/modules/protocol';
import session from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type { RegisterBeforeNext, StageProps } from '../../../types';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import NetworkComposer from '../NetworkComposer';

beforeAll(() => {
  if (typeof window.ResizeObserver === 'undefined') {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  // jsdom does not implement pointer capture APIs; stub them so useCanvasDrag
  // does not throw when pointer events are fired on node elements.
  if (!HTMLElement.prototype.setPointerCapture) {
    HTMLElement.prototype.setPointerCapture = () => undefined;
  }
  if (!HTMLElement.prototype.releasePointerCapture) {
    HTMLElement.prototype.releasePointerCapture = () => undefined;
  }
});

const NODE_TYPE = testTypeId('person');
const EDGE_TYPE = testTypeId('knows');
const WORKS_AT_TYPE = testTypeId('works-at');
const QUICK_ADD_VAR = testVariableId('var-quick-add');
const LAYOUT_VAR = testVariableId('var-layout');

const stage = {
  id: testId('nc1'),
  type: 'NetworkComposer' as const,
  label: 'Network Composer',
  layout: LAYOUT_VAR,
  nodes: [
    {
      id: testId('node-entry'),
      subject: { entity: 'node' as const, type: NODE_TYPE },
      label: { en: 'Person' },
      quickAdd: asEntityAttributeReference(QUICK_ADD_VAR),
    },
  ],
  edges: [
    {
      id: testId('edge-config'),
      subject: { entity: 'edge' as const, type: EDGE_TYPE },
      label: { en: 'Knows' },
    },
  ],
  background: {
    concentricCircles: 4,
    skewedTowardCenter: true,
  },
};

const codebook = {
  node: {
    [NODE_TYPE]: withDefaultNodeLabel({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' as const },
      variables: {
        [QUICK_ADD_VAR]: { name: 'name', type: 'text' },
      },
    }),
  },
  edge: {
    [EDGE_TYPE]: {
      name: 'knows_edge',
      color: 'edge-color-seq-1',
      variables: {},
    },
  },
  layouts: { [LAYOUT_VAR]: { name: 'position' } },
  ego: { variables: {} },
};

const ORG_TYPE = testTypeId('organisation');
const ORG_NAME_VAR = testVariableId('var-org-name');

// A directed edge type that may only point from a person to an organisation,
// beside the directed "knows" type, which joins any two people.
const directedCodebook = {
  ...codebook,
  node: {
    ...codebook.node,
    [ORG_TYPE]: withDefaultNodeLabel({
      name: 'Organisation',
      color: 'node-color-seq-2',
      shape: { default: 'square' as const },
      variables: { [ORG_NAME_VAR]: { name: 'name', type: 'text' } },
    }),
  },
  edge: {
    [EDGE_TYPE]: { ...codebook.edge[EDGE_TYPE], directed: true as const },
    [WORKS_AT_TYPE]: {
      name: 'works_at',
      color: 'edge-color-seq-2',
      variables: {},
      directed: true as const,
      endpointRules: [{ sourceType: NODE_TYPE, targetType: ORG_TYPE }],
    },
  },
};

const NODE_A_ID = 'node-a';
const NODE_B_ID = 'node-b';

function makePreloadedNodes() {
  return [
    {
      [entityPrimaryKeyProperty]: NODE_A_ID,
      type: NODE_TYPE,
      [entityAttributesProperty]: {
        [QUICK_ADD_VAR]: 'Alice',
        [LAYOUT_VAR]: { x: 0.3, y: 0.3 },
      },
    },
    {
      [entityPrimaryKeyProperty]: NODE_B_ID,
      type: NODE_TYPE,
      [entityAttributesProperty]: {
        [QUICK_ADD_VAR]: 'Bob',
        [LAYOUT_VAR]: { x: 0.7, y: 0.7 },
      },
    },
  ];
}

function makeStore(
  stageToRender: typeof stage = stage,
  storeCodebook: typeof codebook | typeof directedCodebook = codebook,
  nodes: ReturnType<typeof makePreloadedNodes> = makePreloadedNodes(),
) {
  return configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes,
          edges: [],
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook: storeCodebook,
        stages: [stageToRender],
      } as never,
    },
    middleware: (g) => g({ serializableCheck: false }),
  });
}

function renderInterface(
  stageToRender: typeof stage = stage,
  storeCodebook: typeof codebook | typeof directedCodebook = codebook,
  nodes?: ReturnType<typeof makePreloadedNodes>,
) {
  const store = makeStore(stageToRender, storeCodebook, nodes);
  const registerBeforeNext: RegisterBeforeNext = vi.fn();

  const props: StageProps<'NetworkComposer'> = {
    stage: stageToRender as StageProps<'NetworkComposer'>['stage'],
    getNavigationHelpers: () => ({
      moveForward: vi.fn(),
      moveBackward: vi.fn(),
    }),
  };

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <DndStoreProvider>
          <InterviewQueryClientProvider protocolKey="test-protocol">
            <ContractProvider
              onFinish={vi.fn()}
              onRequestAsset={vi.fn()}
              flags={{ isE2E: false, isDevelopment: false }}
            >
              <CurrentStepProvider
                currentStep={0}
                onStepChange={() => undefined}
              >
                <StageMetadataContext.Provider value={registerBeforeNext}>
                  <DialogProvider>
                    <TestProtocolLocalization>
                      {children}
                    </TestProtocolLocalization>
                  </DialogProvider>
                </StageMetadataContext.Provider>
              </CurrentStepProvider>
            </ContractProvider>
          </InterviewQueryClientProvider>
        </DndStoreProvider>
      </Provider>
    );
  }

  render(<NetworkComposer {...props} />, { wrapper: Wrapper });

  return { store };
}

/**
 * Simulates a tap on a node element: press, release, and the click the
 * browser synthesises from them.
 */
function tapNode(nodeEl: HTMLElement) {
  fireEvent.pointerDown(nodeEl, {
    button: 0,
    clientX: 10,
    clientY: 10,
    pointerId: 1,
  });
  fireEvent.pointerUp(nodeEl, {
    button: 0,
    clientX: 10,
    clientY: 10,
    pointerId: 1,
  });
  // A still release is a tap: the browser follows it with a click on the
  // node, which Node's gesture recognizer lets through.
  fireEvent.click(nodeEl, { detail: 1 });
}

// Edge types live behind a single "Draw edge" menu; open it and pick "Knows".
async function activateKnowsEdgeTool() {
  fireEvent.click(screen.getByRole('button', { name: /draw edge/i }));
  fireEvent.click(await screen.findByRole('menuitemradio', { name: /knows/i }));
}

describe('NetworkComposer edge-type tool', () => {
  it('hides the "Draw edge" tool when the stage defines no edge types', () => {
    renderInterface({ ...stage, edges: [] });
    expect(screen.queryByRole('button', { name: /draw edge/i })).toBeNull();
  });

  it('names the edge menu item by the edge type label, never its name', async () => {
    renderInterface();

    fireEvent.click(screen.getByRole('button', { name: /draw edge/i }));

    expect(
      await screen.findByRole('menuitemradio', { name: 'Knows' }),
    ).toBeTruthy();
    expect(screen.queryByText(/knows_edge/)).toBeNull();
  });

  it('tapping node A then node B creates a knows edge between them', async () => {
    const { store } = renderInterface();

    // Activate the Knows edge tool
    await activateKnowsEdgeTool();

    // Wait for nodes to be rendered with their labels
    const nodeA = await screen.findByRole('button', { name: /alice/i });
    const nodeB = await screen.findByRole('button', { name: /bob/i });

    // Tap node A to arm the pending source
    act(() => {
      tapNode(nodeA);
    });

    // Tap node B to complete the edge
    await act(async () => {
      tapNode(nodeB);
    });

    await waitFor(() => {
      const edges = store.getState().session.network.edges;
      const knowsEdges = edges.filter(
        (e) =>
          e.type === EDGE_TYPE &&
          ((e.from === NODE_A_ID && e.to === NODE_B_ID) ||
            (e.from === NODE_B_ID && e.to === NODE_A_ID)),
      );
      expect(knowsEdges).toHaveLength(1);
    });
  });

  it('tapping A then B again removes the knows edge (toggle off)', async () => {
    const { store } = renderInterface();

    await activateKnowsEdgeTool();

    const nodeA = await screen.findByRole('button', { name: /alice/i });
    const nodeB = await screen.findByRole('button', { name: /bob/i });

    // First tap pair — add the edge
    act(() => {
      tapNode(nodeA);
    });
    await act(async () => {
      tapNode(nodeB);
    });

    await waitFor(() => {
      const edges = store.getState().session.network.edges;
      expect(edges.filter((e) => e.type === EDGE_TYPE)).toHaveLength(1);
    });

    // Second tap pair — remove the edge
    act(() => {
      tapNode(nodeA);
    });
    await act(async () => {
      tapNode(nodeB);
    });

    await waitFor(() => {
      const edges = store.getState().session.network.edges;
      expect(edges.filter((e) => e.type === EDGE_TYPE)).toHaveLength(0);
    });
  });

  it('tapping the same node twice cancels the pending source (no edge created)', async () => {
    const { store } = renderInterface();

    await activateKnowsEdgeTool();

    const nodeA = await screen.findByRole('button', { name: /alice/i });

    // Tap A, then tap A again — should cancel
    act(() => {
      tapNode(nodeA);
    });
    await act(async () => {
      tapNode(nodeA);
    });

    await waitFor(() => {
      const edges = store.getState().session.network.edges;
      expect(edges.filter((e) => e.type === EDGE_TYPE)).toHaveLength(0);
    });
  });
});

const twoTypeStage: typeof stage = {
  ...stage,
  nodes: [
    ...stage.nodes,
    {
      id: testId('org-entry'),
      subject: { entity: 'node' as const, type: ORG_TYPE },
      label: { en: 'Organisation' },
      quickAdd: asEntityAttributeReference(ORG_NAME_VAR),
    },
  ],
  edges: [
    ...stage.edges,
    {
      id: testId('works-at-config'),
      subject: { entity: 'edge' as const, type: WORKS_AT_TYPE },
      label: { en: 'Works at' },
    },
  ],
};

const withOrganisation = () => [
  ...makePreloadedNodes(),
  {
    [entityPrimaryKeyProperty]: 'org-acme',
    type: ORG_TYPE,
    [entityAttributesProperty]: {
      [ORG_NAME_VAR]: 'Acme',
      [LAYOUT_VAR]: { x: 0.5, y: 0.2 },
    },
  },
];

describe('NetworkComposer directed edges', () => {
  it('reverse order adds the opposite edge', async () => {
    const { store } = renderInterface(stage, directedCodebook);
    await activateKnowsEdgeTool();
    const nodeA = await screen.findByRole('button', { name: /alice/i });
    const nodeB = await screen.findByRole('button', { name: /bob/i });

    act(() => tapNode(nodeA));
    await act(async () => tapNode(nodeB));
    act(() => tapNode(nodeB));
    await act(async () => tapNode(nodeA));

    await waitFor(() =>
      expect(
        store
          .getState()
          .session.network.edges.map(({ from, to }) => ({ from, to })),
      ).toEqual([
        { from: NODE_A_ID, to: NODE_B_ID },
        { from: NODE_B_ID, to: NODE_A_ID },
      ]),
    );
  });

  it('nodes ruled out by endpoint rules are disabled', async () => {
    const { store } = renderInterface(
      twoTypeStage,
      directedCodebook,
      withOrganisation(),
    );
    fireEvent.click(screen.getByRole('button', { name: /draw edge/i }));
    fireEvent.click(
      await screen.findByRole('menuitemradio', { name: /works at/i }),
    );

    const alice = await screen.findByRole('button', { name: /alice/i });
    const bob = await screen.findByRole('button', { name: /bob/i });
    const acme = await screen.findByRole('button', { name: /acme/i });

    // Before a source is chosen: an organisation cannot start the edge.
    expect(alice).toBeEnabled();
    expect(bob).toBeEnabled();
    expect(acme).toBeDisabled();

    act(() => tapNode(alice));
    // After the first tap: another person cannot be the target.
    await waitFor(() => expect(bob).toBeDisabled());
    expect(acme).toBeEnabled();
    expect(alice).toBeEnabled();

    await act(async () => tapNode(acme));
    await waitFor(() =>
      expect(
        store.getState().session.network.edges.map(({ from, to, type }) => ({
          from,
          to,
          type,
        })),
      ).toEqual([{ from: NODE_A_ID, to: 'org-acme', type: WORKS_AT_TYPE }]),
    );
  });
});
