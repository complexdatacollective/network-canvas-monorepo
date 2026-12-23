import { configureStore } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { useEffect } from 'react';
import { Provider } from 'react-redux';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoreApi } from 'zustand';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { type DndStore, DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { useDndStoreApi } from '@codaco/fresco-ui/dnd/DndStoreProvider';
import {
  asEntityAttributeReference,
  type Codebook,
  dynamicValueNameFor,
  type Label,
  type NodeDefinition,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';
import BinSelectAnnouncer from '../../../components/BinSelectAnnouncer';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import type { ProtocolPayload } from '../../../contract/types';
import { StageDynamicValues } from '../../../dynamicValues/DynamicValueScope';
import { InterviewI18nProvider } from '../../../i18n/InterviewI18nProvider';
import { createSoundSpy } from '../../../sounds/__tests__/soundSpy';
import { InteractionSoundsProvider } from '../../../sounds/InteractionSounds';
import protocol from '../../../store/modules/protocol';
import session, {
  type SessionState,
  updateNode,
} from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type { StageProps } from '../../../types';
import { TestInterviewAssets } from '../../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import OrdinalBin from '../OrdinalBin';

const { track } = vi.hoisted(() => ({ track: vi.fn() }));

vi.mock('../../../hooks/useCelebrate', () => ({
  useCelebrate: () => vi.fn(),
}));

vi.mock('../../../analytics/useTrack', () => ({
  useTrack: () => track,
  useCaptureException: () => vi.fn(),
}));

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// jsdom has no IntersectionObserver; drag mode's drop targets need one.
class ImmediateIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds: readonly number[] = [];
  private callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
  }

  observe(target: Element) {
    setTimeout(() => {
      const bounds = target.getBoundingClientRect();
      this.callback(
        [
          {
            target,
            isIntersecting: true,
            intersectionRatio: 1,
            boundingClientRect: bounds,
            intersectionRect: bounds,
            rootBounds: null,
            time: 0,
          },
        ],
        this,
      );
    }, 0);
  }

  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver);
  vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver);
  // jsdom has no matchMedia; the bins ask whether the screen is portrait.
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
  vi.stubGlobal('scrollTo', vi.fn());
});

beforeEach(() => {
  track.mockClear();
});

const NODE_TYPE = testTypeId('person');
const NAME_VAR = testVariableId('name');
const CLOSENESS_VAR = testVariableId('closeness');
const STAGE_ID = testId('ordinal-bin-stage');
const PROMPT_ID = testId('prompt-1');
/** The name text gives the label of the node being placed. */
const NODE_LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });

const person = (id: string, name: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: NODE_TYPE,
  [entityAttributesProperty]: { [NAME_VAR]: name },
});

const codebook: Codebook = {
  node: {
    [NODE_TYPE]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: {
        [NAME_VAR]: { name: 'name', type: 'text', component: 'Text' },
        [CLOSENESS_VAR]: {
          name: 'Closeness',
          type: 'ordinal',
          component: 'LikertScale',
          options: [
            {
              id: testId('option distant'),
              label: { en: 'Distant' },
              value: 1,
            },
            { id: testId('option close'), label: { en: 'Close' }, value: 2 },
          ],
        },
      },
    }),
  },
  edge: {},
  ego: { variables: {} },
};

type Mode = 'drag' | 'select';

type StageOptions = {
  sortByName?: boolean;
  /** Prompt text naming the person being placed, by `{node_label}`. */
  namingFocal?: string;
  /** The person type's Label, in place of the starting Label. */
  typeLabel?: Label;
};

const buildStage = (
  mode: Mode,
  { sortByName = false, namingFocal }: StageOptions = {},
): StageProps<'OrdinalBin'>['stage'] => ({
  id: STAGE_ID,
  type: 'OrdinalBin',
  label: 'Rate people',
  subject: { entity: 'node', types: [NODE_TYPE] },
  ...(mode === 'select' && { behaviours: { interactionMode: 'select' } }),
  prompts: [
    {
      id: PROMPT_ID,
      text: { en: namingFocal ?? 'How close?' },
      variable: asEntityAttributeReference(CLOSENESS_VAR),
      color: 'ord-color-seq-1',
      ...(sortByName && {
        bucketSortOrder: [
          {
            id: testId('sort-name'),
            property: asEntityAttributeReference(NAME_VAR),
            direction: 'asc',
          },
        ],
      }),
    },
  ],
});

const defaultNodes = () => [
  person('a', 'Ann'),
  person('b', 'Ben'),
  person('c', 'Cal'),
];

const buildSession = (nodes: NcNode[] = defaultNodes()): SessionState => ({
  id: 'session',
  startTime: '2024-01-01T00:00:00.000Z',
  finishTime: null,
  exportTime: null,
  lastUpdated: '2024-01-01T00:00:00.000Z',
  network: {
    ego: { [entityPrimaryKeyProperty]: 'ego', [entityAttributesProperty]: {} },
    nodes,
    edges: [],
  },
});

const codebookWithLabel = (label: Label | undefined): Codebook =>
  label === undefined
    ? codebook
    : {
        ...codebook,
        node: { [NODE_TYPE]: { ...codebook.node![NODE_TYPE]!, label } },
      };

const buildProtocol = (
  mode: Mode,
  options?: StageOptions,
): ProtocolPayload => ({
  id: 'protocol',
  hash: 'hash',
  importedAt: '2024-01-01T00:00:00.000Z',
  assets: [],
  name: 'Test protocol',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: codebookWithLabel(options?.typeLabel),
  stages: [buildStage(mode, options)],
});

function CaptureDndStore({
  onStore,
}: {
  onStore: (store: StoreApi<DndStore>) => void;
}) {
  const store = useDndStoreApi();
  useEffect(() => {
    onStore(store);
  }, [store, onStore]);
  return null;
}

function renderStage(
  mode: Mode,
  nodes?: NcNode[],
  options?: StageOptions,
  sounds = createSoundSpy(),
) {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: buildSession(nodes),
      protocol: buildProtocol(mode, options),
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }).concat(
        sounds.middleware,
      ),
  });

  let dndStore: StoreApi<DndStore> | null = null;

  const view = render(
    <InterviewI18nProvider>
      <TestProtocolLocalization>
        <Provider store={store}>
          <TestInterviewAssets>
            <CurrentStepProvider currentStep={0} onStepChange={vi.fn()}>
              <DialogProvider>
                <DndStoreProvider>
                  <InteractionSoundsProvider engine={sounds.engine}>
                    <CaptureDndStore
                      onStore={(s) => {
                        dndStore = s;
                      }}
                    />
                    <StageDynamicValues stage={buildStage(mode, options)}>
                      <OrdinalBin
                        stage={buildStage(mode, options)}
                        getNavigationHelpers={() => ({
                          moveForward: () => {},
                          moveBackward: () => {},
                        })}
                      />
                    </StageDynamicValues>
                  </InteractionSoundsProvider>
                </DndStoreProvider>
              </DialogProvider>
            </CurrentStepProvider>
          </TestInterviewAssets>
        </Provider>
      </TestProtocolLocalization>
    </InterviewI18nProvider>,
  );

  const attributesOf = (id: string) =>
    store
      .getState()
      .session.network?.nodes.find(
        (node: NcNode) => node[entityPrimaryKeyProperty] === id,
      )?.[entityAttributesProperty];

  return { store, view, getDndStore: () => dndStore!, attributesOf };
}

const startDragOf = (
  getDndStore: () => StoreApi<DndStore>,
  ...nodes: NcNode[]
) =>
  act(() => {
    getDndStore()
      .getState()
      .startDrag(
        {
          id: nodes[0]![entityPrimaryKeyProperty],
          type: 'NODE',
          items: nodes,
          sourceIds: nodes.map((node) => node[entityPrimaryKeyProperty]),
          mode: 'pointer',
          _sourceZone: null,
        },
        { x: 0, y: 0, width: 10, height: 10 },
      );
  });

const binListZone = (index: number) =>
  `ORDBIN_NODE_LIST_${STAGE_ID}_${PROMPT_ID}_${index}-container`;

// The drawer comes on screen closed and shows its people once it has opened.
const drawerOpened = () => screen.findByTestId('node-drawer-nodes');

const announcement = (name: string) =>
  screen.findAllByText(`Choose where ${name} belongs.`);

describe('OrdinalBin in select mode (#1652)', () => {
  it('plays the drop sound once when a person is placed, and nothing else', async () => {
    const sounds = createSoundSpy();
    const { attributesOf } = renderStage(
      'select',
      undefined,
      undefined,
      sounds,
    );

    await announcement('Ann');
    fireEvent.click(screen.getByRole('button', { name: 'Place Ann in Close' }));
    await waitFor(() => expect(attributesOf('a')?.[CLOSENESS_VAR]).toBe(2));
    await announcement('Ben');

    expect(sounds.play.mock.calls).toEqual([['toggle-on']]);
  });

  it('places the focal person in the tapped bin and moves on to the next', async () => {
    const { attributesOf } = renderStage('select');

    await announcement('Ann');
    await drawerOpened();
    // The person being placed is shown once, selected in the drawer.
    expect(screen.getAllByText('Ann')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Ann' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Place Ann in Close' }));

    await waitFor(() => expect(attributesOf('a')?.[CLOSENESS_VAR]).toBe(2));
    await announcement('Ben');
    expect(screen.getByRole('button', { name: 'Ben' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(track).toHaveBeenCalledWith('node_binned', {
      node_id: 'a',
      node_type_index: 0,
      bin_index: 1,
      interaction_mode: 'select',
    });
  });

  it('names the person being placed in the prompt, and its other version once everyone is placed', async () => {
    // The prompt's natural sentence, without the marks around its values.
    const prompt = () => screen.getByTestId('prompt').getAttribute('title');
    renderStage('select', [person('a', 'Ann'), person('b', 'Ben')], {
      namingFocal: `{${NODE_LABEL}, select, missing {Everyone is placed.} other {How close is {${NODE_LABEL}}?}}`,
    });

    await announcement('Ann');
    expect(prompt()).toBe('How close is Ann?');
    fireEvent.click(screen.getByRole('button', { name: 'Place Ann in Close' }));
    await announcement('Ben');
    expect(prompt()).toBe('How close is Ben?');
    // Choosing someone else names them instead.
    fireEvent.click(await screen.findByRole('option', { name: 'Ann' }));
    await announcement('Ann');
    expect(prompt()).toBe('How close is Ann?');
    fireEvent.click(
      screen.getByRole('button', { name: 'Place Ann in Distant' }),
    );
    await announcement('Ben');
    fireEvent.click(screen.getByRole('button', { name: 'Place Ben in Close' }));
    await waitFor(() => expect(prompt()).toBe('Everyone is placed.'));
  });

  it('names a person whose Label comes out blank in plain words', async () => {
    // A Label that shows only the closeness, which nobody has yet.
    const closeness = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: CLOSENESS_VAR,
    });
    renderStage('select', [person('a', 'Ann')], {
      typeLabel: { en: `{${closeness}}` },
    });

    await announcement('this item');
    await drawerOpened();
    expect(
      screen.getByRole('button', { name: 'Item without a name' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: 'Place this item in Close' }),
    ).toBeInTheDocument();
  });

  it('writes what dropping the same person on the same bin writes', async () => {
    const selected = renderStage('select');
    await announcement('Ann');
    fireEvent.click(screen.getByRole('button', { name: 'Place Ann in Close' }));
    await waitFor(() =>
      expect(selected.attributesOf('a')?.[CLOSENESS_VAR]).toBe(2),
    );
    const selectedNodes = selected.store.getState().session.network?.nodes;
    selected.view.unmount();

    const sounds = createSoundSpy();
    const dragged = renderStage('drag', undefined, undefined, sounds);
    startDragOf(dragged.getDndStore, person('a', 'Ann'));
    await waitFor(() =>
      expect(
        dragged.getDndStore().getState().getDropTargetState(binListZone(1))
          ?.canDrop,
      ).toBe(true),
    );
    act(() => {
      dragged.getDndStore().getState().setActiveDropTarget(binListZone(1));
      dragged.getDndStore().getState().endDrag(true);
    });
    await waitFor(() =>
      expect(dragged.attributesOf('a')?.[CLOSENESS_VAR]).toBe(2),
    );

    expect(dragged.store.getState().session.network?.nodes).toEqual(
      selectedNodes,
    );
    // The drop is heard as it lands, through the bin's drop sound, and the
    // placement it saves adds no second sound.
    expect(sounds.play.mock.calls).toEqual([['toggle-on']]);
  });

  it('makes no sound for a drop whose placement is refused', async () => {
    const sounds = createSoundSpy();
    const dragged = renderStage('drag', undefined, undefined, sounds);
    // Someone the session does not have cannot be given an answer.
    startDragOf(dragged.getDndStore, person('z', 'Zed'));
    await waitFor(() =>
      expect(
        dragged.getDndStore().getState().getDropTargetState(binListZone(1))
          ?.canDrop,
      ).toBe(true),
    );
    await act(async () => {
      dragged.getDndStore().getState().setActiveDropTarget(binListZone(1));
      dragged.getDndStore().getState().endDrag(true);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(dragged.attributesOf('z')).toBeUndefined();
    expect(sounds.play).not.toHaveBeenCalled();
  });

  it('places everyone dropped together, past one whose placement is refused, and is heard once', async () => {
    const sounds = createSoundSpy();
    const dragged = renderStage('drag', undefined, undefined, sounds);
    // Zed is not in the session, so his placement is refused.
    startDragOf(
      dragged.getDndStore,
      person('a', 'Ann'),
      person('z', 'Zed'),
      person('c', 'Cal'),
    );
    await waitFor(() =>
      expect(
        dragged.getDndStore().getState().getDropTargetState(binListZone(1))
          ?.canDrop,
      ).toBe(true),
    );
    act(() => {
      dragged.getDndStore().getState().setActiveDropTarget(binListZone(1));
      dragged.getDndStore().getState().endDrag(true);
    });

    await waitFor(() =>
      expect(dragged.attributesOf('c')?.[CLOSENESS_VAR]).toBe(2),
    );
    expect(dragged.attributesOf('a')?.[CLOSENESS_VAR]).toBe(2);
    expect(dragged.attributesOf('b')?.[CLOSENESS_VAR]).toBeUndefined();
    expect(dragged.attributesOf('z')).toBeUndefined();
    expect(sounds.play.mock.calls).toEqual([['toggle-on']]);
  });

  it.each([
    ['drag', true],
    ['select', false],
  ] as const)(
    'in %s mode, drag sources and drop targets exist: %s',
    async (mode, present) => {
      const { getDndStore } = renderStage(mode);
      await screen.findByText('Close');

      await drawerOpened();

      // A drag source announces itself with the grab cursor at rest.
      expect(document.querySelector('[style*="cursor: grab"]') !== null).toBe(
        present,
      );

      startDragOf(getDndStore, person('a', 'Ann'));
      const canDrop = () =>
        [0, 1].map(
          (index) =>
            getDndStore().getState().getDropTargetState(binListZone(index))
              ?.canDrop ?? false,
        );
      if (present) {
        await waitFor(() => expect(canDrop()).toContain(true));
      } else {
        expect(canDrop()).toEqual([false, false]);
      }
    },
  );

  it('lets a placed person be chosen again and moved to another bin', async () => {
    const { attributesOf } = renderStage('select');

    await announcement('Ann');
    fireEvent.click(screen.getByRole('button', { name: 'Place Ann in Close' }));
    await announcement('Ben');

    fireEvent.click(await screen.findByRole('option', { name: 'Ann' }));
    await announcement('Ann');
    // The bin's list has no selection of its own, so it says who is chosen.
    expect(screen.getByRole('option', { name: 'Ann' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Place Ann in Distant' }),
    );
    await waitFor(() => expect(attributesOf('a')?.[CLOSENESS_VAR]).toBe(1));
    expect(track).toHaveBeenCalledWith('node_rebinned', {
      node_id: 'a',
      node_type_index: 0,
      from_bin_index: 1,
      to_bin_index: 0,
      interaction_mode: 'select',
    });
    await announcement('Ben');
  });

  it('records moving someone placed before the stage was left as a move', async () => {
    const placedBefore: NcNode = {
      ...person('a', 'Ann'),
      [entityAttributesProperty]: { [NAME_VAR]: 'Ann', [CLOSENESS_VAR]: 2 },
    };
    const { attributesOf } = renderStage('select', [
      placedBefore,
      person('b', 'Ben'),
    ]);

    await announcement('Ben');
    fireEvent.click(await screen.findByRole('option', { name: 'Ann' }));
    await announcement('Ann');
    fireEvent.click(
      screen.getByRole('button', { name: 'Place Ann in Distant' }),
    );

    await waitFor(() => expect(attributesOf('a')?.[CLOSENESS_VAR]).toBe(1));
    expect(track).toHaveBeenCalledWith('node_rebinned', {
      node_id: 'a',
      node_type_index: 0,
      from_bin_index: 1,
      to_bin_index: 0,
      interaction_mode: 'select',
    });
    expect(track).not.toHaveBeenCalledWith(
      'node_binned',
      expect.objectContaining({ node_id: 'a' }),
    );
  });

  it('keeps the person being placed when the drawer re-sorts', async () => {
    const { store } = renderStage('select', undefined, { sortByName: true });
    await announcement('Ann');

    // Renaming Cal sorts him first in the drawer, as an encrypted sort rule
    // does when the passphrase is entered. Ann is still the one being placed.
    await act(() =>
      store.dispatch(
        updateNode({
          nodeId: 'c',
          attributePatch: { set: { name: 'Abe' }, unset: [] },
          currentStep: 0,
        }),
      ),
    );
    expect(
      screen.getByRole('button', { name: 'Place Ann in Close' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Place Ann in Close' }));
    await announcement('Ben');
  });

  it('shows that everyone is placed once nobody is left', async () => {
    renderStage('select');

    for (const name of ['Ann', 'Ben', 'Cal']) {
      await announcement(name);
      fireEvent.click(
        screen.getByRole('button', { name: `Place ${name} in Distant` }),
      );
    }

    expect(
      await screen.findAllByText('Nothing left to place.'),
    ).not.toHaveLength(0);
  });

  it('announces the same person again on the next prompt', async () => {
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: buildSession(),
        protocol: buildProtocol('select'),
      },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false }),
    });
    const focal = person('a', 'Ann');
    const focus = (promptId: string) => (
      <InterviewI18nProvider>
        <TestProtocolLocalization>
          <Provider store={store}>
            <TestInterviewAssets>
              <CurrentStepProvider currentStep={0} onStepChange={vi.fn()}>
                <BinSelectAnnouncer node={focal} promptId={promptId} />
              </CurrentStepProvider>
            </TestInterviewAssets>
          </Provider>
        </TestProtocolLocalization>
      </InterviewI18nProvider>
    );

    // The hint under the node says the same; the live region's copy is the
    // one inside the status element.
    const spoken = async () =>
      (await announcement('Ann')).find((element) =>
        element.closest('[aria-live]'),
      );

    const { rerender } = render(focus('first'));
    const first = await spoken();
    rerender(focus('second'));
    const second = await spoken();

    // A new node in the live region is what makes screen readers speak.
    expect(second).toBeDefined();
    expect(second).not.toBe(first);
    expect(first?.isConnected).toBe(false);
  });
});
