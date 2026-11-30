import { combineReducers, configureStore } from '@reduxjs/toolkit';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { type ReactNode, useEffect } from 'react';
import { Provider } from 'react-redux';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { StoreApi } from 'zustand';

import { type DndStore, DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { useDndStoreApi } from '@codaco/fresco-ui/dnd/DndStoreProvider';
import {
  asEntityAttributeReference,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { InterviewQueryClientProvider } from '../../../contexts/InterviewQueryClientProvider';
import { StageMetadataContext } from '../../../contexts/StageMetadataContext';
import { ContractProvider } from '../../../contract/context';
import { createInitialNetwork } from '../../../contract/network';
import type { ProtocolPayload } from '../../../contract/types';
import protocol from '../../../store/modules/protocol';
import session, { updatePrompt } from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type { RegisterBeforeNext, StageProps } from '../../../types';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import Sociogram from '../Sociogram';

vi.mock('../../../hooks/useAssetUrl', () => ({
  useAssetUrl: () => ({ url: null, isLoading: false, error: null }),
}));

// jsdom cannot run the layout worker. In its place, Automatic mode puts every
// node on the canvas without storing a position, as the simulation does
// before it first settles.
vi.mock('../../../canvas/useAutoLayout', async () => {
  const actual = await vi.importActual<
    typeof import('../../../canvas/useAutoLayout')
  >('../../../canvas/useAutoLayout');
  return {
    ...actual,
    useAutoLayout: (
      options: Parameters<typeof actual.useAutoLayout>[0],
    ): ReturnType<typeof actual.useAutoLayout> => {
      const { enabled, nodes, store } = options;
      useEffect(() => {
        if (!enabled) return;
        store
          .getState()
          .setBatchPositions(
            nodes.map((each) => [
              each[entityPrimaryKeyProperty],
              { x: 0.5, y: 0.5 },
            ]),
          );
      }, [enabled, nodes, store]);
      return actual.useAutoLayout({ ...options, enabled: false });
    },
  };
});

beforeAll(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  if (typeof window.ResizeObserver === 'undefined') {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  // jsdom has no hit testing. Nothing is under the pointer, so a drag on the
  // canvas is never claimed by a drop target and ends on the canvas.
  Object.defineProperty(document, 'elementsFromPoint', {
    configurable: true,
    value: () => [],
  });
});

afterAll(() => {
  Reflect.deleteProperty(document, 'elementsFromPoint');
});

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const KNOWS = testTypeId('knows');
const PERSON_NAME = testVariableId('person-name');
const PLACE_NAME = testVariableId('place-name');
const TRUSTED = testVariableId('trusted');
const LAYOUT = testId('layout');

/** What tapping a node does on a prompt. */
type TapAction = 'none' | 'highlight' | 'connect';

type Stage = StageProps<'Sociogram'>['stage'];

const stage: Stage = {
  id: testId('sociogram'),
  type: 'Sociogram',
  label: { en: 'Sociogram' },
  subject: { entity: 'node', types: [PERSON, PLACE] },
  layout: LAYOUT,
  background: { concentricCircles: 3 },
  prompts: [
    { id: testId('place'), text: { en: 'Place people' } },
    {
      id: testId('trust'),
      text: { en: 'Tap the people you trust' },
      highlight: [
        {
          id: testId('entry'),
          type: PERSON,
          variable: asEntityAttributeReference(TRUSTED),
        },
      ],
    },
    {
      id: testId('link'),
      text: { en: 'Link people who know each other' },
      edges: { create: KNOWS },
    },
  ],
};

const promptIndexOf: Record<TapAction, number> = {
  none: 0,
  highlight: 1,
  connect: 2,
};

const rootReducer = combineReducers({ session, protocol, ui });

function CaptureDndStore({
  onStore,
}: {
  onStore: (store: StoreApi<DndStore>) => void;
}) {
  const store = useDndStoreApi();
  useEffect(() => onStore(store), [onStore, store]);
  return null;
}

const person = (
  id: string,
  attributes: NcNode[typeof entityAttributesProperty],
): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: PERSON,
  [entityAttributesProperty]: attributes,
});

function renderSociogram(
  tapAction: TapAction,
  { automaticLayout = false }: { automaticLayout?: boolean } = {},
) {
  const renderedStage: Stage = automaticLayout
    ? { ...stage, behaviours: { automaticLayout: true } }
    : stage;
  const protocolState: ProtocolPayload = {
    id: 'protocol',
    hash: 'hash',
    importedAt: '2026-11-30T00:00:00.000Z',
    assets: [],
    name: 'Test protocol',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook: {
      node: {
        [PERSON]: {
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {
            [PERSON_NAME]: { name: 'name', type: 'text' },
            [TRUSTED]: { name: 'trusted', type: 'boolean' },
          },
        },
        [PLACE]: {
          name: 'Place',
          color: 'node-color-seq-2',
          shape: { default: 'square' },
          variables: { [PLACE_NAME]: { name: 'name', type: 'text' } },
        },
      },
      edge: {
        // Only people know each other, so a place cannot be connected.
        [KNOWS]: {
          name: 'Knows',
          color: 'edge-color-seq-1',
          endpointRules: [{ sourceType: PERSON, targetType: PERSON }],
        },
      },
      ego: { variables: {} },
      layouts: { [LAYOUT]: { name: 'Map' } },
    },
    stages: [renderedStage] satisfies CurrentProtocol['stages'],
  };

  let dndStore: StoreApi<DndStore> | null = null;
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      session: {
        id: 'session',
        startTime: '2026-11-30T00:00:00.000Z',
        finishTime: null,
        exportTime: null,
        lastUpdated: '2026-11-30T00:00:00.000Z',
        promptIndex: promptIndexOf[tapAction],
        network: {
          ...createInitialNetwork(),
          nodes: [
            person('alex', {
              [PERSON_NAME]: 'Alex',
              [TRUSTED]: true,
              [LAYOUT]: { x: 0.3, y: 0.3 },
            }),
            person('blair', { [PERSON_NAME]: 'Blair' }),
            person('casey', {
              [PERSON_NAME]: 'Casey',
              [LAYOUT]: { x: 0.7, y: 0.7 },
            }),
            {
              [entityPrimaryKeyProperty]: 'park',
              type: PLACE,
              [entityAttributesProperty]: {
                [PLACE_NAME]: 'Park',
                [LAYOUT]: { x: 0.5, y: 0.2 },
              },
            },
          ],
        },
      },
      protocol: protocolState,
    },
    middleware: (getDefault) => getDefault({ serializableCheck: false }),
  });

  const registerBeforeNext: RegisterBeforeNext = vi.fn();

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <InterviewQueryClientProvider protocolKey="test-protocol">
          <ContractProvider
            onFinish={vi.fn()}
            onRequestAsset={vi.fn()}
            flags={{ isE2E: false, isDevelopment: false }}
          >
            <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
              <StageMetadataContext.Provider value={registerBeforeNext}>
                <DndStoreProvider>
                  <CaptureDndStore
                    onStore={(captured) => {
                      dndStore = captured;
                    }}
                  />
                  <TestProtocolLocalization>
                    {children}
                  </TestProtocolLocalization>
                </DndStoreProvider>
              </StageMetadataContext.Provider>
            </CurrentStepProvider>
          </ContractProvider>
        </InterviewQueryClientProvider>
      </Provider>
    );
  }

  render(
    <Sociogram
      stage={renderedStage}
      getNavigationHelpers={() => ({
        moveForward: vi.fn(),
        moveBackward: vi.fn(),
      })}
    />,
    { wrapper: Wrapper },
  );

  const nodeAttributes = (id: string) =>
    store
      .getState()
      .session.network.nodes.find(
        (node) => node[entityPrimaryKeyProperty] === id,
      )?.[entityAttributesProperty];

  return {
    goToPrompt: (next: TapAction) =>
      act(() => {
        store.dispatch(updatePrompt(promptIndexOf[next]));
      }),
    edgeCount: () => store.getState().session.network.edges.length,
    storedPosition: (id: string) => nodeAttributes(id)?.[LAYOUT],
    trusted: (id: string) => nodeAttributes(id)?.[TRUSTED],
    canvasAcceptsDrops: () =>
      [...(dndStore?.getState().dropTargets.values() ?? [])].some((target) =>
        target.accepts.includes('UNPOSITIONED_NODE'),
      ),
  };
}

const nodeNamed = (name: string) => screen.findByRole('button', { name });

const nextFrame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });

/**
 * Drags `node` with a pointer, past the drag distance. The pointer's events
 * go to `node`, as the pointer capture a drag takes sends them in a browser.
 */
async function pointerDrag(node: HTMLElement) {
  const at = (clientX: number) => ({
    pointerId: 1,
    button: 0,
    clientX,
    clientY: 100,
  });
  await act(async () => {
    fireEvent.pointerDown(node, at(100));
  });
  await act(async () => {
    fireEvent.pointerMove(node, at(140));
    await nextFrame();
  });
  await act(async () => {
    fireEvent.pointerMove(node, at(150));
    await nextFrame();
  });
  await act(async () => {
    fireEvent.pointerUp(node, at(150));
  });
}

const tapActions: TapAction[] = ['none', 'highlight', 'connect'];

describe('Sociogram prompts', () => {
  describe.each(tapActions)(
    'on a prompt where tapping does %s',
    (tapAction) => {
      it('a placed node can be dragged to a new position', async () => {
        const { storedPosition } = renderSociogram(tapAction);
        const casey = await nodeNamed('Casey');
        expect(casey.style.cursor).toBe('grab');

        await pointerDrag(casey);

        await waitFor(() =>
          expect(storedPosition('casey')).not.toEqual({ x: 0.7, y: 0.7 }),
        );
        expect(casey.style.left).not.toBe('70%');
      });

      it('a placed node can be moved with the arrow keys', async () => {
        const { storedPosition } = renderSociogram(tapAction);
        const casey = await nodeNamed('Casey');

        fireEvent.keyDown(casey, { key: 'ArrowRight' });

        await waitFor(() =>
          expect(storedPosition('casey')).toEqual({ x: 0.72, y: 0.7 }),
        );
      });

      it('a placed node returns to the drawer with Delete', async () => {
        const { storedPosition } = renderSociogram(tapAction);
        const casey = await nodeNamed('Casey');

        fireEvent.keyDown(casey, { key: 'Delete' });

        await waitFor(() => expect(storedPosition('casey')).toBeUndefined());
      });

      it('the canvas takes a drop', async () => {
        const { canvasAcceptsDrops } = renderSociogram(tapAction);
        await nodeNamed('Alex');
        await waitFor(() => expect(canvasAcceptsDrops()).toBe(true));
      });

      it('an unplaced node in the drawer is enabled', async () => {
        renderSociogram(tapAction);
        const blair = await nodeNamed('Blair');
        expect(blair).toBeEnabled();
        expect(blair).not.toHaveAttribute('data-node-dimmed');
      });
    },
  );

  it('tapping a node does nothing on a prompt that only positions nodes', async () => {
    const { edgeCount, trusted } = renderSociogram('none');
    const alex = await nodeNamed('Alex');
    const casey = await nodeNamed('Casey');
    expect(alex).not.toHaveAttribute('aria-pressed');

    fireEvent.click(alex);
    fireEvent.click(casey);

    expect(alex).not.toHaveAttribute('data-node-linking');
    expect(trusted('alex')).toBe(true);
    expect(edgeCount()).toBe(0);
  });

  it('no node is dimmed on a prompt that only positions nodes', async () => {
    renderSociogram('none');
    expect(await nodeNamed('Park')).not.toHaveAttribute('data-node-dimmed');
  });

  it('a node dimmed on a highlight prompt can still be dragged', async () => {
    const { storedPosition } = renderSociogram('highlight');
    const park = await nodeNamed('Park');
    expect(park).toHaveAttribute('data-node-dimmed', 'true');
    expect(park).toBeEnabled();
    expect(park.style.cursor).toBe('grab');

    await pointerDrag(park);

    await waitFor(() =>
      expect(storedPosition('park')).not.toEqual({ x: 0.5, y: 0.2 }),
    );
  });

  it('tapping a node dimmed on a highlight prompt does nothing', async () => {
    renderSociogram('highlight');
    const park = await nodeNamed('Park');
    expect(park).not.toHaveAttribute('aria-pressed');

    fireEvent.click(park);

    expect(park).not.toHaveAttribute('data-node-highlighted');
  });

  it('a node dimmed on a connect prompt can still be dragged and moved with the arrow keys', async () => {
    const { storedPosition } = renderSociogram('connect');
    const park = await nodeNamed('Park');
    expect(park).toHaveAttribute('data-node-dimmed', 'true');
    expect(park).toBeEnabled();

    fireEvent.keyDown(park, { key: 'ArrowDown' });
    await waitFor(() =>
      expect(storedPosition('park')).toEqual({ x: 0.5, y: 0.22 }),
    );

    await pointerDrag(park);
    await waitFor(() =>
      expect(storedPosition('park')).not.toEqual({ x: 0.5, y: 0.22 }),
    );
  });

  it('tapping a node dimmed on a connect prompt does not choose it', async () => {
    const { edgeCount } = renderSociogram('connect');
    const park = await nodeNamed('Park');

    fireEvent.click(park);

    expect(park).not.toHaveAttribute('data-node-linking');
    expect(edgeCount()).toBe(0);
  });

  it('a tap toggles the highlight on a highlight prompt', async () => {
    const { trusted } = renderSociogram('highlight');
    const alex = await nodeNamed('Alex');
    expect(alex).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(alex);

    await waitFor(() => expect(trusted('alex')).toBe(false));
  });

  it('tapping two nodes connects them on a connect prompt', async () => {
    const { edgeCount } = renderSociogram('connect');
    const alex = await nodeNamed('Alex');
    fireEvent.click(alex);
    await waitFor(() => expect(alex).toHaveAttribute('data-node-linking'));

    fireEvent.click(await nodeNamed('Casey'));

    await waitFor(() => expect(edgeCount()).toBe(1));
  });

  it('in Automatic mode a node with no stored position is on the canvas and not dimmed', async () => {
    renderSociogram('connect', { automaticLayout: true });
    const blair = await nodeNamed('Blair');
    expect(blair).toBeEnabled();
    expect(blair).not.toHaveAttribute('data-node-dimmed');
    expect(await nodeNamed('Alex')).not.toHaveAttribute('data-node-dimmed');
  });

  it('a source chosen on a connect prompt is dropped when the prompt changes', async () => {
    const { goToPrompt, edgeCount } = renderSociogram('connect');
    const alex = await nodeNamed('Alex');
    fireEvent.click(alex);
    await waitFor(() => expect(alex).toHaveAttribute('data-node-linking'));

    goToPrompt('highlight');
    expect(await nodeNamed('Alex')).not.toHaveAttribute('data-node-linking');

    goToPrompt('connect');
    const casey = await nodeNamed('Casey');
    expect(await nodeNamed('Alex')).not.toHaveAttribute('data-node-linking');
    fireEvent.click(casey);

    await waitFor(() => expect(casey).toHaveAttribute('data-node-linking'));
    expect(edgeCount()).toBe(0);
  });

  it('a highlight is drawn only on a highlight prompt', async () => {
    const drawn: boolean[] = [];
    for (const tapAction of tapActions) {
      renderSociogram(tapAction);
      const alex = await nodeNamed('Alex');
      drawn.push(alex.hasAttribute('data-node-highlighted'));
      cleanup();
    }
    expect(drawn).toEqual([false, true, false]);
  });
});
