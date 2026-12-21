import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { motion, MotionConfig } from 'motion/react';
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
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
} from '@codaco/shared-consts';
import { withAnimationsEnabled } from '@codaco/vitest-config/modern/with-animations-enabled';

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

const stage: StageProps<'OneToManyDyadCensus'>['stage'] = {
  id: testId('otm1'),
  type: 'OneToManyDyadCensus',
  label: { en: 'One to Many' },
  prompts: [
    {
      id: testId('p1'),
      text: { en: 'Prompt one' },
      createEdge: EDGE_TYPE,
      focalTypes: [NODE_TYPE],
      listedTypes: [NODE_TYPE],
    },
    {
      id: testId('p2'),
      text: { en: 'Prompt two' },
      createEdge: EDGE_TYPE,
      focalTypes: [NODE_TYPE],
      listedTypes: [NODE_TYPE],
    },
  ],
};

const stageWith = (
  removeAfterConsideration: boolean,
): StageProps<'OneToManyDyadCensus'>['stage'] => ({
  ...stage,
  prompts: stage.prompts.map((prompt) => ({
    ...prompt,
    removeAfterConsideration,
  })),
});

const codebook = {
  node: {
    [NODE_TYPE]: withDefaultNodeLabel({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: {
        [NAME_VAR]: { name: 'name', type: 'text' },
      },
    }),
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

/**
 * The width of the screen, in px, that media queries about a minimum width
 * are answered for; every other media query does not match. jsdom has no
 * matchMedia, and the stage sizes the focal node by the width of the screen.
 */
let screenWidth = 1280;
const matchesQuery = (query: string) => {
  const match = /\((?:min-width:\s*|width\s*>=\s*)(\d+)px\)/.exec(query);
  return match ? screenWidth >= Number(match[1]) : false;
};

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubObserver);
  vi.stubGlobal('IntersectionObserver', StubObserver);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matchesQuery(query),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const NODE_NAMES = ['Alice', 'Bob', 'Carol'];

// Each person's id is `n` and their place in the list of names, from 1.
const makeNodes = (names: string[]) =>
  names.map((name, index) => ({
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
  /** The people in the network, in the order they were added. */
  names?: string[];
  removeAfterConsideration?: boolean;
  /** Reduces motion, as the participant's setting does. */
  reducedMotion?: boolean;
};

function renderInterface(
  edges: NcEdge[] = [],
  {
    showList = false,
    names = NODE_NAMES,
    removeAfterConsideration = false,
    reducedMotion = false,
  }: RenderOptions = {},
) {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes: makeNodes(names),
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
        stages: [stageWith(removeAfterConsideration)],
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
    stage: stageWith(removeAfterConsideration),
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
                    <MotionConfig
                      reducedMotion={reducedMotion ? 'always' : 'never'}
                    >
                      {showList ? (
                        <motion.div initial="initial" animate="animate">
                          {children}
                        </motion.div>
                      ) : (
                        children
                      )}
                    </MotionConfig>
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

  // The focal person is the one in the header joined to the list. While one
  // focal person leaves and the next arrives both are there, the one arriving
  // last.
  const getFocalLabel = () =>
    [...container.querySelectorAll('[data-slide-header] button')]
      .at(-1)
      ?.getAttribute('aria-label') ?? null;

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

const at = (clientX: number) => ({
  pointerId: 1,
  pointerType: 'mouse',
  button: 0,
  clientX,
  clientY: 100,
});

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

const FOUR_NAMES = ['Alice', 'Bob', 'Carol', 'Dave'];

const connection = (id: string, from: string, to: string) =>
  ({
    [entityPrimaryKeyProperty]: id,
    type: EDGE_TYPE,
    from,
    to,
    [entityAttributesProperty]: {},
  }) as unknown as NcEdge;

/**
 * Every stored connection as the ids of the two people it joins, in either
 * direction, so a connection stored twice appears twice.
 */
const byText = (a: string, b: string) => a.localeCompare(b);

const pairsIn = (store: ReturnType<typeof renderInterface>['store']) =>
  store
    .getState()
    .session.network.edges.map(({ from, to }) =>
      [from, to].toSorted(byText).join('-'),
    )
    .toSorted(byText);

// jsdom draws nothing, so no label is ever too long for its node. Here Bob's
// label measures as clipped, so focus or a hold reveals it in full, and every
// other label fits.
const CLIPPED_LABEL_METRICS = {
  clientWidth: 80,
  scrollWidth: 80,
  clientHeight: 20,
  scrollHeight: 200,
} as const;
const FITTING_LABEL_METRICS = {
  clientWidth: 80,
  scrollWidth: 80,
  clientHeight: 20,
  scrollHeight: 20,
} as const;

const getRevealedLabel = () =>
  document.querySelector('[data-base-ui-portal] [data-open][role="tooltip"]');

describe('OneToManyDyadCensus selecting the people listed', () => {
  // The tap and range tests press people with the pointer; see the stubs in
  // 'OneToManyDyadCensus target people'.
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

  const focusPerson = async (name: string) => {
    const person = await screen.findByRole('option', { name });
    act(() => person.focus());
    return person;
  };

  it.each(['Control', 'Meta'])(
    'are all connected by %s+A, and nobody already connected is connected again',
    async (modifier) => {
      const { store, getFocalLabel } = renderInterface(
        [connection('e1', 'n1', 'n2')],
        { showList: true, names: FOUR_NAMES },
      );
      await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
      await focusPerson('Bob');

      await userEvent.setup().keyboard(`{${modifier}>}a{/${modifier}}`);

      await waitFor(() =>
        expect(pairsIn(store)).toEqual(['n1-n2', 'n1-n3', 'n1-n4']),
      );
    },
  );

  it('are all disconnected by Escape, which leaves every other connection alone', async () => {
    const { store, getFocalLabel } = renderInterface(
      [
        connection('e1', 'n1', 'n2'),
        // Stored the other way round, from Carol to Alice.
        connection('e2', 'n3', 'n1'),
        // Bob and Carol, which does not involve Alice.
        connection('e3', 'n2', 'n3'),
      ],
      { showList: true },
    );
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
    await focusPerson('Bob');

    await userEvent.setup().keyboard('{Escape}');

    expect(pairsIn(store)).toEqual(['n2-n3']);
  });

  it('leave connections to people already considered alone, when all are selected and when all are cleared', async () => {
    // Alice was considered first, and connected to Bob. Once Bob is the focal
    // person, she is no longer listed.
    const { store, getFocalLabel, navigate } = renderInterface(
      [connection('e1', 'n1', 'n2')],
      { showList: true, names: FOUR_NAMES, removeAfterConsideration: true },
    );
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
    await navigate('forwards');
    await waitFor(() =>
      expect(screen.queryByRole('option', { name: 'Alice' })).toBeNull(),
    );
    await screen.findByRole('option', { name: 'Dave' });
    await focusPerson('Carol');
    const user = userEvent.setup();

    await user.keyboard('{Control>}a{/Control}');
    await waitFor(() =>
      expect(pairsIn(store)).toEqual(['n1-n2', 'n2-n3', 'n2-n4']),
    );

    await user.keyboard('{Escape}');
    expect(pairsIn(store)).toEqual(['n1-n2']);
  });

  it.each(['Enter', ' '])(
    'are connected once by %j held down, which repeats its keydown',
    async (key) => {
      const { store, getFocalLabel } = renderInterface([], { showList: true });
      await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
      const bob = await focusPerson('Bob');
      // Each keydown is its own event, as it is in a browser.
      const keyDown = async (init: { repeat?: boolean } = {}) => {
        await act(async () => {
          fireEvent.keyDown(bob, { key, ...init });
        });
      };

      await keyDown();
      await keyDown({ repeat: true });
      await act(async () => {
        fireEvent.keyUp(bob, { key });
      });

      expect(pairsIn(store)).toEqual(['n1-n2']);
    },
  );

  it('are connected as a range by a tap with Shift held', async () => {
    const { store, getFocalLabel } = renderInterface([], {
      showList: true,
      names: FOUR_NAMES,
    });
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
    const tap = async (name: string, init: { shiftKey?: boolean } = {}) => {
      const person = screen.getByRole('option', { name });
      await act(async () => {
        fireEvent.pointerDown(person, { ...at(100), ...init });
        fireEvent.pointerUp(person, { ...at(100), ...init });
        fireEvent.click(person, init);
      });
    };
    await screen.findByRole('option', { name: 'Dave' });

    await tap('Bob');
    await tap('Dave', { shiftKey: true });

    await waitFor(() =>
      expect(pairsIn(store)).toEqual(['n1-n2', 'n1-n3', 'n1-n4']),
    );
  });

  it('are disconnected from the end of a range that a tap with Shift held reverses', async () => {
    const { store, getFocalLabel } = renderInterface([], {
      showList: true,
      names: FOUR_NAMES,
    });
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
    const tap = async (name: string, init: { shiftKey?: boolean } = {}) => {
      const person = screen.getByRole('option', { name });
      await act(async () => {
        fireEvent.pointerDown(person, { ...at(100), ...init });
        fireEvent.pointerUp(person, { ...at(100), ...init });
        fireEvent.click(person, init);
      });
    };
    await screen.findByRole('option', { name: 'Dave' });

    await tap('Bob');
    await tap('Dave', { shiftKey: true });
    await waitFor(() =>
      expect(pairsIn(store)).toEqual(['n1-n2', 'n1-n3', 'n1-n4']),
    );

    await tap('Carol', { shiftKey: true });
    await waitFor(() => expect(pairsIn(store)).toEqual(['n1-n2', 'n1-n3']));
  });

  it('are announced as selected together, in a list that allows several to be selected', async () => {
    const { getFocalLabel } = renderInterface(
      [connection('e1', 'n1', 'n2'), connection('e2', 'n1', 'n3')],
      { showList: true },
    );
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
    await screen.findByRole('option', { name: 'Carol' });

    expect(
      screen.getByRole('listbox', { name: 'Target nodes' }),
    ).toHaveAttribute('aria-multiselectable', 'true');
    expect(screen.getByRole('option', { name: 'Bob' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('option', { name: 'Carol' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('are announced as not selected when they are not connected', async () => {
    const { getFocalLabel } = renderInterface([], { showList: true });
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));

    expect(await screen.findByRole('option', { name: 'Bob' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
  });

  it('are disconnected by a tap when already connected, and connected once by the next tap', async () => {
    const { store, getFocalLabel } = renderInterface(
      [connection('e1', 'n1', 'n2')],
      { showList: true },
    );
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
    await screen.findByRole('option', { name: 'Bob' });
    const tapBob = async () => {
      const bob = screen.getByRole('option', { name: 'Bob' });
      await act(async () => {
        fireEvent.pointerDown(bob, at(100));
        fireEvent.pointerUp(bob, at(100));
        fireEvent.click(bob);
      });
    };

    await tapBob();
    expect(pairsIn(store)).toEqual([]);

    await tapBob();
    await waitFor(() => expect(pairsIn(store)).toEqual(['n1-n2']));
  });

  describe('with a label too long for its node', () => {
    beforeEach(() => {
      for (const metric of Object.keys(CLIPPED_LABEL_METRICS)) {
        const key = metric as keyof typeof CLIPPED_LABEL_METRICS;
        Object.defineProperty(HTMLSpanElement.prototype, metric, {
          configurable: true,
          get(this: HTMLSpanElement) {
            return this.textContent?.includes('Bob')
              ? CLIPPED_LABEL_METRICS[key]
              : FITTING_LABEL_METRICS[key];
          },
        });
      }
    });

    afterEach(() => {
      for (const metric of Object.keys(CLIPPED_LABEL_METRICS)) {
        Reflect.deleteProperty(HTMLSpanElement.prototype, metric);
      }
    });

    it('keeps every connection when Escape closes the revealed label, and clears them on the next Escape', async () => {
      const { store, getFocalLabel } = renderInterface(
        [connection('e1', 'n1', 'n2'), connection('e2', 'n1', 'n3')],
        { showList: true },
      );
      await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
      await focusPerson('Bob');
      await waitFor(() => expect(getRevealedLabel()).toHaveTextContent('Bob'));
      const user = userEvent.setup();

      await user.keyboard('{Escape}');
      await waitFor(() => expect(getRevealedLabel()).toBeNull());
      expect(pairsIn(store)).toEqual(['n1-n2', 'n1-n3']);

      await user.keyboard('{Escape}');
      expect(pairsIn(store)).toEqual([]);
    });

    it('keeps every connection when Escape closes a label revealed by a hold while another person has focus', async () => {
      const { store, getFocalLabel } = renderInterface(
        [connection('e1', 'n1', 'n2'), connection('e2', 'n1', 'n3')],
        { showList: true },
      );
      await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
      await focusPerson('Carol');
      // Pressing a button does not focus it in every browser (Safari, and
      // Firefox on macOS), so focus stays with Carol.
      const bob = screen.getByRole('option', { name: 'Bob' });
      fireEvent.pointerDown(bob, at(100));
      // The label is revealed once the press has been held long enough.
      await waitFor(() => expect(getRevealedLabel()).toHaveTextContent('Bob'), {
        timeout: 2000,
      });
      expect(screen.getByRole('option', { name: 'Carol' })).toHaveFocus();
      const user = userEvent.setup();

      await user.keyboard('{Escape}');
      await waitFor(() => expect(getRevealedLabel()).toBeNull());
      expect(pairsIn(store)).toEqual(['n1-n2', 'n1-n3']);

      await user.keyboard('{Escape}');
      expect(pairsIn(store)).toEqual([]);
    });
  });
});

/** The people in the header joined to the list, by name, in DOM order. */
const headerPeople = () =>
  [...document.querySelectorAll('[data-slide-header] button')].map((button) =>
    button.getAttribute('aria-label'),
  );

/** The element that moves a person in the header as they come and go. */
const headerPerson = (name: string) => {
  const button = [
    ...document.querySelectorAll<HTMLElement>('[data-slide-header] button'),
  ].find((element) => element.getAttribute('aria-label') === name);
  if (!button) throw new Error(`${name} is not in the header.`);
  const mover = button.closest<HTMLElement>('[data-slide-header] > div');
  if (!mover) throw new Error(`${name} has no element that moves them.`);
  return mover;
};

/**
 * The radius of the disc that joins the header to the card: the person's
 * radius and the ring around it while joined, nothing once let go. jsdom
 * measures the person as 0 px, so the joined radius is the ring alone.
 */
const JOINED_RADIUS = 14;
const joinRadius = () => {
  const disc = document.querySelector('[data-slide-header] svg circle');
  if (!disc) throw new Error('The join is not drawn.');
  return Number(disc.getAttribute('r'));
};

/** Runs the microtasks and React updates queued so far, and no timers. */
const flushMicrotasks = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

/**
 * Every element measures as this size inside, the stage that the focal person
 * and the card share included.
 */
const measureAs = (width: number, height: number) => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => width,
  });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => height,
  });
};

/** Every element measures as this size outside, the focal person included. */
const sizeAs = (size: number) => {
  for (const side of ['offsetWidth', 'offsetHeight']) {
    Object.defineProperty(HTMLElement.prototype, side, {
      configurable: true,
      get: () => size,
    });
  }
};

// jsdom defines the outer size on HTMLElement itself, and the inner size on
// Element, so the sizes that HTMLElement had before are put back.
const SIDES = ['clientWidth', 'clientHeight', 'offsetWidth', 'offsetHeight'];
const measuredSides = new Map(
  SIDES.map((side) => [
    side,
    Object.getOwnPropertyDescriptor(HTMLElement.prototype, side),
  ]),
);
const forgetMeasurements = () => {
  for (const [side, descriptor] of measuredSides) {
    if (descriptor) {
      Object.defineProperty(HTMLElement.prototype, side, descriptor);
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, side);
    }
  }
  document.documentElement.removeAttribute('dir');
};

describe('OneToManyDyadCensus joined layout', () => {
  afterEach(forgetMeasurements);

  // The join is drawn towards the card's start edge, turned a quarter to reach
  // its top edge instead, and mirrored to reach a start edge on the right.
  const joinFacing = () =>
    document
      .querySelector('[data-slide-header] svg g')
      ?.getAttribute('transform') ?? '';
  const TOP_EDGE = 'rotate(90)';

  // Whatever the shape of the stage, the focal person is above the card, as
  // in the original census. The per-person form puts the person beside the
  // card while there is room for them beside the centred card; the census
  // never does.
  it.each([
    ['wider than it is tall', 1200, 700],
    ['taller than it is wide', 700, 1200],
    ['square', 900, 900],
  ])(
    'joins the focal person to the top edge of the card when the stage is %s',
    async (_, width, height) => {
      measureAs(width, height);
      const { getFocalLabel } = renderInterface();
      await waitFor(() => expect(getFocalLabel()).toBe('Alice'));

      expect(joinFacing()).toContain(TOP_EDGE);
      expect(joinFacing()).not.toContain('scale(-1 1)');
    },
  );

  it('joins the focal person to the top edge of the card in a right-to-left layout, even when the stage is wider than it is tall', async () => {
    measureAs(1200, 700);
    document.documentElement.setAttribute('dir', 'rtl');
    const { getFocalLabel } = renderInterface();
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));

    expect(joinFacing()).toContain(TOP_EDGE);
    expect(joinFacing()).not.toContain('scale(-1 1)');
  });

  it('keeps the list in place between focal people, changing only who is selected', async () => {
    const { getFocalLabel, navigate } = renderInterface(
      [connection('e1', 'n1', 'n3')],
      { showList: true },
    );
    await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
    const list = screen.getByRole('listbox', { name: 'Target nodes' });
    const carol = await screen.findByRole('option', { name: 'Carol' });
    expect(carol).toHaveAttribute('aria-selected', 'true');

    await navigate('forwards');
    await waitFor(() => expect(getFocalLabel()).toBe('Bob'));

    expect(screen.getByRole('listbox', { name: 'Target nodes' })).toBe(list);
    expect(screen.getByRole('option', { name: 'Carol' })).toBe(carol);
    expect(carol).toHaveAttribute('aria-selected', 'false');
  });
});

describe('OneToManyDyadCensus focal node size', () => {
  afterEach(() => {
    screenWidth = 1280;
  });

  /** The classes that set a node's size, at every breakpoint. */
  const sizeClasses = (element: Element) =>
    [...element.classList].filter((name) => /(^|:)size-/.test(name)).toSorted();

  /** The scale that an element is drawn at, from its transform. */
  const drawnScale = (element: HTMLElement) => {
    const match = /scale\(([\d.]+)\)/.exec(element.style.transform);
    return match ? Number(match[1]) : 1;
  };

  // An `sm` node is 96 px across. An `md` node is 112 px across below
  // Tailwind's tablet-portrait breakpoint (768 px), and 128 px from it.
  it.each([
    ['below the tablet-portrait breakpoint', 767, 112 / 96],
    ['at the tablet-portrait breakpoint', 768, 128 / 96],
    ['above the tablet-portrait breakpoint', 1440, 128 / 96],
  ])(
    'draws the focal node at the size of the nodes listed, scaled up to the size of an md node, %s',
    async (_, width, scale) => {
      screenWidth = width;
      renderInterface([], { showList: true });
      const listed = await screen.findByRole('option', { name: 'Carol' });
      const focal = document.querySelector<HTMLElement>(
        '[data-slide-header] button',
      );
      if (!focal) throw new Error('No focal node is shown.');

      // Its label is laid out as it is in the list, so it breaks its lines
      // in the same places in both.
      expect(sizeClasses(listed)).not.toEqual([]);
      expect(sizeClasses(focal)).toEqual(sizeClasses(listed));
      expect(drawnScale(focal)).toBeCloseTo(scale, 4);
    },
  );
});

describe('OneToManyDyadCensus focal people coming and going', () => {
  // The focal person is joined to the top of the card, and moves across it.
  // Moving on, they arrive from the reading end.
  const ACROSS = 'translateX';

  afterEach(forgetMeasurements);

  it.each([
    ['taller than it is wide', 700, 1200],
    ['wider than it is tall', 1200, 700],
  ])(
    'grows the first focal person into place where they will stay, when the stage is %s',
    async (_, width, height) => {
      await withAnimationsEnabled(async () => {
        measureAs(width, height);
        renderInterface();
        await waitFor(() => expect(headerPeople()).toEqual(['Alice']));

        expect(headerPerson('Alice').style.opacity).toBe('0');
        expect(headerPerson('Alice').style.transform).toBe('scale(0.6)');
      });
    },
  );

  it('moves a focal person who was listed out of the list, rather than bringing them in along the join', async () => {
    await withAnimationsEnabled(async () => {
      const { navigate } = renderInterface();
      await waitFor(() => expect(headerPeople()).toEqual(['Alice']));

      await navigate('forwards');

      // Bob arrives as he is: the layout animation that he shares with his
      // place in the list moves him.
      expect(headerPeople()).toContain('Bob');
      expect(headerPerson('Bob').style.opacity).not.toBe('0');
      expect(headerPerson('Bob').style.transform).not.toContain(ACROSS);
    });
  });

  it('moves a focal person who is listed again into the list at once, rather than leaving where they are', async () => {
    await withAnimationsEnabled(async () => {
      const { navigate } = renderInterface();
      await waitFor(() => expect(headerPeople()).toEqual(['Alice']));

      await navigate('forwards');
      await flushMicrotasks();

      // Alice is listed again, and her place in the list takes her there.
      expect(headerPeople()).toEqual(['Bob']);
    });
  });

  it('lets a focal person who is not listed again leave where they are', async () => {
    await withAnimationsEnabled(async () => {
      const { navigate } = renderInterface([], {
        removeAfterConsideration: true,
      });
      await waitFor(() => expect(headerPeople()).toEqual(['Alice']));

      await navigate('forwards');
      await flushMicrotasks();

      // Alice has been considered and leaves the list: she shrinks away
      // where she is, which has not yet begun.
      expect(headerPeople()).toEqual(['Alice', 'Bob']);
      await waitFor(() => expect(headerPeople()).toEqual(['Bob']));
    });
  });

  it('brings a focal person who was not listed in along the join from the Back side, moving back', async () => {
    await withAnimationsEnabled(async () => {
      const { navigate } = renderInterface([], {
        removeAfterConsideration: true,
      });
      await waitFor(() => expect(headerPeople()).toEqual(['Alice']));
      await navigate('forwards');
      await waitFor(() => expect(headerPeople()).toEqual(['Bob']));

      // Alice was not listed while Bob was focal.
      await navigate('backwards');

      expect(headerPerson('Alice').style.opacity).toBe('0');
      expect(headerPerson('Alice').style.transform).toContain(
        `${ACROSS}(-56px)`,
      );
    });
  });

  it('fades people in and out in place with reduced motion, even those who were listed', async () => {
    await withAnimationsEnabled(async () => {
      const { navigate } = renderInterface([], { reducedMotion: true });
      await waitFor(() => expect(headerPeople()).toEqual(['Alice']));
      await waitFor(() =>
        expect(headerPerson('Alice').style.opacity).toBe('1'),
      );

      await navigate('forwards');
      await flushMicrotasks();

      // Alice fades out where she is, and Bob fades in without moving.
      expect(headerPeople()).toEqual(['Alice', 'Bob']);
      expect(headerPerson('Bob').style.opacity).toBe('0');
      expect(headerPerson('Bob').style.transform).not.toContain(ACROSS);
      await waitFor(() => expect(headerPeople()).toEqual(['Bob']));
    });
  });

  it('lets go of each focal person and takes hold of the next', async () => {
    await withAnimationsEnabled(async () => {
      const { navigate } = renderInterface();
      await waitFor(() => expect(joinRadius()).toBe(JOINED_RADIUS));

      await navigate('forwards');

      await waitFor(() => expect(joinRadius()).toBe(0));
      await waitFor(() => expect(joinRadius()).toBe(JOINED_RADIUS));
    });
  });

  /**
   * Every radius that the disc is drawn at from now on. The focal person is
   * 96 px across, so the disc is hidden behind them at a radius of 36 px.
   */
  const recordJoinRadii = () => {
    const disc = document.querySelector('[data-slide-header] svg circle');
    if (!disc) throw new Error('The join is not drawn.');
    const radii: number[] = [];
    const observer = new MutationObserver(() => {
      radii.push(Number(disc.getAttribute('r')));
    });
    observer.observe(disc, { attributes: true, attributeFilter: ['r'] });
    return { radii, stop: () => observer.disconnect() };
  };
  const PERSON_SIZE = 96;
  const HIDDEN_RADIUS = PERSON_SIZE / 2 - 12;
  const shownWithNobody = (radii: number[]) =>
    radii.filter((r) => r > 0 && r < HIDDEN_RADIUS);

  it('lets go of a focal person who moves into the list as they go, leaving no disc behind', async () => {
    await withAnimationsEnabled(async () => {
      sizeAs(PERSON_SIZE);
      const { navigate } = renderInterface();
      await waitFor(() => expect(joinRadius()).toBe(PERSON_SIZE / 2 + 14));
      const { radii, stop } = recordJoinRadii();

      await navigate('forwards');
      await waitFor(() => expect(joinRadius()).toBe(0));
      stop();

      // Alice moves to her place in the list at once: the disc shrinks to
      // nothing rather than to where she was.
      expect(shownWithNobody(radii)).not.toEqual([]);
    });
  });

  it('lets go of a focal person who leaves where they are by going behind them', async () => {
    await withAnimationsEnabled(async () => {
      sizeAs(PERSON_SIZE);
      const { navigate } = renderInterface([], {
        removeAfterConsideration: true,
      });
      await waitFor(() => expect(joinRadius()).toBe(PERSON_SIZE / 2 + 14));
      const { radii, stop } = recordJoinRadii();

      await navigate('forwards');
      await waitFor(() => expect(joinRadius()).toBe(0));
      stop();

      expect(radii).not.toEqual([]);
      expect(shownWithNobody(radii)).toEqual([]);
    });
  });

  it.each([
    ['skipped', false],
    ['reduced', true],
  ])(
    'holds the focal person from the start, with motion %s',
    async (_, reducedMotion) => {
      const run = async () => {
        renderInterface([], { reducedMotion });
        await waitFor(() => expect(headerPeople()).toEqual(['Alice']));
        expect(joinRadius()).toBe(JOINED_RADIUS);
      };
      // Unit tests skip motion unless a test enables it.
      await (reducedMotion ? withAnimationsEnabled(run) : run());
    },
  );
});

describe('OneToManyDyadCensus people listed coming and going', () => {
  it('keeps a person in the list while they leave it to become focal, and moves the person who was focal into it at their own size', async () => {
    await withAnimationsEnabled(async () => {
      const { getFocalLabel, navigate } = renderInterface([], {
        showList: true,
      });
      await waitFor(() => expect(getFocalLabel()).toBe('Alice'));
      await screen.findByRole('option', { name: 'Carol' });
      // Bob's place in the list is hidden while he moves out of it.
      const listed = () =>
        screen
          .getAllByRole('option', { hidden: true })
          .map((option) => option.getAttribute('aria-label'));
      expect(listed()).toEqual(['Bob', 'Carol']);

      await navigate('forwards');
      await flushMicrotasks();

      // Bob is focal, and his place in the list is still there as it goes.
      // (In jsdom it never finishes going: it shares Bob's layout id, and
      // jsdom has no layout to finish the animation.)
      expect(listed()).toContain('Bob');
      // Alice moves into her place in the list from the focal place: the
      // layout animation that the two places share moves her, and the list
      // neither grows nor fades her in as well.
      const alice = screen.getByRole('option', { name: 'Alice', hidden: true });
      const place = alice.closest('[data-stagger-item]')?.parentElement;
      expect(place?.style.opacity).toBe('1');
      expect(place?.style.transform).not.toContain('scale');
    });
  });
});
