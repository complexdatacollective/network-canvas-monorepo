import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { motion } from 'motion/react';
import { act, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/DndStoreProvider';
import { DragFeedbackListener } from '@codaco/fresco-ui/dnd/DragFeedbackListener';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { StageMetadataContext } from '../../../contexts/StageMetadataContext';
import protocol from '../../../store/modules/protocol';
import session, { updatePrompt } from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type {
  BeforeNextFunction,
  RegisterBeforeNext,
  StageProps,
} from '../../../types';
import { TestInterviewAssets } from '../../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import OneToManyDyadCensus from '../OneToManyDyadCensus';

const NODE_TYPE = testTypeId('person');
const EDGE_TYPE = testTypeId('friendship');
const NAME_VAR = testVariableId('name');

const stage = {
  id: testId('otm1'),
  type: 'OneToManyDyadCensus',
  label: { en: 'One to Many' },
  subject: { entity: 'node', type: NODE_TYPE },
  behaviours: { removeAfterConsideration: false },
  prompts: [
    {
      id: testId('p1'),
      text: { en: 'Prompt one' },
      createEdge: EDGE_TYPE,
    },
    {
      id: testId('p2'),
      text: { en: 'Prompt two' },
      createEdge: EDGE_TYPE,
    },
  ],
};

const codebook = {
  node: {
    [NODE_TYPE]: {
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: {
        [NAME_VAR]: { name: 'name', type: 'text' },
      },
    },
  },
  edge: {
    [EDGE_TYPE]: {
      name: 'Friendship',
      color: 'edge-color-seq-1',
      variables: {},
    },
  },
  ego: { variables: {} },
};

// jsdom has neither observer; the list of people uses them.
class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubObserver);
  vi.stubGlobal('IntersectionObserver', StubObserver);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const NODE_NAMES = ['Alice', 'Bob', 'Carol'];

const makeNodes = () =>
  NODE_NAMES.map((name, index) => ({
    [entityPrimaryKeyProperty]: `n${index + 1}`,
    type: NODE_TYPE,
    [entityAttributesProperty]: { [NAME_VAR]: name },
  }));

type RenderOptions = {
  /**
   * Plays the entrance the Shell gives every stage, which the list of people
   * waits for before it shows them. The navigation tests leave it off: in
   * jsdom, a focal person who is leaving never finishes leaving while the
   * list shows their place in it, which shares their layout id.
   */
  showList?: boolean;
};

function renderInterface(
  edges: NcEdge[] = [],
  { showList = false }: RenderOptions = {},
) {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes: makeNodes(),
          edges,
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook,
        stages: [stage],
      } as never,
    },
    middleware: (g) => g({ serializableCheck: false }),
  });

  let beforeNext: BeforeNextFunction | null = null;
  const registerBeforeNext: RegisterBeforeNext = (
    keyOrFn: string | BeforeNextFunction | null,
    maybeFn?: BeforeNextFunction | null,
  ) => {
    beforeNext = typeof keyOrFn === 'string' ? (maybeFn ?? null) : keyOrFn;
  };

  const props: StageProps<'OneToManyDyadCensus'> = {
    stage: stage as StageProps<'OneToManyDyadCensus'>['stage'],
    getNavigationHelpers: () => ({
      moveForward: vi.fn(),
      moveBackward: vi.fn(),
    }),
  };

  // Called each time a drag starts: the moment the Shell plays its pick-up
  // sound and the person leaves the list to follow the pointer.
  const onDragStart = vi.fn();

  // The Shell puts its drag and drop store around every stage.
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <TestProtocolLocalization>
        <Provider store={store}>
          <TestInterviewAssets>
            <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
              <DndStoreProvider>
                <DragFeedbackListener onDragStart={onDragStart}>
                  <StageMetadataContext.Provider value={registerBeforeNext}>
                    {showList ? (
                      <motion.div initial="initial" animate="animate">
                        {children}
                      </motion.div>
                    ) : (
                      children
                    )}
                  </StageMetadataContext.Provider>
                </DragFeedbackListener>
              </DndStoreProvider>
            </CurrentStepProvider>
          </TestInterviewAssets>
        </Provider>
      </TestProtocolLocalization>
    );
  }

  const { container } = render(<OneToManyDyadCensus {...props} />, {
    wrapper: Wrapper,
  });

  // The focal (source) node is rendered with className="z-10", distinguishing
  // it from the target nodes in the list.
  const getFocalLabel = () =>
    container.querySelector('button.z-10')?.getAttribute('aria-label') ?? null;

  // Drives the stage's registered beforeNext handler. When it returns true the
  // stage allows real navigation, which we simulate by dispatching updatePrompt
  // (mirroring useInterviewNavigation's prompt change on a prompt boundary).
  const navigate = async (direction: 'forwards' | 'backwards') => {
    let allowed = false;
    await act(async () => {
      allowed = (await beforeNext?.(direction, 'step')) === true;
    });
    if (allowed) {
      const current = store.getState().session?.promptIndex ?? 0;
      const next = direction === 'forwards' ? current + 1 : current - 1;
      await act(async () => {
        store.dispatch(updatePrompt(next));
      });
    }
    return allowed;
  };

  return { store, container, getFocalLabel, navigate, onDragStart };
}

describe('OneToManyDyadCensus backward navigation across prompts', () => {
  it('lands on the LAST focal node of the previous prompt when navigating back across the prompt boundary', async () => {
    const { store, getFocalLabel, navigate } = renderInterface();

    // Prompt 0 starts on the first focal node.
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));

    // Advance through every focal node of prompt 0 (3 nodes => steps 0,1,2).
    expect(await navigate('forwards')).toBe(false); // 0 -> 1
    await waitFor(() => expect(getFocalLabel()).toBe('Bob'));

    expect(await navigate('forwards')).toBe(false); // 1 -> 2
    await waitFor(() => expect(getFocalLabel()).toBe('Carol'));

    // On the last focal node, forwards crosses the prompt boundary.
    expect(await navigate('forwards')).toBe(true); // prompt 0 -> prompt 1
    expect(store.getState().session.promptIndex).toBe(1);

    // Prompt 1 begins on its first focal node.
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));

    // On the first focal node of prompt 1, Back crosses back to prompt 0.
    expect(await navigate('backwards')).toBe(true); // prompt 1 -> prompt 0
    expect(store.getState().session.promptIndex).toBe(0);

    // Regression (#668): must land on the LAST focal node of prompt 0 (Carol),
    // not the first (Alice).
    await waitFor(() => expect(getFocalLabel()).toBe('Carol'));
  });

  it('preserves edges created earlier when navigating back across the prompt boundary', async () => {
    const existingEdge = {
      [entityPrimaryKeyProperty]: 'e1',
      type: EDGE_TYPE,
      from: 'n1',
      to: 'n2',
      [entityAttributesProperty]: {},
    } as unknown as NcEdge;

    const { store, navigate } = renderInterface([existingEdge]);

    await navigate('forwards');
    await navigate('forwards');
    await navigate('forwards'); // cross into prompt 1
    await navigate('backwards'); // cross back to prompt 0

    expect(store.getState().session.network.edges).toHaveLength(1);
    expect(
      store.getState().session.network.edges[0]?.[entityPrimaryKeyProperty],
    ).toBe('e1');
  });
});

// jsdom has no pointer capture, and no layout to say what is under the
// pointer. A drag uses both.
const POINTER_CAPTURE = [
  'setPointerCapture',
  'hasPointerCapture',
  'releasePointerCapture',
] as const;

describe('OneToManyDyadCensus target people', () => {
  beforeEach(() => {
    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: () => [],
    });
    for (const method of POINTER_CAPTURE) {
      Object.defineProperty(Element.prototype, method, {
        configurable: true,
        value: () => false,
      });
    }
  });

  afterEach(() => {
    Reflect.deleteProperty(document, 'elementsFromPoint');
    for (const method of POINTER_CAPTURE) {
      Reflect.deleteProperty(Element.prototype, method);
    }
  });

  const at = (clientX: number) => ({
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    clientX,
    clientY: 100,
  });

  it('stay in the list when pressed and moved, and a tap still connects them to the focal person', async () => {
    const { store, getFocalLabel, onDragStart } = renderInterface([], {
      showList: true,
    });
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
    const bob = await screen.findByRole('option', { name: 'Bob' });
    const connections = () =>
      store
        .getState()
        .session.network.edges.map(({ from, to }) => ({ from, to }));

    // Press Bob and move the pointer well past the drag distance.
    await act(async () => {
      fireEvent.pointerDown(bob, at(100));
    });
    await act(async () => {
      fireEvent.pointerMove(bob, at(160));
    });

    // Nothing was picked up: no drag started, and Bob is still in his place
    // in the list rather than hidden there while a copy follows the pointer.
    expect(onDragStart).not.toHaveBeenCalled();
    expect(bob).toBeVisible();

    await act(async () => {
      fireEvent.pointerUp(bob, at(160));
    });
    expect(onDragStart).not.toHaveBeenCalled();
    expect(connections()).toEqual([]);

    // A tap connects Bob to Alice, and a second tap removes the connection.
    // Bob is announced as selected while he is connected.
    const tap = async () => {
      const target = screen.getByRole('option', { name: 'Bob' });
      await act(async () => {
        fireEvent.pointerDown(target, at(100));
        fireEvent.pointerUp(target, at(100));
        fireEvent.click(target);
      });
    };
    await tap();
    expect(connections()).toEqual([{ from: 'n1', to: 'n2' }]);
    expect(screen.getByRole('option', { name: 'Bob' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await tap();
    expect(connections()).toEqual([]);
    expect(screen.getByRole('option', { name: 'Bob' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
  });

  it('cannot be picked up from the keyboard', async () => {
    const { getFocalLabel, onDragStart } = renderInterface([], {
      showList: true,
    });
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
    const bob = await screen.findByRole('option', { name: 'Bob' });

    // The two keys that pick an item up in a list whose people can be dragged.
    act(() => bob.focus());
    fireEvent.keyDown(bob, { key: 'd', ctrlKey: true });
    fireEvent.keyDown(bob, { key: ' ', altKey: true });

    expect(onDragStart).not.toHaveBeenCalled();
  });

  it('are connected or disconnected once by each press of Enter or Space', async () => {
    const { store, getFocalLabel } = renderInterface([], { showList: true });
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
    const bob = await screen.findByRole('option', { name: 'Bob' });
    const user = userEvent.setup();
    const connectionCount = () => store.getState().session.network.edges.length;

    // Each key activates the person's button once. A list whose people can be
    // dragged also clicked them on Enter, so one press connected them twice.
    act(() => bob.focus());
    const counts: number[] = [];
    for (const key of ['{Enter}', '{Enter}', ' ', ' ']) {
      await user.keyboard(key);
      counts.push(connectionCount());
    }

    expect(counts).toEqual([1, 0, 1, 0]);
  });
});
