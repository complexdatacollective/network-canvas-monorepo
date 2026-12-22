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
import { entityAttributesProperty } from '@codaco/shared-consts';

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
});

const NODE_TYPE = testTypeId('person');
const EDGE_TYPE = testTypeId('knows');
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
      name: 'Knows',
      color: 'edge-color-seq-1',
      variables: {},
    },
  },
  layouts: { [LAYOUT_VAR]: { name: 'position' } },
  ego: { variables: {} },
};

function makeStore(
  stageConfig: typeof stage = stage,
  codebookConfig: object = codebook,
) {
  return configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes: [],
          edges: [],
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook: codebookConfig,
        stages: [stageConfig],
      } as never,
    },
    middleware: (g) => g({ serializableCheck: false }),
  });
}

function renderInterface(
  stageConfig: typeof stage = stage,
  codebookConfig: object = codebook,
) {
  const store = makeStore(stageConfig, codebookConfig);
  const registerBeforeNext: RegisterBeforeNext = vi.fn();

  const props: StageProps<'NetworkComposer'> = {
    stage: stageConfig as StageProps<'NetworkComposer'>['stage'],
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

async function openAddInput() {
  act(() => {
    fireEvent.click(screen.getByRole('button', { name: 'Person' }));
  });
  return screen.findByRole('textbox', { name: /name/i });
}

describe('NetworkComposer tool palette', () => {
  it('offers the configured edge types via the edge menu', async () => {
    renderInterface();
    // Edge types live behind a single "Draw edge" menu button.
    fireEvent.click(screen.getByRole('button', { name: /draw edge/i }));
    expect(
      await screen.findByRole('menuitemradio', { name: /knows/i }),
    ).toBeTruthy();
  });

  it('Select tool is aria-pressed by default', () => {
    renderInterface();
    const selectBtn = screen.getByRole('button', { name: /select/i });
    expect(selectBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('Select button is no longer aria-pressed after Add Node is activated', async () => {
    renderInterface();

    const addNodeBtn = screen.getByRole('button', { name: 'Person' });
    act(() => {
      fireEvent.click(addNodeBtn);
    });

    await waitFor(() => {
      expect(
        screen
          .getByRole('button', { name: /select/i })
          .getAttribute('aria-pressed'),
      ).toBe('false');
    });
  });
});

describe('NetworkComposer add-node flow', () => {
  it('typing a name and pressing Enter creates a node with that quickAdd value', async () => {
    const { store } = renderInterface();

    const input = await openAddInput();

    await act(async () => {
      fireEvent.change(input, { target: { value: 'Alice' } });
      fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    });

    await waitFor(() => {
      const nodes = store.getState().session.network.nodes;
      expect(nodes).toHaveLength(1);
      const node = nodes[0];
      expect(node?.[entityAttributesProperty]?.[QUICK_ADD_VAR]).toBe('Alice');
    });
  });

  it('places the first new node in the first cell of the placement grid', async () => {
    const { store } = renderInterface();

    const input = await openAddInput();

    await act(async () => {
      fireEvent.change(input, { target: { value: 'Carlos' } });
      fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    });

    await waitFor(() => {
      const nodes = store.getState().session.network.nodes;
      expect(nodes).toHaveLength(1);
      const node = nodes[0];
      // The first free cell of the placement grid, clear of the tool palette.
      expect(node?.[entityAttributesProperty]?.[LAYOUT_VAR]).toEqual({
        x: 0.12,
        y: 0.12,
      });
    });
  });

  it('keeps the field open and cleared after each add, so several can be added in a row', async () => {
    const { store } = renderInterface();

    const input = await openAddInput();

    await act(async () => {
      fireEvent.change(input, { target: { value: 'Alice' } });
      fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    });

    await waitFor(() => {
      expect(store.getState().session.network.nodes).toHaveLength(1);
    });

    // The same field stays open and is cleared, ready for the next name.
    expect((input as HTMLInputElement).value).toBe('');
    expect(input).toHaveFocus();

    await act(async () => {
      fireEvent.change(input, { target: { value: 'Bob' } });
      fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    });

    await waitFor(() => {
      const names = store
        .getState()
        .session.network.nodes.map(
          (n) => n[entityAttributesProperty]?.[QUICK_ADD_VAR],
        );
      expect(names).toEqual(['Alice', 'Bob']);
    });
  });
});

describe('NetworkComposer with several node entries', () => {
  const PLACE_TYPE = testTypeId('place');
  const PLACE_NAME_VAR = testVariableId('var-place-name');
  const twoEntryStage = {
    ...stage,
    nodes: [
      ...stage.nodes,
      {
        id: testId('place-entry'),
        subject: { entity: 'node' as const, type: PLACE_TYPE },
        label: { en: 'Place' },
        quickAdd: asEntityAttributeReference(PLACE_NAME_VAR),
      },
    ],
  };
  const twoTypeCodebook = {
    ...codebook,
    node: {
      ...codebook.node,
      [PLACE_TYPE]: withDefaultNodeLabel({
        name: 'Place',
        color: 'node-color-seq-2',
        shape: { default: 'square' as const },
        variables: { [PLACE_NAME_VAR]: { name: 'place name', type: 'text' } },
      }),
    },
  };

  async function addThrough(entryLabel: string, name: string) {
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: entryLabel }));
    });
    const input = await screen.findByRole('textbox', { name: /name/i });
    await act(async () => {
      fireEvent.change(input, { target: { value: name } });
      fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    });
  }

  it('offers one add button per entry, in entry order', () => {
    renderInterface(twoEntryStage, twoTypeCodebook);
    const buttons = screen
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label'))
      .filter((label) => label === 'Person' || label === 'Place');
    expect(buttons).toEqual(['Person', 'Place']);
  });

  it('each entry adds a node of its own type', async () => {
    const { store } = renderInterface(twoEntryStage, twoTypeCodebook);

    await addThrough('Place', 'Harbour');
    await waitFor(() => {
      expect(store.getState().session.network.nodes).toHaveLength(1);
    });
    await addThrough('Person', 'Alice');

    await waitFor(() => {
      const nodes = store.getState().session.network.nodes;
      expect(
        nodes.map((node) => [node.type, node[entityAttributesProperty]]),
      ).toEqual([
        [PLACE_TYPE, expect.objectContaining({ [PLACE_NAME_VAR]: 'Harbour' })],
        [NODE_TYPE, expect.objectContaining({ [QUICK_ADD_VAR]: 'Alice' })],
      ]);
    });
    // Both people are drawn on the canvas.
    expect(
      await screen.findByRole('button', { name: /harbour/i }),
    ).toBeTruthy();
    expect(await screen.findByRole('button', { name: /alice/i })).toBeTruthy();
  });
});
