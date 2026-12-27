import { configureStore } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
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
  type VariableValue,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import type { ProtocolPayload } from '../../../contract/types';
import { InterviewI18nProvider } from '../../../i18n/InterviewI18nProvider';
import { createSoundSpy } from '../../../sounds/__tests__/soundSpy';
import { InteractionSoundsProvider } from '../../../sounds/InteractionSounds';
import protocol from '../../../store/modules/protocol';
import session, { type SessionState } from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type { StageProps } from '../../../types';
import { TestInterviewAssets } from '../../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import CategoricalBin from '../CategoricalBin';
import { getCatBinDropTargetId } from '../components/CategoricalBinItem';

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
  vi.stubGlobal('scrollTo', vi.fn());
});

beforeEach(() => {
  track.mockClear();
});

const NODE_TYPE = testTypeId('person');
const NAME_VARIABLE = testVariableId('name');
const CATEGORY_VARIABLE = testVariableId('category');
const OTHER_REASON_VARIABLE = testVariableId('otherReason');
const STAGE_ID = testId('categorical-bin-stage');
const PROMPT_ID = testId('prompt-1');
const OTHER_BIN_INDEX = 2;

const person = (
  id: string,
  name: string,
  attributes: Record<string, VariableValue> = {},
): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: NODE_TYPE,
  [entityAttributesProperty]: { [NAME_VARIABLE]: name, ...attributes },
});

const codebook: Codebook = {
  node: {
    [NODE_TYPE]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: {
        [NAME_VARIABLE]: { name: 'name', type: 'text', component: 'Text' },
        [CATEGORY_VARIABLE]: {
          name: 'Category',
          type: 'categorical',
          component: 'CheckboxGroup',
          options: [
            {
              id: testId('CategoricalBin option 1'),
              label: { en: 'Family' },
              value: 1,
            },
            {
              id: testId('CategoricalBin option 2'),
              label: { en: 'Friend' },
              value: 2,
            },
          ],
        },
        [OTHER_REASON_VARIABLE]: {
          name: 'Other reason',
          type: 'text',
          component: 'Text',
        },
      },
    }),
  },
  edge: {},
  ego: { variables: {} },
};

type Mode = 'drag' | 'select';

const buildStage = (mode: Mode): StageProps<'CategoricalBin'>['stage'] => ({
  id: STAGE_ID,
  type: 'CategoricalBin',
  label: 'Categorise people',
  subject: { entity: 'node', types: [NODE_TYPE] },
  ...(mode === 'select' && { behaviours: { interactionMode: 'select' } }),
  prompts: [
    {
      id: PROMPT_ID,
      text: { en: 'Which category?' },
      variable: asEntityAttributeReference(CATEGORY_VARIABLE),
      otherVariable: asEntityAttributeReference(OTHER_REASON_VARIABLE),
      otherVariablePrompt: { en: 'Which other category?' },
      otherOptionLabel: { en: 'Other' },
    },
  ],
});

const defaultNodes = () => [
  person('a', 'Ann'),
  person('b', 'Ben'),
  person('c', 'Cal'),
];

const buildSession = (nodes: NcNode[]): SessionState => ({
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

/** The codebook, with `label` as the person type's Label where it is given. */
const codebookWithLabel = (label: Label | undefined): Codebook =>
  label === undefined
    ? codebook
    : {
        ...codebook,
        node: { [NODE_TYPE]: { ...codebook.node![NODE_TYPE]!, label } },
      };

const buildProtocol = (mode: Mode, typeLabel?: Label): ProtocolPayload => ({
  id: 'protocol',
  hash: 'hash',
  importedAt: '2024-01-01T00:00:00.000Z',
  assets: [],
  name: 'Test protocol',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: codebookWithLabel(typeLabel),
  stages: [buildStage(mode)],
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
  nodes: NcNode[] = defaultNodes(),
  sounds = createSoundSpy(),
  typeLabel?: Label,
) {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: buildSession(nodes),
      protocol: buildProtocol(mode, typeLabel),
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
                    <CategoricalBin
                      stage={buildStage(mode)}
                      getNavigationHelpers={() => ({
                        moveForward: () => {},
                        moveBackward: () => {},
                      })}
                    />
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

const startDragOf = (getDndStore: () => StoreApi<DndStore>, node: NcNode) =>
  act(() => {
    getDndStore()
      .getState()
      .startDrag(
        {
          id: node[entityPrimaryKeyProperty],
          type: 'NODE',
          items: [node],
          sourceIds: [node[entityPrimaryKeyProperty]],
          mode: 'pointer',
          _sourceZone: null,
        },
        { x: 0, y: 0, width: 10, height: 10 },
      );
  });

// The drawer comes on screen closed and shows its people once it has opened.
const drawerOpened = () => screen.findByTestId('node-drawer-nodes');

const announcement = (name: string) =>
  screen.findAllByText(`Choose where ${name} belongs.`);

describe('CategoricalBin in select mode (#1652)', () => {
  it('plays the drop sound once when a person is placed, and nothing else', async () => {
    const sounds = createSoundSpy();
    const { attributesOf } = renderStage('select', undefined, sounds);

    await announcement('Ann');
    fireEvent.click(
      screen.getByRole('button', { name: 'Place Ann in Family' }),
    );
    await waitFor(() =>
      expect(attributesOf('a')?.[CATEGORY_VARIABLE]).toEqual([1]),
    );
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
    fireEvent.click(
      screen.getByRole('button', { name: 'Place Ann in Family' }),
    );

    await waitFor(() =>
      expect(attributesOf('a')?.[CATEGORY_VARIABLE]).toEqual([1]),
    );
    await announcement('Ben');
    expect(screen.getByRole('button', { name: 'Ben' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(track).toHaveBeenCalledWith('node_binned', {
      node_id: 'a',
      node_type_index: 0,
      bin_index: 0,
      interaction_mode: 'select',
    });
  });

  it('writes what dropping the same person on the same bin writes', async () => {
    const selected = renderStage('select');
    await announcement('Ann');
    fireEvent.click(
      screen.getByRole('button', { name: 'Place Ann in Family' }),
    );
    await waitFor(() =>
      expect(selected.attributesOf('a')?.[CATEGORY_VARIABLE]).toEqual([1]),
    );
    const selectedNetwork = selected.store.getState().session.network;
    selected.view.unmount();

    const sounds = createSoundSpy();
    const dragged = renderStage('drag', undefined, sounds);
    const dropTargetId = getCatBinDropTargetId(STAGE_ID, PROMPT_ID, 0);
    startDragOf(dragged.getDndStore, person('a', 'Ann'));
    await waitFor(() =>
      expect(
        dragged.getDndStore().getState().getDropTargetState(dropTargetId)
          ?.canDrop,
      ).toBe(true),
    );
    act(() => {
      dragged.getDndStore().getState().setActiveDropTarget(dropTargetId);
      dragged.getDndStore().getState().endDrag(true);
    });
    await waitFor(() =>
      expect(dragged.attributesOf('a')?.[CATEGORY_VARIABLE]).toEqual([1]),
    );

    expect(dragged.store.getState().session.network?.nodes).toEqual(
      selectedNetwork?.nodes,
    );
    // The drop is heard as it lands, through the bin's drop sound, and the
    // placement it saves adds no second sound.
    expect(sounds.play.mock.calls).toEqual([['toggle-on']]);
  });

  it('makes no sound for a drop whose placement is refused', async () => {
    const sounds = createSoundSpy();
    const dragged = renderStage('drag', undefined, sounds);
    const dropTargetId = getCatBinDropTargetId(STAGE_ID, PROMPT_ID, 0);
    // Someone the session does not have cannot be given an answer.
    const stranger = person('z', 'Zed');
    startDragOf(dragged.getDndStore, stranger);
    await waitFor(() =>
      expect(
        dragged.getDndStore().getState().getDropTargetState(dropTargetId)
          ?.canDrop,
      ).toBe(true),
    );
    await act(async () => {
      dragged.getDndStore().getState().setActiveDropTarget(dropTargetId);
      dragged.getDndStore().getState().endDrag(true);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(dragged.attributesOf('z')).toBeUndefined();
    expect(sounds.play).not.toHaveBeenCalled();
  });

  it.each([
    ['drag', true],
    ['select', false],
  ] as const)(
    'in %s mode, drag sources and drop targets exist: %s',
    async (mode, present) => {
      const { getDndStore } = renderStage(mode);
      await screen.findByRole('button', { name: /Family/ });

      await drawerOpened();

      // A drag source announces itself with the grab cursor at rest.
      expect(document.querySelector('[style*="cursor: grab"]') !== null).toBe(
        present,
      );

      startDragOf(getDndStore, person('a', 'Ann'));
      const canDrop = () =>
        [0, 1, OTHER_BIN_INDEX].map(
          (index) =>
            getDndStore()
              .getState()
              .getDropTargetState(
                getCatBinDropTargetId(STAGE_ID, PROMPT_ID, index),
              )?.canDrop ?? false,
        );
      if (present) {
        await waitFor(() => expect(canDrop()).toContain(true));
      } else {
        expect(canDrop()).toEqual([false, false, false]);
      }
    },
  );

  it('lets a placed person be chosen again and moved to another bin', async () => {
    const { attributesOf } = renderStage('select');

    await announcement('Ann');
    fireEvent.click(
      screen.getByRole('button', { name: 'Place Ann in Family' }),
    );
    await announcement('Ben');

    fireEvent.click(
      screen.getByRole('button', { name: 'Show what is in Family, 1 item' }),
    );
    fireEvent.click(await screen.findByRole('option', { name: 'Ann' }));
    await announcement('Ann');

    fireEvent.click(
      screen.getByRole('button', { name: 'Place Ann in Friend' }),
    );
    await waitFor(() =>
      expect(attributesOf('a')?.[CATEGORY_VARIABLE]).toEqual([2]),
    );
    expect(track).toHaveBeenCalledWith('node_rebinned', {
      node_id: 'a',
      node_type_index: 0,
      from_bin_index: 0,
      to_bin_index: 1,
      interaction_mode: 'select',
    });
    await announcement('Ben');
  });

  it('names a person whose Label comes out blank in plain words', async () => {
    // A Label that shows only the answer to "other", which nobody has yet.
    const otherReason = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: OTHER_REASON_VARIABLE,
    });
    renderStage('select', [person('a', 'Ann')], createSoundSpy(), {
      en: `{${otherReason}}`,
    });

    await announcement('this item');
    fireEvent.click(
      screen.getByRole('button', { name: 'Place this item in Other' }),
    );
    // The person shown beside the question about "other".
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('button', { name: 'Item without a name' }),
    ).toBeInTheDocument();
  });

  it('asks about "other" for the focal person, and keeps them focal when cancelled', async () => {
    const { attributesOf } = renderStage('select');

    await announcement('Ann');
    fireEvent.click(screen.getByRole('button', { name: 'Place Ann in Other' }));
    await screen.findByRole('textbox');
    fireEvent.click(screen.getByTestId('dialog-cancel'));
    await waitFor(
      () =>
        expect(screen.queryByTestId('dialog-cancel')).not.toBeInTheDocument(),
      { timeout: 10_000 },
    );
    expect(attributesOf('a')?.[OTHER_REASON_VARIABLE]).toBeUndefined();
    expect(
      screen.getByRole('button', { name: 'Place Ann in Other' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Place Ann in Other' }));
    fireEvent.change(await screen.findByRole('textbox'), {
      target: { value: 'Neighbour' },
    });
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await waitFor(() =>
      expect(attributesOf('a')?.[OTHER_REASON_VARIABLE]).toBe('Neighbour'),
    );
    expect(attributesOf('a')?.[CATEGORY_VARIABLE]).toBeUndefined();
    await announcement('Ben');
  });

  it('shows that everyone is placed once nobody is left', async () => {
    renderStage('select');

    for (const name of ['Ann', 'Ben', 'Cal']) {
      await announcement(name);
      fireEvent.click(
        screen.getByRole('button', { name: `Place ${name} in Friend` }),
      );
    }

    expect(
      await screen.findAllByText('Nothing left to place.'),
    ).not.toHaveLength(0);
  });

  it('makes a person tapped in the drawer the one being placed', async () => {
    const { attributesOf } = renderStage('select');

    await announcement('Ann');
    await drawerOpened();
    fireEvent.click(screen.getByRole('button', { name: 'Cal' }));
    await announcement('Cal');

    fireEvent.click(
      screen.getByRole('button', { name: 'Place Cal in Family' }),
    );
    await waitFor(() =>
      expect(attributesOf('c')?.[CATEGORY_VARIABLE]).toEqual([1]),
    );
    await announcement('Ann');
  });

  it('records moving someone placed before the stage was left as a move', async () => {
    const { attributesOf } = renderStage('select', [
      person('a', 'Ann', { [CATEGORY_VARIABLE]: [1] }),
      person('b', 'Ben'),
    ]);

    await announcement('Ben');
    fireEvent.click(
      screen.getByRole('button', { name: 'Show what is in Family, 1 item' }),
    );
    fireEvent.click(await screen.findByRole('option', { name: 'Ann' }));
    await announcement('Ann');
    fireEvent.click(
      screen.getByRole('button', { name: 'Place Ann in Friend' }),
    );

    await waitFor(() =>
      expect(attributesOf('a')?.[CATEGORY_VARIABLE]).toEqual([2]),
    );
    expect(track).toHaveBeenCalledWith('node_rebinned', {
      node_id: 'a',
      node_type_index: 0,
      from_bin_index: 0,
      to_bin_index: 1,
      interaction_mode: 'select',
    });
    expect(track).not.toHaveBeenCalledWith(
      'node_binned',
      expect.objectContaining({ node_id: 'a' }),
    );
  });

  it('narrows a person with several answers to the bin tapped', async () => {
    const { attributesOf } = renderStage('select', [
      person('a', 'Ann', { [CATEGORY_VARIABLE]: [1, 2] }),
      person('b', 'Ben'),
    ]);

    await announcement('Ben');
    fireEvent.click(
      screen.getByRole('button', { name: 'Show what is in Family, 1 item' }),
    );
    fireEvent.click(await screen.findByRole('option', { name: 'Ann' }));
    await announcement('Ann');

    fireEvent.click(
      screen.getByRole('button', { name: 'Place Ann in Friend' }),
    );
    await waitFor(() =>
      expect(attributesOf('a')?.[CATEGORY_VARIABLE]).toEqual([2]),
    );
  });

  it('asks about "other" again when an "other" person taps it, so the answer can be edited', async () => {
    renderStage('select', [
      person('a', 'Ann', { [OTHER_REASON_VARIABLE]: 'Neighbour' }),
      person('b', 'Ben'),
    ]);

    await announcement('Ben');
    fireEvent.click(
      screen.getByRole('button', { name: 'Show what is in Other, 1 item' }),
    );
    fireEvent.click(await screen.findByRole('option', { name: 'Ann' }));
    await announcement('Ann');

    fireEvent.click(screen.getByRole('button', { name: 'Place Ann in Other' }));
    // Ann's answer is there to edit, so saving it unchanged keeps it.
    expect(await screen.findByRole('textbox')).toHaveValue('Neighbour');
  });
});
