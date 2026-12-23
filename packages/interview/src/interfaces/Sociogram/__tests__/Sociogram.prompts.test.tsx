import { combineReducers, configureStore } from '@reduxjs/toolkit';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { type ReactNode, useEffect } from 'react';
import { Provider } from 'react-redux';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type { StoreApi } from 'zustand';

import { type DndStore, DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { useDndStoreApi } from '@codaco/fresco-ui/dnd/DndStoreProvider';
import {
  asEntityAttributeReference,
  type NodeDefinition,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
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
import { StandaloneStageChrome } from '../../../storybook-support/StandaloneStageChrome';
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
  // jsdom has no hit testing: a test names the element under the pointer.
  // While it names none, a drag on the canvas is never claimed by a drop
  // target and ends on the canvas.
  Object.defineProperty(document, 'elementsFromPoint', {
    configurable: true,
    value: () => underPointer,
  });
});

afterEach(() => {
  underPointer = [];
});

afterAll(() => {
  Reflect.deleteProperty(document, 'elementsFromPoint');
});

let underPointer: Element[] = [];

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const KNOWS = testTypeId('knows');
const PERSON_NAME = testVariableId('person-name');
const PLACE_NAME = testVariableId('place-name');
const TRUSTED = testVariableId('trusted');
const LAYOUT = testId('layout');

/** The task that a prompt sets, which follows from the prompt's shape. */
type Task = 'layout' | 'highlight' | 'connect';

type Stage = StageProps<'Sociogram'>['stage'];

const stage: Stage = {
  id: testId('sociogram'),
  type: 'Sociogram',
  label: 'Sociogram',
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

const promptIndexOf: Record<Task, number> = {
  layout: 0,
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
  task: Task,
  {
    automaticLayout = false,
    allowPositioning = true,
  }: { automaticLayout?: boolean; allowPositioning?: boolean } = {},
) {
  // Turning positioning off is valid only on a highlight or connect prompt.
  const prompts = allowPositioning
    ? stage.prompts
    : stage.prompts.map((prompt) =>
        prompt.highlight !== undefined || prompt.edges?.create !== undefined
          ? { ...prompt, allowPositioning: false }
          : prompt,
      );
  const renderedStage: Stage = {
    ...stage,
    prompts,
    ...(automaticLayout ? { behaviours: { automaticLayout: true } } : {}),
  };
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
        [PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {
            [PERSON_NAME]: { name: 'name', type: 'text' },
            [TRUSTED]: { name: 'trusted', type: 'boolean' },
          },
        }),
        [PLACE]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
          name: 'Place',
          color: 'node-color-seq-2',
          shape: { default: 'square' },
          variables: { [PLACE_NAME]: { name: 'name', type: 'text' } },
        }),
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
  const dropTargetAccepts = (itemType: string) =>
    [...(dndStore?.getState().dropTargets.values() ?? [])].some((target) =>
      target.accepts.includes(itemType),
    );
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      session: {
        id: 'session',
        startTime: '2026-11-30T00:00:00.000Z',
        finishTime: null,
        exportTime: null,
        lastUpdated: '2026-11-30T00:00:00.000Z',
        promptIndex: promptIndexOf[task],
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
                    <StandaloneStageChrome>{children}</StandaloneStageChrome>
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
    goToPrompt: (next: Task) =>
      act(() => {
        store.dispatch(updatePrompt(promptIndexOf[next]));
      }),
    edgeCount: () => store.getState().session.network.edges.length,
    edges: () =>
      store
        .getState()
        .session.network.edges.map(({ from, to }) => ({ from, to })),
    storedPosition: (id: string) => nodeAttributes(id)?.[LAYOUT],
    trusted: (id: string) => nodeAttributes(id)?.[TRUSTED],
    isReadyForNextStage: () => store.getState().ui.FORM_IS_READY,
    canvasAcceptsDrops: () => dropTargetAccepts('UNPOSITIONED_NODE'),
    drawerAcceptsDrops: () => dropTargetAccepts('PLACED_NODE'),
  };
}

const nodeNamed = (name: string) => screen.findByRole('button', { name });

const nextFrame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });

/**
 * Drags `node` with a pointer, past the drag distance, and releases it over
 * `over` (over nothing when it is omitted). The pointer's events go to
 * `node`, as the pointer capture a drag takes sends them in a browser. Pass
 * `over` as a function for a target that is on screen only during a drag,
 * such as an empty drawer: it is looked up once the drag has started.
 */
async function pointerDrag(
  node: HTMLElement,
  over: Element | (() => Element) | null = null,
) {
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
  const target = typeof over === 'function' ? await waitFor(over) : over;
  underPointer = target ? [target] : [];
  await act(async () => {
    fireEvent.pointerMove(node, at(150));
    await nextFrame();
  });
  await act(async () => {
    fireEvent.pointerUp(node, at(150));
  });
}

const drawer = () => {
  const zone = document.querySelector('[data-zone-id="node-drawer"]');
  if (!zone) throw new Error('No drawer to drop on');
  return zone;
};

const canvasArea = () =>
  screen.findByRole('application', { name: 'Placement area' });

/** What the drag and drop announcements say now. */
const announced = () =>
  [...document.querySelectorAll('[role="status"]')]
    .map((region) => region.textContent ?? '')
    .join('\n');

/**
 * Picks `source` up from the keyboard, moves through the drop targets to the
 * one named `targetName`, and drops it there.
 */
async function keyboardDrag(source: HTMLElement, targetName: string) {
  await act(async () => {
    source.focus();
    fireEvent.keyDown(source, { key: 'd', ctrlKey: true });
  });
  for (let step = 0; !announced().includes(`: ${targetName}`); step += 1) {
    if (step === 10) throw new Error(`No drop target ${targetName}`);
    await act(async () => {
      fireEvent.keyDown(source, { key: 'ArrowDown' });
    });
  }
  await act(async () => {
    fireEvent.keyDown(source, { key: 'Enter' });
  });
}

/**
 * Lets the store write that an action would have started settle, so a test
 * can show that the action changed nothing.
 */
const settle = () =>
  act(async () => {
    await nextFrame();
  });

const tasks: Task[] = ['layout', 'highlight', 'connect'];

describe('Sociogram prompts', () => {
  describe.each(tasks)('in a %s task', (task) => {
    it('a placed node can be dragged to a new position', async () => {
      const { storedPosition } = renderSociogram(task);
      const casey = await nodeNamed('Casey');
      expect(casey.style.cursor).toBe('grab');

      await pointerDrag(casey);

      await waitFor(() =>
        expect(storedPosition('casey')).not.toEqual({ x: 0.7, y: 0.7 }),
      );
      expect(casey.style.left).not.toBe('70%');
    });

    it('a placed node can be moved with the arrow keys', async () => {
      const { storedPosition } = renderSociogram(task);
      const casey = await nodeNamed('Casey');

      fireEvent.keyDown(casey, { key: 'ArrowRight' });

      await waitFor(() =>
        expect(storedPosition('casey')).toEqual({ x: 0.72, y: 0.7 }),
      );
    });

    it('a placed node returns to the drawer with Delete', async () => {
      const { storedPosition } = renderSociogram(task);
      const casey = await nodeNamed('Casey');

      fireEvent.keyDown(casey, { key: 'Delete' });

      await waitFor(() => expect(storedPosition('casey')).toBeUndefined());
    });

    it('the canvas takes a drop', async () => {
      const { canvasAcceptsDrops } = renderSociogram(task);
      await nodeNamed('Alex');
      await waitFor(() => expect(canvasAcceptsDrops()).toBe(true));
    });

    it('an unplaced node can be placed on the canvas from the drawer', async () => {
      const { storedPosition } = renderSociogram(task);
      const canvas = await canvasArea();
      expect(within(canvas).queryByRole('button', { name: 'Blair' })).toBe(
        null,
      );

      await keyboardDrag(await nodeNamed('Blair'), 'Placement area');

      await waitFor(() =>
        expect(storedPosition('blair')).toEqual({ x: 0.5, y: 0.5 }),
      );
      expect(
        await within(canvas).findByRole('button', { name: 'Blair' }),
      ).toBeInTheDocument();
    });

    it('a placed node returns to the drawer when it is dragged there', async () => {
      const { storedPosition } = renderSociogram(task);
      const canvas = await canvasArea();
      const casey = await within(canvas).findByRole('button', {
        name: 'Casey',
      });

      await pointerDrag(casey, drawer());

      await waitFor(() => expect(storedPosition('casey')).toBeUndefined());
      expect(
        within(canvas).queryByRole('button', { name: 'Casey' }),
      ).toBeNull();
    });
  });

  it('a layout task is ready for the next stage while everyone is placed', async () => {
    const { isReadyForNextStage, storedPosition, goToPrompt } =
      renderSociogram('layout');
    expect(isReadyForNextStage()).toBe(false);

    await keyboardDrag(await nodeNamed('Blair'), 'Placement area');
    await waitFor(() => expect(storedPosition('blair')).toBeDefined());
    await waitFor(() => expect(isReadyForNextStage()).toBe(true));

    // The other tasks do not say when the participant has finished.
    goToPrompt('connect');
    await waitFor(() => expect(isReadyForNextStage()).toBe(false));
    goToPrompt('layout');
    await waitFor(() => expect(isReadyForNextStage()).toBe(true));

    fireEvent.keyDown(await nodeNamed('Casey'), { key: 'Delete' });
    await waitFor(() => expect(isReadyForNextStage()).toBe(false));
  });

  it('tapping a node does nothing in a layout task', async () => {
    const { edgeCount, trusted } = renderSociogram('layout');
    const alex = await nodeNamed('Alex');
    const casey = await nodeNamed('Casey');
    expect(alex).not.toHaveAttribute('aria-pressed');

    fireEvent.click(alex);
    fireEvent.click(casey);

    expect(alex).not.toHaveAttribute('data-node-linking');
    expect(trusted('alex')).toBe(true);
    expect(edgeCount()).toBe(0);
  });

  it('no node is dimmed in a layout task', async () => {
    renderSociogram('layout');
    expect(await nodeNamed('Park')).not.toHaveAttribute('data-node-dimmed');
  });

  it('a node dimmed in a highlight task can still be dragged', async () => {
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

  it('a node dimmed in a highlight task is not a toggle, unlike one that can be highlighted', async () => {
    renderSociogram('highlight');
    const park = await nodeNamed('Park');
    const casey = await nodeNamed('Casey');
    expect(park).toHaveAttribute('data-node-dimmed', 'true');
    expect(casey).not.toHaveAttribute('data-node-dimmed');

    // A node whose tap is wired announces its pressed state, pressed or not.
    expect(casey).toHaveAttribute('aria-pressed', 'false');
    expect(park).not.toHaveAttribute('aria-pressed');
  });

  it('a node dimmed in a highlight task is described as one that cannot be selected, and one that is not dimmed is not', async () => {
    renderSociogram('highlight');
    const park = await nodeNamed('Park');
    expect(park).toHaveAccessibleDescription(
      'You cannot select this for the current question.',
    );
    expect(await nodeNamed('Casey')).not.toHaveAttribute('aria-describedby');
  });

  it('a node dimmed in a connect task is described as one that cannot be selected', async () => {
    renderSociogram('connect');
    expect(await nodeNamed('Park')).toHaveAccessibleDescription(
      'You cannot select this for the current question.',
    );
    expect(await nodeNamed('Alex')).not.toHaveAttribute('aria-describedby');
  });

  it('no node is described as one that cannot be selected in a layout task', async () => {
    renderSociogram('layout');
    expect(await nodeNamed('Park')).not.toHaveAttribute('aria-describedby');
  });

  it('a node dimmed in a connect task can still be dragged and moved with the arrow keys', async () => {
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

  it('tapping a node dimmed in a connect task does not choose it', async () => {
    const { edgeCount } = renderSociogram('connect');
    const park = await nodeNamed('Park');

    fireEvent.click(park);

    expect(park).not.toHaveAttribute('data-node-linking');
    expect(edgeCount()).toBe(0);
  });

  it('a tap toggles the highlight in a highlight task', async () => {
    const { trusted } = renderSociogram('highlight');
    const alex = await nodeNamed('Alex');
    expect(alex).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(alex);

    await waitFor(() => expect(trusted('alex')).toBe(false));
  });

  it('tapping two nodes connects them in a connect task', async () => {
    const { edgeCount } = renderSociogram('connect');
    const alex = await nodeNamed('Alex');
    fireEvent.click(alex);
    await waitFor(() => expect(alex).toHaveAttribute('data-node-linking'));

    fireEvent.click(await nodeNamed('Casey'));

    await waitFor(() => expect(edgeCount()).toBe(1));
  });

  it('a source returned to the drawer with Delete is no longer chosen, so the next tap chooses a new source', async () => {
    const { edges, storedPosition } = renderSociogram('connect');
    // Blair on the canvas gives Casey someone to be connected to once Alex
    // has gone.
    await keyboardDrag(await nodeNamed('Blair'), 'Placement area');
    await waitFor(() => expect(storedPosition('blair')).toBeDefined());
    const alex = await nodeNamed('Alex');
    fireEvent.click(alex);
    await waitFor(() => expect(alex).toHaveAttribute('data-node-linking'));

    fireEvent.keyDown(alex, { key: 'Delete' });
    await waitFor(() => expect(storedPosition('alex')).toBeUndefined());

    const casey = await nodeNamed('Casey');
    fireEvent.click(casey);
    await waitFor(() => expect(casey).toHaveAttribute('data-node-linking'));

    fireEvent.click(await nodeNamed('Blair'));
    await waitFor(() =>
      expect(edges()).toEqual([{ from: 'casey', to: 'blair' }]),
    );
  });

  it('a source dragged back to the drawer is no longer chosen, so the next tap chooses a new source', async () => {
    const { edges, storedPosition } = renderSociogram('connect');
    // Blair on the canvas gives Casey someone to be connected to once Alex
    // has gone.
    await keyboardDrag(await nodeNamed('Blair'), 'Placement area');
    await waitFor(() => expect(storedPosition('blair')).toBeDefined());
    const alex = await nodeNamed('Alex');
    fireEvent.click(alex);
    await waitFor(() => expect(alex).toHaveAttribute('data-node-linking'));

    await pointerDrag(alex, drawer);
    await waitFor(() => expect(storedPosition('alex')).toBeUndefined());

    const casey = await nodeNamed('Casey');
    fireEvent.click(casey);
    await waitFor(() => expect(casey).toHaveAttribute('data-node-linking'));

    fireEvent.click(await nodeNamed('Blair'));
    await waitFor(() =>
      expect(edges()).toEqual([{ from: 'casey', to: 'blair' }]),
    );
  });

  it('in Automatic mode a node with no stored position is on the canvas and not dimmed', async () => {
    renderSociogram('connect', { automaticLayout: true });
    const blair = await nodeNamed('Blair');
    expect(blair).toBeEnabled();
    expect(blair).not.toHaveAttribute('data-node-dimmed');
    expect(await nodeNamed('Alex')).not.toHaveAttribute('data-node-dimmed');
  });

  it('a source chosen in a connect task is dropped when the prompt changes', async () => {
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

  it('a highlight is drawn only in a highlight task', async () => {
    const drawn: boolean[] = [];
    for (const each of tasks) {
      renderSociogram(each);
      const alex = await nodeNamed('Alex');
      drawn.push(alex.hasAttribute('data-node-highlighted'));
      cleanup();
    }
    expect(drawn).toEqual([false, true, false]);
  });

  it('in Automatic mode a node can be moved with the arrow keys in a connect task', async () => {
    const { storedPosition } = renderSociogram('connect', {
      automaticLayout: true,
    });
    const casey = await nodeNamed('Casey');

    fireEvent.keyDown(casey, { key: 'ArrowRight' });

    await waitFor(() =>
      expect(storedPosition('casey')).not.toEqual({ x: 0.7, y: 0.7 }),
    );
  });

  describe.each(['highlight', 'connect'] as const)(
    'in a %s task that does not allow positioning',
    (task) => {
      const renderWithoutPositioning = () =>
        renderSociogram(task, { allowPositioning: false });

      it('an unplaced node cannot be placed on the canvas', async () => {
        const { storedPosition, canvasAcceptsDrops } =
          renderWithoutPositioning();
        const blair = await nodeNamed('Blair');
        expect(blair).toBeDisabled();

        await act(async () => {
          fireEvent.keyDown(blair, { key: 'd', ctrlKey: true });
        });
        await settle();

        expect(announced()).not.toContain('Placement area');
        expect(canvasAcceptsDrops()).toBe(false);
        expect(storedPosition('blair')).toBeUndefined();
      });

      it('a placed node cannot be dragged', async () => {
        const { storedPosition } = renderWithoutPositioning();
        const casey = await nodeNamed('Casey');
        expect(casey.style.cursor).not.toBe('grab');

        await pointerDrag(casey);
        await settle();

        expect(storedPosition('casey')).toEqual({ x: 0.7, y: 0.7 });
        expect(casey.style.left).toBe('70%');
      });

      it('a placed node cannot be moved with the arrow keys', async () => {
        const { storedPosition } = renderWithoutPositioning();
        const casey = await nodeNamed('Casey');

        fireEvent.keyDown(casey, { key: 'ArrowRight' });
        await settle();

        expect(storedPosition('casey')).toEqual({ x: 0.7, y: 0.7 });
        expect(casey.style.left).toBe('70%');
      });

      it('a placed node does not return to the drawer with Delete', async () => {
        const { storedPosition } = renderWithoutPositioning();
        const casey = await nodeNamed('Casey');

        fireEvent.keyDown(casey, { key: 'Delete' });
        fireEvent.keyDown(casey, { key: 'Backspace' });
        await settle();

        expect(storedPosition('casey')).toEqual({ x: 0.7, y: 0.7 });
      });

      it('the drawer does not take a placed node dragged to it', async () => {
        const { storedPosition, drawerAcceptsDrops } =
          renderWithoutPositioning();
        const casey = await nodeNamed('Casey');

        await pointerDrag(
          casey,
          await screen.findByTestId('node-drawer-nodes'),
        );
        await settle();

        expect(drawerAcceptsDrops()).toBe(false);
        expect(storedPosition('casey')).toEqual({ x: 0.7, y: 0.7 });
      });

      it('a dimmed node stays dimmed and cannot be dragged', async () => {
        const { storedPosition } = renderWithoutPositioning();
        const park = await nodeNamed('Park');
        expect(park).toHaveAttribute('data-node-dimmed', 'true');
        expect(park.style.cursor).not.toBe('grab');

        fireEvent.keyDown(park, { key: 'ArrowDown' });
        await pointerDrag(park);
        await settle();

        expect(storedPosition('park')).toEqual({ x: 0.5, y: 0.2 });
      });

      it('in Automatic mode a node cannot be dragged or moved with the arrow keys', async () => {
        const { storedPosition } = renderSociogram(task, {
          automaticLayout: true,
          allowPositioning: false,
        });
        const casey = await nodeNamed('Casey');
        expect(casey.style.cursor).not.toBe('grab');

        fireEvent.keyDown(casey, { key: 'ArrowRight' });
        await pointerDrag(casey);
        await settle();

        expect(storedPosition('casey')).toEqual({ x: 0.7, y: 0.7 });
      });
    },
  );

  it('a tap still toggles the highlight in a highlight task that does not allow positioning', async () => {
    const { trusted } = renderSociogram('highlight', {
      allowPositioning: false,
    });
    const alex = await nodeNamed('Alex');
    expect(alex).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(alex);

    await waitFor(() => expect(trusted('alex')).toBe(false));
  });

  it('tapping two nodes still connects them in a connect task that does not allow positioning', async () => {
    const { edgeCount } = renderSociogram('connect', {
      allowPositioning: false,
    });
    const alex = await nodeNamed('Alex');
    fireEvent.click(alex);
    await waitFor(() => expect(alex).toHaveAttribute('data-node-linking'));

    fireEvent.click(await nodeNamed('Casey'));

    await waitFor(() => expect(edgeCount()).toBe(1));
  });
});
