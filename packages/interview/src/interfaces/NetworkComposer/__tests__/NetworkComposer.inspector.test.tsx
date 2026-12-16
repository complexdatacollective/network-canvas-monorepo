import { configureStore, type Middleware } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { dynamicValueNameFor } from '@codaco/protocol-validation';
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
import { StageDynamicValues } from '../../../dynamicValues/DynamicValueScope';
import type { AttributePatch } from '../../../store/entityAttributePatch';
import protocol from '../../../store/modules/protocol';
import session, { updateNode } from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type {
  BeforeNextFunction,
  RegisterBeforeNext,
  StageProps,
} from '../../../types';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import Inspector, { type InspectorProps } from '../Inspector';
import NetworkComposer from '../NetworkComposer';
import { OVERTAKEN_EDIT_NOTICE } from './composerWords';

// What the drawer is asked to show on each render: the real drawer renders
// it, and a test can read what it was given while it slides away.
const drawerRenders = vi.hoisted(
  (): { open: boolean; title: ReactNode; showsEditor: boolean }[] => [],
);
vi.mock('../../../components/EdgeSheet', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../../components/EdgeSheet')>();
  const { createElement } = await import('react');
  const RecordingDrawer = (props: Parameters<typeof actual.default>[0]) => {
    drawerRenders.push({
      open: props.open,
      title: props.title,
      showsEditor: Boolean(props.children),
    });
    return createElement(actual.default, props);
  };
  return { ...actual, default: RecordingDrawer };
});

beforeAll(() => {
  if (typeof window.ResizeObserver === 'undefined') {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  if (!HTMLElement.prototype.setPointerCapture) {
    HTMLElement.prototype.setPointerCapture = () => undefined;
  }
  if (!HTMLElement.prototype.releasePointerCapture) {
    HTMLElement.prototype.releasePointerCapture = () => undefined;
  }

  // SlidesForm uses IntersectionObserver via useScrolledToBottom; stub it so
  // the sentinel is immediately "visible" (intersection fires on observe).
  class MockIntersectionObserver {
    private callback: IntersectionObserverCallback;

    constructor(cb: IntersectionObserverCallback) {
      this.callback = cb;
    }

    // Reported once the observing component has mounted, as a browser does:
    // the drawer's form errors start an animation when they come into view.
    observe(target: Element) {
      queueMicrotask(() =>
        this.callback(
          [{ isIntersecting: true, target } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        ),
      );
    }

    unobserve() {}
    disconnect() {}
    readonly root = null;
    readonly rootMargin = '';
    readonly thresholds = [];
    takeRecords() {
      return [];
    }
  }

  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
});

const NODE_TYPE = testTypeId('person');
const EDGE_TYPE = testTypeId('knows');
const QUICK_ADD_VAR = testVariableId('var-quick-add');
const LAYOUT_VAR = testVariableId('var-layout');
const NODE_NAME_VAR = testVariableId('var-name');
const EDGE_STRENGTH_VAR = testVariableId('var-strength');

const nodeForm = {
  fields: [
    {
      id: testId('field-1'),
      variable: NODE_NAME_VAR,
      component: 'Text',
      label: { en: 'Full name' },
    },
  ],
};

const edgeForm = {
  fields: [
    {
      id: testId('field-1'),
      variable: EDGE_STRENGTH_VAR,
      component: 'Text',
      label: { en: 'Strength' },
    },
  ],
};

// The stage's only node entry, asking the questions of `form`.
const personEntry = (form: { fields: readonly object[] } | undefined) => ({
  id: testId('node-entry'),
  subject: { entity: 'node' as const, type: NODE_TYPE },
  label: { en: 'Person' },
  quickAdd: QUICK_ADD_VAR,
  form,
});

const stage = {
  id: testId('nc1'),
  type: 'NetworkComposer' as const,
  label: { en: 'Network Composer' },
  layout: LAYOUT_VAR,
  nodes: [personEntry(nodeForm)],
  edges: [
    {
      subject: { entity: 'edge' as const, type: EDGE_TYPE },
      label: { en: 'Knows' },
      form: edgeForm,
    },
  ],
  background: {
    concentricCircles: 4,
    skewedTowardCenter: true,
  },
};

const nodeNameVariable = {
  name: 'Full name',
  type: 'text' as const,
  component: 'Text' as const,
};

const personVariables = {
  [QUICK_ADD_VAR]: {
    name: 'name',
    type: 'text' as const,
    component: 'Text' as const,
  },
  [NODE_NAME_VAR]: nodeNameVariable,
};

const personType = withDefaultNodeLabel({
  name: 'Person',
  color: 'node-color-seq-1',
  shape: { default: 'circle' as const },
  variables: personVariables,
});

const codebook = {
  node: { [NODE_TYPE]: personType },
  edge: {
    [EDGE_TYPE]: {
      name: 'Knows',
      color: 'edge-color-seq-1',
      variables: {
        [EDGE_STRENGTH_VAR]: {
          name: 'Strength',
          type: 'text' as const,
          component: 'Text' as const,
        },
      },
    },
  },
  layouts: { [LAYOUT_VAR]: { name: 'position' } },
  ego: { variables: {} },
};

const NODE_A_ID = 'node-a';
const NODE_B_ID = 'node-b';
const EDGE_ID = 'edge-ab';

function makePreloadedNodes() {
  return [
    {
      [entityPrimaryKeyProperty]: NODE_A_ID,
      type: NODE_TYPE,
      [entityAttributesProperty]: {
        [QUICK_ADD_VAR]: 'Alice',
        [LAYOUT_VAR]: { x: 0.3, y: 0.3 },
        [NODE_NAME_VAR]: 'Alice Smith',
      },
    },
    {
      [entityPrimaryKeyProperty]: NODE_B_ID,
      type: NODE_TYPE,
      [entityAttributesProperty]: {
        [QUICK_ADD_VAR]: 'Bob',
        [LAYOUT_VAR]: { x: 0.7, y: 0.7 },
        [NODE_NAME_VAR]: 'Bob Jones',
      },
    },
  ];
}

function makePreloadedEdges() {
  return [
    {
      [entityPrimaryKeyProperty]: EDGE_ID,
      type: EDGE_TYPE,
      from: NODE_A_ID,
      to: NODE_B_ID,
      [entityAttributesProperty]: {
        [EDGE_STRENGTH_VAR]: 'strong',
      },
    },
  ];
}

function makeStore(
  includeEdges = false,
  stageForStore: object = stage,
  codebookForStore: object = codebook,
  extraMiddleware: Middleware[] = [],
) {
  return configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes: makePreloadedNodes(),
          edges: includeEdges ? makePreloadedEdges() : [],
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook: codebookForStore,
        stages: [stageForStore],
      } as never,
    },
    middleware: (g) =>
      g({ serializableCheck: false }).concat(...extraMiddleware),
  });
}

function renderInterface(
  store: ReturnType<typeof makeStore>,
  stageForProps: object = stage,
) {
  const handlers = new Map<string, BeforeNextFunction>();
  const registerBeforeNext: RegisterBeforeNext = (
    keyOrFn: string | BeforeNextFunction | null,
    maybeFn?: BeforeNextFunction | null,
  ) => {
    const key = typeof keyOrFn === 'string' ? keyOrFn : '__default__';
    const fn = typeof keyOrFn === 'string' ? (maybeFn ?? null) : keyOrFn;
    if (fn === null) {
      handlers.delete(key);
    } else {
      handlers.set(key, fn);
    }
  };

  const props: StageProps<'NetworkComposer'> = {
    stage: stageForProps as StageProps<'NetworkComposer'>['stage'],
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
              <DialogProvider>
                <CurrentStepProvider
                  currentStep={0}
                  onStepChange={() => undefined}
                >
                  <StageMetadataContext.Provider value={registerBeforeNext}>
                    <TestProtocolLocalization>
                      <StageDynamicValues stage={props.stage}>
                        {children}
                      </StageDynamicValues>
                    </TestProtocolLocalization>
                  </StageMetadataContext.Provider>
                </CurrentStepProvider>
              </DialogProvider>
            </ContractProvider>
          </InterviewQueryClientProvider>
        </DndStoreProvider>
      </Provider>
    );
  }

  render(<NetworkComposer {...props} />, { wrapper: Wrapper });

  // What pressing Next asks of the stage: whether it may be left.
  const leave = async () => {
    for (const handler of handlers.values()) {
      if ((await handler('forwards', 'step')) === false) return false;
    }
    return true;
  };
  return { leave };
}

/**
 * Simulates a tap on a node element (mirrors edges.test.tsx helper).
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

describe('NetworkComposer inspector — node', () => {
  it('tapping a node in Select mode opens the inspector with the node form', async () => {
    const store = makeStore();
    renderInterface(store);

    // Default tool is 'select', so no tool switching needed.
    const nodeA = await screen.findByRole('button', { name: /alice/i });

    act(() => {
      tapNode(nodeA);
    });

    // The inspector shows the node's form, filled with its stored answer.
    const panel = await screen.findByTestId('inspector-panel');
    expect(await within(panel).findByLabelText(/full name/i)).toHaveValue(
      'Alice Smith',
    );
  });

  it('editing a node field in the inspector auto-saves the value', async () => {
    const store = makeStore();
    renderInterface(store);

    const nodeA = await screen.findByRole('button', { name: /alice/i });
    act(() => {
      tapNode(nodeA);
    });

    await waitFor(() => {
      expect(screen.getByTestId('inspector-panel')).toBeTruthy();
    });

    // Change the field; the drawer persists valid edits automatically (no Save).
    const nameInput = await screen.findByLabelText(/full name/i);
    fireEvent.change(nameInput, { target: { value: 'Alice Updated' } });

    await waitFor(
      () => {
        const nodes = store.getState().session.network.nodes;
        const updatedNode = nodes.find(
          (n) => n[entityPrimaryKeyProperty] === NODE_A_ID,
        );
        expect(updatedNode?.[entityAttributesProperty]?.[NODE_NAME_VAR]).toBe(
          'Alice Updated',
        );
      },
      { timeout: 2000 },
    );
  });

  it('clicking Delete in the inspector removes the node', async () => {
    const store = makeStore();
    renderInterface(store);

    const nodeA = await screen.findByRole('button', { name: /alice/i });
    act(() => {
      tapNode(nodeA);
    });

    await waitFor(() => {
      expect(screen.getByTestId('inspector-panel')).toBeTruthy();
    });

    const deleteBtn = screen.getByRole('button', { name: /delete/i });
    act(() => {
      fireEvent.click(deleteBtn);
    });

    await waitFor(() => {
      const nodes = store.getState().session.network.nodes;
      expect(
        nodes.find((n) => n[entityPrimaryKeyProperty] === NODE_A_ID),
      ).toBeUndefined();
    });
  });

  it('titles the drawer with the person’s label, as their node shows it', async () => {
    const store = makeStore(false, stage, {
      ...codebook,
      node: {
        [NODE_TYPE]: {
          ...personType,
          // A Label of the type's own, which shows the full name.
          label: {
            en: `{${dynamicValueNameFor({
              kind: 'attribute',
              role: 'node',
              variableId: NODE_NAME_VAR,
            })}}`,
          },
        },
      },
    });
    renderInterface(store);

    const nodeA = await screen.findByRole('button', { name: 'Alice Smith' });
    act(() => {
      tapNode(nodeA);
    });
    await screen.findByTestId('inspector-panel');

    expect(drawerRenders.at(-1)?.title).toBe('Alice Smith');
  });

  it('keeps a name for a sheet whose person has a blank Label, while its heading shows nothing', async () => {
    const store = makeStore(false, stage, {
      ...codebook,
      node: {
        [NODE_TYPE]: {
          ...personType,
          // A Label that comes out blank for every person.
          label: { en: '' },
        },
      },
    });
    renderInterface(store);

    const [nameless] = await screen.findAllByRole('button', {
      name: 'Item without a name',
    });
    act(() => {
      tapNode(nameless!);
    });

    const sheet = await screen.findByRole('dialog', {
      name: 'Item without a name',
    });
    const heading = sheet.querySelector('h2');
    expect(heading?.textContent).toBe('Item without a name');
    expect(heading?.firstElementChild).toHaveClass('sr-only');
  });

  it('keeps showing the person while the drawer slides away', async () => {
    const store = makeStore();
    renderInterface(store);

    const nodeA = await screen.findByRole('button', { name: /alice/i });
    act(() => {
      tapNode(nodeA);
    });
    await screen.findByTestId('inspector-panel');
    drawerRenders.length = 0;

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    });

    // The selection has cleared and the drawer closes, but what slides away
    // is still Alice's editor.
    expect(drawerRenders.at(-1)).toEqual({
      open: false,
      title: 'Alice',
      showsEditor: true,
    });
  });
});

describe('NetworkComposer inspector — undo and redo with the drawer open', () => {
  const storedName = (store: ReturnType<typeof makeStore>) =>
    store
      .getState()
      .session.network.nodes.find(
        (n) => n[entityPrimaryKeyProperty] === NODE_A_ID,
      )?.[entityAttributesProperty]?.[NODE_NAME_VAR];

  async function editAndSave(store: ReturnType<typeof makeStore>) {
    renderInterface(store);
    const nodeA = await screen.findByRole('button', { name: /alice/i });
    act(() => {
      tapNode(nodeA);
    });
    const nameInput = await screen.findByLabelText(/full name/i);
    fireEvent.change(nameInput, { target: { value: 'Alice Updated' } });
    await waitFor(() => expect(storedName(store)).toBe('Alice Updated'), {
      timeout: 2000,
    });
    return nameInput;
  }

  const pressUndo = (redo = false) =>
    act(async () => {
      fireEvent.keyDown(screen.getByTestId('network-composer'), {
        key: 'z',
        metaKey: true,
        shiftKey: redo,
      });
    });

  it('shows the answer an undo restores, and keeps it when the drawer closes', async () => {
    const store = makeStore();
    const nameInput = await editAndSave(store);

    await pressUndo();
    await waitFor(() => expect(storedName(store)).toBe('Alice Smith'));
    await waitFor(() => expect(nameInput).toHaveValue('Alice Smith'));

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    });
    await waitFor(() =>
      expect(screen.queryByTestId('inspector-panel')).toBeNull(),
    );
    expect(storedName(store)).toBe('Alice Smith');
  });

  it('keeps the edit available to redo once the drawer has caught up with the undo', async () => {
    const store = makeStore();
    const nameInput = await editAndSave(store);

    await pressUndo();
    await waitFor(() => expect(nameInput).toHaveValue('Alice Smith'));
    // Longer than the drawer waits before saving an edit.
    await act(() => new Promise((resolve) => setTimeout(resolve, 600)));

    await pressUndo(true);
    await waitFor(() => expect(storedName(store)).toBe('Alice Updated'));
    await waitFor(() => expect(nameInput).toHaveValue('Alice Updated'));
  });
});

describe('NetworkComposer inspector — undo and redo changing what the drawer shows', () => {
  const NICKNAME_VAR = testVariableId('var-nickname');
  const GROUP_VAR = testVariableId('var-group');

  const twoQuestionForm = {
    fields: [
      ...nodeForm.fields,
      {
        id: testId('field-2'),
        variable: NICKNAME_VAR,
        prompt: { en: 'Nickname' },
      },
    ],
  };
  const twoQuestionStage = { ...stage, nodes: [personEntry(twoQuestionForm)] };
  const groupStage = {
    ...twoQuestionStage,
    convexHullVariable: GROUP_VAR,
    nodes: [
      personEntry({
        fields: [
          ...twoQuestionForm.fields,
          {
            id: testId('field-2'),
            variable: GROUP_VAR,
            prompt: { en: 'Team' },
          },
        ],
      }),
    ],
  };
  const twoQuestionCodebook = {
    ...codebook,
    node: {
      [NODE_TYPE]: {
        ...personType,
        variables: {
          ...personType.variables,
          [NICKNAME_VAR]: {
            name: 'Nickname',
            type: 'text' as const,
            component: 'Text' as const,
          },
          [GROUP_VAR]: {
            name: 'Team',
            type: 'categorical' as const,
            component: 'CheckboxGroup' as const,
            options: [
              { value: 'red', label: { en: 'Team Red' } },
              { value: 'blue', label: { en: 'Team Blue' } },
            ],
          },
        },
      },
    },
  };

  const stored = (store: ReturnType<typeof makeStore>, variable: string) =>
    store
      .getState()
      .session.network.nodes.find(
        (n) => n[entityPrimaryKeyProperty] === NODE_A_ID,
      )?.[entityAttributesProperty]?.[variable];

  async function openAlice(stageForTest: object = twoQuestionStage) {
    const store = makeStore(false, stageForTest, twoQuestionCodebook);
    renderInterface(store, stageForTest);
    const nodeA = await screen.findByRole('button', { name: /alice/i });
    act(() => {
      tapNode(nodeA);
    });
    return {
      store,
      fullName: await screen.findByLabelText(/full name/i),
      nickname: await screen.findByLabelText(/nickname/i),
    };
  }

  const press = (key: 'undo' | 'redo') =>
    act(async () => {
      fireEvent.keyDown(screen.getByTestId('network-composer'), {
        key: 'z',
        metaKey: true,
        shiftKey: key === 'redo',
      });
    });

  // Longer than the drawer waits before saving an edit, so any save it
  // would make has been made.
  const autosaveWindow = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 600)));

  // Saves an edit to the full name, then changes it again and presses undo
  // before the drawer has saved the second edit. The undo puts back the
  // answer from before the first edit.
  async function overtakeEdit() {
    const opened = await openAlice();
    const { store, fullName } = opened;
    fireEvent.change(fullName, { target: { value: 'Alice Updated' } });
    await waitFor(
      () => expect(stored(store, NODE_NAME_VAR)).toBe('Alice Updated'),
      { timeout: 2000 },
    );
    fireEvent.change(fullName, { target: { value: 'Alice Draft' } });
    await press('undo');
    await waitFor(() =>
      expect(stored(store, NODE_NAME_VAR)).toBe('Alice Smith'),
    );
    return opened;
  }

  it('keeps an answer an undo put back when another question is then changed', async () => {
    const { store, fullName, nickname } = await openAlice();
    fireEvent.change(fullName, { target: { value: 'Alice Updated' } });
    await waitFor(
      () => expect(stored(store, NODE_NAME_VAR)).toBe('Alice Updated'),
      { timeout: 2000 },
    );

    await press('undo');
    await waitFor(() => expect(fullName).toHaveValue('Alice Smith'));
    fireEvent.change(nickname, { target: { value: 'Al' } });
    await waitFor(() => expect(stored(store, NICKNAME_VAR)).toBe('Al'), {
      timeout: 2000,
    });

    await autosaveWindow();
    expect(stored(store, NODE_NAME_VAR)).toBe('Alice Smith');
    expect(fullName).toHaveValue('Alice Smith');
  });

  it('shows a group membership an undo removed, and does not save it back', async () => {
    const store = makeStore(false, groupStage, twoQuestionCodebook);
    renderInterface(store, groupStage);
    fireEvent.click(screen.getByRole('button', { name: /groups/i }));
    fireEvent.click(await screen.findByRole('button', { name: /team red/i }));
    act(() => {
      tapNode(screen.getByRole('button', { name: /alice/i }));
    });
    await waitFor(() => expect(stored(store, GROUP_VAR)).toEqual(['red']));

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /^select$/i }));
    });
    act(() => {
      tapNode(screen.getByRole('button', { name: /alice/i }));
    });
    const teamRed = await screen.findByRole('checkbox', { name: /team red/i });
    expect(teamRed).toBeChecked();

    await press('undo');
    await waitFor(() => expect(stored(store, GROUP_VAR)).toBeUndefined());
    await waitFor(() => expect(teamRed).not.toBeChecked());

    fireEvent.change(screen.getByLabelText(/nickname/i), {
      target: { value: 'Al' },
    });
    await waitFor(() => expect(stored(store, NICKNAME_VAR)).toBe('Al'), {
      timeout: 2000,
    });
    expect(stored(store, GROUP_VAR)).toBeUndefined();
  });

  it('keeps an unsaved edit an undo overtook on screen, without saving it over the undo', async () => {
    const { store, fullName } = await overtakeEdit();

    await autosaveWindow();
    expect(fullName).toHaveValue('Alice Draft');
    expect(stored(store, NODE_NAME_VAR)).toBe('Alice Smith');
  });

  it('saves the other questions without saving an edit an undo overtook', async () => {
    const { store, fullName, nickname } = await overtakeEdit();

    fireEvent.change(nickname, { target: { value: 'Al' } });
    await waitFor(() => expect(stored(store, NICKNAME_VAR)).toBe('Al'), {
      timeout: 2000,
    });
    await autosaveWindow();
    expect(stored(store, NODE_NAME_VAR)).toBe('Alice Smith');
    expect(fullName).toHaveValue('Alice Draft');
  });

  it('saves an edit an undo overtook once the participant changes that question again', async () => {
    const { store, fullName } = await overtakeEdit();
    await autosaveWindow();

    fireEvent.change(fullName, { target: { value: 'Alice Draft Again' } });
    await waitFor(
      () => expect(stored(store, NODE_NAME_VAR)).toBe('Alice Draft Again'),
      { timeout: 2000 },
    );
  });

  it('saves an edit an undo overtook once a redo puts back the answer it was made from', async () => {
    const { store, fullName } = await overtakeEdit();
    await autosaveWindow();

    await press('redo');
    await waitFor(
      () => expect(stored(store, NODE_NAME_VAR)).toBe('Alice Draft'),
      { timeout: 2000 },
    );
    expect(fullName).toHaveValue('Alice Draft');
  });

  it('asks before closing the drawer on an edit an undo overtook, and keeps it when the participant keeps their changes', async () => {
    const { store, fullName } = await overtakeEdit();
    await autosaveWindow();

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    });
    expect(
      await screen.findByText(/undo or redo changed an answer/i),
    ).toBeTruthy();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    });
    await waitFor(() =>
      expect(screen.queryByText(/undo or redo changed an answer/i)).toBeNull(),
    );
    expect(fullName).toHaveValue('Alice Draft');
    expect(screen.getByTestId('inspector-panel')).toBeTruthy();

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    });
    const discard = await screen.findByRole('button', {
      name: 'Yes',
    });
    act(() => {
      fireEvent.click(discard);
    });
    await waitFor(() =>
      expect(screen.queryByTestId('inspector-panel')).toBeNull(),
    );
    expect(stored(store, NODE_NAME_VAR)).toBe('Alice Smith');
  });

  it('undoes every question changed in one undo step', async () => {
    const { store, fullName, nickname } = await openAlice();
    fireEvent.change(fullName, { target: { value: 'Alice Updated' } });
    await waitFor(
      () => expect(stored(store, NODE_NAME_VAR)).toBe('Alice Updated'),
      { timeout: 2000 },
    );
    fireEvent.change(nickname, { target: { value: 'Al' } });
    await waitFor(() => expect(stored(store, NICKNAME_VAR)).toBe('Al'), {
      timeout: 2000,
    });

    await press('undo');
    await waitFor(() =>
      expect(stored(store, NODE_NAME_VAR)).toBe('Alice Smith'),
    );
    await autosaveWindow();
    expect(stored(store, NICKNAME_VAR)).toBeUndefined();
    expect(nickname).toHaveValue('');

    await press('redo');
    await waitFor(() => expect(stored(store, NICKNAME_VAR)).toBe('Al'));
    expect(stored(store, NODE_NAME_VAR)).toBe('Alice Updated');
  });

  it('builds what it saves from the answers shown when the save is made', async () => {
    const store = makeStore(false, twoQuestionStage, twoQuestionCodebook);
    const builds: (() => AttributePatch | null)[] = [];
    const inspector = (attributes: Record<string, string>) => (
      <Provider store={store}>
        <DndStoreProvider>
          <InterviewQueryClientProvider protocolKey="test-protocol">
            <TestProtocolLocalization>
              <ContractProvider
                onFinish={vi.fn()}
                onRequestAsset={vi.fn()}
                flags={{ isE2E: false, isDevelopment: false }}
              >
                <DialogProvider>
                  <CurrentStepProvider
                    currentStep={0}
                    onStepChange={() => undefined}
                  >
                    <StageMetadataContext.Provider value={vi.fn()}>
                      <Inspector
                        entityId={NODE_A_ID}
                        overtakenEditNotice={OVERTAKEN_EDIT_NOTICE}
                        // The fixture's loose stage shape, as the interface is given.
                        form={
                          twoQuestionForm as unknown as InspectorProps['form']
                        }
                        subject={{ entity: 'node', type: NODE_TYPE }}
                        attributes={attributes}
                        // The save is asked for, but made only when the test says.
                        onSave={async (_id, build) => {
                          builds.push(build);
                        }}
                        onDelete={vi.fn()}
                        guardDraft={() => () => undefined}
                      />
                    </StageMetadataContext.Provider>
                  </CurrentStepProvider>
                </DialogProvider>
              </ContractProvider>
            </TestProtocolLocalization>
          </InterviewQueryClientProvider>
        </DndStoreProvider>
      </Provider>
    );
    const { rerender } = render(inspector({ [NODE_NAME_VAR]: 'Alice Smith' }));

    fireEvent.change(await screen.findByLabelText(/nickname/i), {
      target: { value: 'Al' },
    });
    await waitFor(() => expect(builds).toHaveLength(1), { timeout: 2000 });

    // An undo changes the full name, which the participant has not touched,
    // after the save was asked for and before it is made.
    rerender(inspector({ [NODE_NAME_VAR]: 'Alice Undone' }));
    await waitFor(() =>
      expect(screen.getByLabelText(/full name/i)).toHaveValue('Alice Undone'),
    );

    expect(builds[0]?.()).toEqual({ set: { [NICKNAME_VAR]: 'Al' }, unset: [] });
  });

  it('keeps an unsaved edit of a relationship an undo overtook, without saving it over the undo', async () => {
    const store = makeStore(true);
    renderInterface(store);
    const storedStrength = () =>
      store
        .getState()
        .session.network.edges.find(
          (e) => e[entityPrimaryKeyProperty] === EDGE_ID,
        )?.[entityAttributesProperty]?.[EDGE_STRENGTH_VAR];

    await clickEdge(EDGE_ID);
    const strength = await screen.findByLabelText(/strength/i);
    fireEvent.change(strength, { target: { value: 'weak' } });
    await waitFor(() => expect(storedStrength()).toBe('weak'), {
      timeout: 2000,
    });
    fireEvent.change(strength, { target: { value: 'medium' } });
    await press('undo');
    await waitFor(() => expect(storedStrength()).toBe('strong'));

    await autosaveWindow();
    expect(strength).toHaveValue('medium');
    expect(storedStrength()).toBe('strong');
  });
});

async function clickEdge(edgeId: string) {
  const edgeLine = await waitFor(() => {
    const el = document.querySelector(`line[data-edge-id="${edgeId}"]`);
    expect(el).not.toBeNull();
    return el as Element;
  });
  act(() => {
    fireEvent.click(edgeLine);
  });
}

describe('NetworkComposer inspector — edge', () => {
  it('clicking an edge in Select mode opens the inspector with the edge form', async () => {
    const store = makeStore(true);
    renderInterface(store);

    await clickEdge(EDGE_ID);

    // The inspector shows the edge's form, filled with its stored answer.
    const panel = await screen.findByTestId('inspector-panel');
    expect(await within(panel).findByLabelText(/strength/i)).toHaveValue(
      'strong',
    );
  });

  it('editing an edge field in the inspector auto-saves the value', async () => {
    const store = makeStore(true);
    renderInterface(store);

    await clickEdge(EDGE_ID);

    await waitFor(() => {
      expect(screen.getByTestId('inspector-panel')).toBeTruthy();
    });

    const strengthInput = await screen.findByLabelText(/strength/i);
    fireEvent.change(strengthInput, { target: { value: 'weak' } });

    await waitFor(
      () => {
        const edges = store.getState().session.network.edges;
        const edge = edges.find((e) => e[entityPrimaryKeyProperty] === EDGE_ID);
        expect(edge?.[entityAttributesProperty]?.[EDGE_STRENGTH_VAR]).toBe(
          'weak',
        );
      },
      { timeout: 2000 },
    );
  });

  it('offers no Reverse direction for an edge of an undirected type', async () => {
    const store = makeStore(true);
    renderInterface(store);

    await clickEdge(EDGE_ID);
    await screen.findByTestId('inspector-panel');
    expect(
      screen.queryByRole('button', { name: 'Reverse direction' }),
    ).toBeNull();
    expect(screen.getByRole('button', { name: /delete/i })).toBeTruthy();
  });

  it('clicking Delete in the inspector removes the edge', async () => {
    const store = makeStore(true);
    renderInterface(store);

    await clickEdge(EDGE_ID);

    await waitFor(() => {
      expect(screen.getByTestId('inspector-panel')).toBeTruthy();
    });

    const deleteBtn = screen.getByRole('button', { name: /delete/i });
    act(() => {
      fireEvent.click(deleteBtn);
    });

    await waitFor(() => {
      const edges = store.getState().session.network.edges;
      expect(
        edges.find((e) => e[entityPrimaryKeyProperty] === EDGE_ID),
      ).toBeUndefined();
    });
  });
});

describe('NetworkComposer inspector — directed edges', () => {
  const directedCodebook = {
    ...codebook,
    edge: {
      [EDGE_TYPE]: { ...codebook.edge[EDGE_TYPE], directed: true as const },
    },
  };
  const OPPOSITE_ID = 'edge-ba';
  // A store whose network holds Alice → Bob, and optionally Bob → Alice.
  const makeDirectedStore = (reciprocal: boolean) =>
    configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 's',
          promptIndex: 0,
          network: {
            nodes: makePreloadedNodes(),
            edges: [
              ...makePreloadedEdges(),
              ...(reciprocal
                ? [
                    {
                      [entityPrimaryKeyProperty]: OPPOSITE_ID,
                      type: EDGE_TYPE,
                      from: NODE_B_ID,
                      to: NODE_A_ID,
                      [entityAttributesProperty]: {
                        [EDGE_STRENGTH_VAR]: 'weak',
                      },
                    },
                  ]
                : []),
            ],
            ego: { [entityAttributesProperty]: {} },
          },
        } as never,
        protocol: {
          id: 'p',
          hash: 'h',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: directedCodebook,
          stages: [stage],
        } as never,
      },
      middleware: (g) => g({ serializableCheck: false }),
    });

  const edgesOf = (store: ReturnType<typeof makeDirectedStore>) =>
    store
      .getState()
      .session.network.edges.map(
        ({ from, to, [entityAttributesProperty]: attributes }) => ({
          from,
          to,
          strength: attributes[EDGE_STRENGTH_VAR],
        }),
      );

  it('a reciprocal line shows two sections with their own delete', async () => {
    const store = makeDirectedStore(true);
    renderInterface(store);

    await clickEdge(EDGE_ID);

    const forwards = await screen.findByRole('region', {
      name: 'Alice to Bob',
    });
    const backwards = screen.getByRole('region', { name: 'Bob to Alice' });
    expect(within(forwards).getByLabelText(/strength/i)).toHaveValue('strong');
    expect(within(backwards).getByLabelText(/strength/i)).toHaveValue('weak');
    // Both edges exist, so neither can be turned round.
    expect(
      screen.queryByRole('button', { name: 'Reverse direction' }),
    ).toBeNull();

    act(() => {
      fireEvent.click(
        within(backwards).getByRole('button', { name: /delete/i }),
      );
    });
    await waitFor(() =>
      expect(edgesOf(store)).toEqual([
        { from: NODE_A_ID, to: NODE_B_ID, strength: 'strong' },
      ]),
    );
  });

  it('keeps an unsaved edit of one section when the other section is deleted', async () => {
    const store = makeDirectedStore(true);
    renderInterface(store);

    await clickEdge(EDGE_ID);
    const forwards = await screen.findByRole('region', {
      name: 'Alice to Bob',
    });
    const backwards = screen.getByRole('region', { name: 'Bob to Alice' });
    // Changed, and deleted from before the autosave reaches it.
    fireEvent.change(within(backwards).getByLabelText(/strength/i), {
      target: { value: 'medium' },
    });
    act(() => {
      fireEvent.click(
        within(forwards).getByRole('button', { name: /delete/i }),
      );
    });

    await waitFor(() =>
      expect(edgesOf(store)).toEqual([
        { from: NODE_B_ID, to: NODE_A_ID, strength: 'medium' },
      ]),
    );
    // The drawer stays open on the edge that is left.
    expect(await screen.findByLabelText(/strength/i)).toHaveValue('medium');
  });

  it('Delete on a reciprocal selection removes both edges after confirmation', async () => {
    const store = makeDirectedStore(true);
    renderInterface(store);

    await clickEdge(EDGE_ID);
    await screen.findByRole('region', { name: 'Alice to Bob' });

    const pressDelete = () =>
      act(() => {
        fireEvent.keyDown(screen.getByTestId('network-composer'), {
          key: 'Delete',
        });
      });
    const confirmation = () =>
      screen.findByRole('dialog', { name: 'Delete both connections?' });

    pressDelete();
    const declined = await confirmation();
    expect(declined).toHaveTextContent(
      'The connection from Alice to Bob and the connection from Bob to Alice will both be deleted.',
    );
    act(() => {
      fireEvent.click(
        within(declined).getByRole('button', { name: /cancel/i }),
      );
    });
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Delete both connections?' }),
      ).toBeNull(),
    );
    // Cancelling keeps both.
    expect(edgesOf(store)).toHaveLength(2);

    pressDelete();
    const accepted = await confirmation();
    act(() => {
      fireEvent.click(
        within(accepted).getByRole('button', { name: /delete/i }),
      );
    });
    await waitFor(() => expect(edgesOf(store)).toEqual([]));
  });

  it('reverse direction keeps form values', async () => {
    const store = makeDirectedStore(false);
    renderInterface(store);

    await clickEdge(EDGE_ID);
    const strength = await screen.findByLabelText(/strength/i);
    // An edit not saved yet goes with the edge when it is turned round.
    fireEvent.change(strength, { target: { value: 'medium' } });

    act(() => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Reverse direction' }),
      );
    });

    await waitFor(() =>
      expect(edgesOf(store)).toEqual([
        { from: NODE_B_ID, to: NODE_A_ID, strength: 'medium' },
      ]),
    );
    // The drawer stays on the reversed edge.
    expect(await screen.findByLabelText(/strength/i)).toHaveValue('medium');
  });

  it('reverse direction is unavailable when the opposite edge exists', async () => {
    const store = makeDirectedStore(true);
    renderInterface(store);

    // The two edges are one line, which selects both.
    await clickEdge(EDGE_ID);
    expect(
      within(
        await screen.findByRole('region', { name: 'Bob to Alice' }),
      ).queryByRole('button', { name: 'Reverse direction' }),
    ).toBeNull();

    expect(
      screen.queryByRole('button', { name: 'Reverse direction' }),
    ).toBeNull();
  });
});

describe('NetworkComposer inspector — several node entries', () => {
  const PLACE_TYPE = testTypeId('place');
  const PLACE_NAME_VAR = testVariableId('var-place-name');
  const PLACE_KIND_VAR = testVariableId('var-place-kind');
  const PLACE_ID = 'node-place';
  const WORKS_AT_ID = 'edge-works-at';
  const placeEntry = {
    id: testId('place-entry'),
    subject: { entity: 'node' as const, type: PLACE_TYPE },
    label: { en: 'Place' },
    quickAdd: PLACE_NAME_VAR,
    form: {
      fields: [
        {
          id: testId('place-field'),
          variable: PLACE_KIND_VAR,
          component: 'Text',
          label: { en: 'Kind of place' },
        },
      ],
    },
  };
  const twoEntryStage = {
    ...stage,
    nodes: [personEntry(nodeForm), placeEntry],
  };
  const placeType = withDefaultNodeLabel({
    name: 'Place',
    color: 'node-color-seq-2',
    shape: { default: 'square' as const },
    variables: {
      [PLACE_NAME_VAR]: { name: 'Place name', type: 'text' as const },
      [PLACE_KIND_VAR]: { name: 'Kind', type: 'text' as const },
    },
  });
  // Knows may point only from a person to a place.
  const twoTypeCodebook = {
    ...codebook,
    node: {
      ...codebook.node,
      [PLACE_TYPE]: placeType,
    },
    edge: {
      [EDGE_TYPE]: {
        ...codebook.edge[EDGE_TYPE],
        directed: true as const,
        endpointRules: [{ sourceType: NODE_TYPE, targetType: PLACE_TYPE }],
      },
    },
  };
  const makeTwoEntryStore = () =>
    configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 's',
          promptIndex: 0,
          network: {
            nodes: [
              ...makePreloadedNodes(),
              {
                [entityPrimaryKeyProperty]: PLACE_ID,
                type: PLACE_TYPE,
                [entityAttributesProperty]: {
                  [PLACE_NAME_VAR]: 'Corner cafe',
                  [LAYOUT_VAR]: { x: 0.5, y: 0.2 },
                  [PLACE_KIND_VAR]: 'Cafe',
                },
              },
            ],
            edges: [
              {
                [entityPrimaryKeyProperty]: WORKS_AT_ID,
                type: EDGE_TYPE,
                from: NODE_A_ID,
                to: PLACE_ID,
                [entityAttributesProperty]: {},
              },
            ],
            ego: { [entityAttributesProperty]: {} },
          },
        } as never,
        protocol: {
          id: 'p',
          hash: 'h',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: twoTypeCodebook,
          stages: [twoEntryStage],
        } as never,
      },
      middleware: (g) => g({ serializableCheck: false }),
    });

  it("opens a node with its own entry's form and quick-add name", async () => {
    renderInterface(makeTwoEntryStore(), twoEntryStage);

    act(() => {
      tapNode(screen.getByRole('button', { name: /corner cafe/i }));
    });

    const panel = await screen.findByTestId('inspector-panel');
    expect(await within(panel).findByLabelText('Kind of place')).toHaveValue(
      'Cafe',
    );
    expect(within(panel).queryByLabelText(/full name/i)).toBeNull();
    expect(drawerRenders.at(-1)?.title).toBe('Corner cafe');
  });

  it("words a node entry's form by the node it describes, with its own type's attributes", async () => {
    const SIZE_VAR = testVariableId('var-place-size');
    const SMALL = testId('option small');
    const label = dynamicValueNameFor({ kind: 'label', role: 'node' });
    const size = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: SIZE_VAR,
    });
    const wordedStage = {
      ...twoEntryStage,
      nodes: [
        personEntry(nodeForm),
        {
          ...placeEntry,
          form: {
            fields: [
              {
                ...placeEntry.form.fields[0],
                label: {
                  en: `What kind of place is {${label}}, a {${size}} one?`,
                },
              },
            ],
          },
        },
      ],
    };
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 's',
          promptIndex: 0,
          network: {
            nodes: [
              {
                [entityPrimaryKeyProperty]: PLACE_ID,
                type: PLACE_TYPE,
                [entityAttributesProperty]: {
                  [PLACE_NAME_VAR]: 'Corner cafe',
                  [LAYOUT_VAR]: { x: 0.5, y: 0.2 },
                  [PLACE_KIND_VAR]: 'Cafe',
                  [SIZE_VAR]: [1],
                },
              },
            ],
            edges: [],
            ego: { [entityAttributesProperty]: {} },
          },
        } as never,
        protocol: {
          id: 'p',
          hash: 'h',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: {
            ...twoTypeCodebook,
            node: {
              ...twoTypeCodebook.node,
              [PLACE_TYPE]: {
                ...placeType,
                variables: {
                  ...placeType.variables,
                  [SIZE_VAR]: {
                    name: 'Size',
                    type: 'categorical' as const,
                    options: [{ id: SMALL, label: { en: 'small' }, value: 1 }],
                  },
                },
              },
            },
          },
          stages: [wordedStage],
        } as never,
      },
      middleware: (g) => g({ serializableCheck: false }),
    });
    renderInterface(store, wordedStage);

    act(() => {
      tapNode(screen.getByRole('button', { name: /corner cafe/i }));
    });

    const panel = await screen.findByTestId('inspector-panel');
    // The label names the node and its option by their own text.
    expect(
      await within(panel).findByLabelText(
        'What kind of place is Corner cafe, a small one?',
      ),
    ).toHaveValue('Cafe');
  });

  it('offers no Reverse direction where the endpoint rules forbid the reversed pair', async () => {
    renderInterface(makeTwoEntryStore(), twoEntryStage);

    await clickEdge(WORKS_AT_ID);
    await screen.findByTestId('inspector-panel');
    expect(
      screen.queryByRole('button', { name: 'Reverse direction' }),
    ).toBeNull();
    expect(screen.getByRole('button', { name: /delete/i })).toBeTruthy();
  });
});

describe('NetworkComposer inspector — leaving an edit', () => {
  const storedName = (store: ReturnType<typeof makeStore>, nodeId: string) =>
    store
      .getState()
      .session.network.nodes.find(
        (n) => n[entityPrimaryKeyProperty] === nodeId,
      )?.[entityAttributesProperty]?.[NODE_NAME_VAR];

  const requiredNameCodebook = {
    ...codebook,
    node: {
      [NODE_TYPE]: {
        ...personType,
        variables: {
          ...personVariables,
          [NODE_NAME_VAR]: {
            ...nodeNameVariable,
            validation: { required: true },
          },
        },
      },
    },
  };

  async function openAlice(store: ReturnType<typeof makeStore>) {
    const { leave } = renderInterface(store);
    act(() => {
      tapNode(screen.getByRole('button', { name: /alice/i }));
    });
    const nameInput = await screen.findByLabelText(/full name/i);
    await waitFor(() => expect(nameInput).toHaveValue('Alice Smith'));
    return { leave, nameInput };
  }

  it('leaves the stage without asking or saving when nothing was changed', async () => {
    const store = makeStore();
    const before = store.getState().session.network;
    const { leave } = await openAlice(store);

    await expect(leave()).resolves.toBe(true);
    expect(
      screen.queryByRole('dialog', { name: 'Discard changes?' }),
    ).toBeNull();
    expect(store.getState().session.network).toBe(before);
  });

  it('saves an edit made too recently for the autosave when the stage is left', async () => {
    const store = makeStore();
    const { leave, nameInput } = await openAlice(store);

    fireEvent.change(nameInput, { target: { value: 'Alice Updated' } });
    let left: Promise<boolean> | undefined;
    act(() => {
      left = leave();
    });

    await expect(left).resolves.toBe(true);
    expect(
      screen.queryByRole('dialog', { name: 'Discard changes?' }),
    ).toBeNull();
    expect(storedName(store, NODE_A_ID)).toBe('Alice Updated');
  });

  it('asks before leaving the stage with an invalid edit, and stays when it is kept', async () => {
    const store = makeStore(false, stage, requiredNameCodebook);
    const before = store.getState().session.network;
    const { leave, nameInput } = await openAlice(store);

    fireEvent.change(nameInput, { target: { value: '' } });
    let left: Promise<boolean> | undefined;
    act(() => {
      left = leave();
    });

    const warning = await screen.findByRole('dialog', {
      name: 'Discard changes?',
    });
    expect(warning).toHaveTextContent(/Do you want to discard your changes\?/);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await expect(left).resolves.toBe(false);
    expect(nameInput).toHaveValue('');
    expect(store.getState().session.network).toBe(before);
  });

  const discardDialog = { name: 'Discard changes?' };

  const moves: [string, () => void][] = [
    [
      'tapping another person',
      () => tapNode(screen.getByRole('button', { name: /bob/i })),
    ],
    [
      'tapping the background',
      () => {
        const canvas = screen.getByRole('application');
        const at = { button: 0, clientX: 5, clientY: 5, pointerId: 1 };
        fireEvent.pointerDown(canvas, at);
        fireEvent.pointerUp(canvas, at);
      },
    ],
    [
      'closing the drawer',
      () => fireEvent.click(screen.getByRole('button', { name: 'Close' })),
    ],
    [
      'choosing another tool',
      () => fireEvent.click(screen.getByRole('button', { name: 'Person' })),
    ],
  ];

  it.each(moves)(
    'saves an edit made too recently for the autosave before %s',
    async (_, move) => {
      const store = makeStore();
      const { nameInput } = await openAlice(store);

      fireEvent.change(nameInput, { target: { value: 'Alice Updated' } });
      act(move);

      await waitFor(() =>
        expect(storedName(store, NODE_A_ID)).toBe('Alice Updated'),
      );
      await waitFor(() =>
        expect(screen.queryByDisplayValue('Alice Updated')).toBeNull(),
      );
      expect(screen.queryByRole('dialog', discardDialog)).toBeNull();
    },
  );

  it.each(moves)(
    'asks before %s away from an invalid edit, and stays when it is kept',
    async (_, move) => {
      const store = makeStore(false, stage, requiredNameCodebook);
      const before = store.getState().session.network;
      const { nameInput } = await openAlice(store);

      fireEvent.change(nameInput, { target: { value: '' } });
      act(move);

      expect(
        await screen.findByRole('dialog', discardDialog),
      ).toHaveTextContent(/Do you want to discard your changes\?/);
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      await waitFor(() =>
        expect(screen.queryByRole('dialog', discardDialog)).toBeNull(),
      );
      expect(screen.getAllByRole('textbox')).toEqual([
        screen.getByLabelText(/full name/i),
      ]);
      expect(screen.getByLabelText(/full name/i)).toHaveValue('');
      expect(store.getState().session.network).toBe(before);
    },
  );

  it('moves on once the participant agrees to discard an invalid edit', async () => {
    const store = makeStore(false, stage, requiredNameCodebook);
    const before = store.getState().session.network;
    const { nameInput } = await openAlice(store);

    fireEvent.change(nameInput, { target: { value: '' } });
    act(() => {
      tapNode(screen.getByRole('button', { name: /bob/i }));
    });
    await screen.findByRole('dialog', discardDialog);
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));

    expect(await screen.findByDisplayValue('Bob Jones')).toBeTruthy();
    expect(store.getState().session.network).toBe(before);
  });

  const deletes: [string, () => void][] = [
    [
      'from the drawer',
      () => fireEvent.click(screen.getByRole('button', { name: 'Delete' })),
    ],
    [
      'with the Delete key',
      () =>
        fireEvent.keyDown(screen.getByTestId('network-composer'), {
          key: 'Delete',
        }),
    ],
  ];

  it.each(deletes)(
    'deletes the person %s without asking about an invalid edit',
    async (_, remove) => {
      const store = makeStore(false, stage, requiredNameCodebook);
      const { nameInput } = await openAlice(store);

      fireEvent.change(nameInput, { target: { value: '' } });
      act(remove);

      await waitFor(() =>
        expect(store.getState().session.network.nodes).toHaveLength(1),
      );
      act(() => {
        tapNode(screen.getByRole('button', { name: /bob/i }));
      });
      expect(await screen.findByDisplayValue('Bob Jones')).toBeTruthy();
      expect(screen.queryByRole('dialog', discardDialog)).toBeNull();
    },
  );

  it('asks before moving off an edit the store refused, and saves it once the store takes it', async () => {
    const refusing = { on: true, refused: 0 };
    const refuseNodeUpdates: Middleware = () => (next) => (action) => {
      if (refusing.on && updateNode.fulfilled.match(action)) {
        refusing.refused += 1;
        throw new Error('Refused');
      }
      return next(action);
    };
    const store = makeStore(false, stage, codebook, [refuseNodeUpdates]);
    const { nameInput } = await openAlice(store);

    fireEvent.change(nameInput, { target: { value: 'Alice Updated' } });
    // The autosave is refused. The interview reports that itself
    // (RefusedWriteDialog), so the form shows no error of its own.
    await waitFor(() => expect(refusing.refused).toBeGreaterThan(0), {
      timeout: 2000,
    });
    expect(
      screen.queryByText('An error occurred while submitting the form.'),
    ).toBeNull();

    act(() => {
      tapNode(screen.getByRole('button', { name: /bob/i }));
    });
    expect(await screen.findByRole('dialog', discardDialog)).toHaveTextContent(
      'Do you want to discard your changes?',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', discardDialog)).toBeNull(),
    );
    expect(screen.getByLabelText(/full name/i)).toHaveValue('Alice Updated');
    expect(storedName(store, NODE_A_ID)).toBe('Alice Smith');

    refusing.on = false;
    act(() => {
      tapNode(screen.getByRole('button', { name: /bob/i }));
    });
    expect(await screen.findByDisplayValue('Bob Jones')).toBeTruthy();
    expect(storedName(store, NODE_A_ID)).toBe('Alice Updated');
  });

  it('keeps the answer an undo puts back when the drawer then closes', async () => {
    const store = makeStore();
    const { nameInput } = await openAlice(store);

    fireEvent.change(nameInput, { target: { value: 'Alice Updated' } });
    await waitFor(
      () => expect(storedName(store, NODE_A_ID)).toBe('Alice Updated'),
      { timeout: 2000 },
    );
    await act(async () => {
      fireEvent.keyDown(screen.getByTestId('network-composer'), {
        key: 'z',
        metaKey: true,
      });
    });
    await waitFor(() =>
      expect(storedName(store, NODE_A_ID)).toBe('Alice Smith'),
    );

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    });
    await waitFor(() =>
      expect(screen.queryByTestId('inspector-panel')).toBeNull(),
    );
    expect(storedName(store, NODE_A_ID)).toBe('Alice Smith');
  });
});

describe('NetworkComposer inspector — no attributes', () => {
  it('opens the drawer with only its Delete action when the node has no form', async () => {
    const stageNoForm = { ...stage, nodes: [personEntry(undefined)] };
    const store = makeStore(false, stageNoForm);
    renderInterface(store, stageNoForm);

    const nodeA = await screen.findByRole('button', { name: /alice/i });
    act(() => {
      tapNode(nodeA);
    });

    expect(await screen.findByRole('button', { name: 'Delete' })).toBeTruthy();
    // A node with a form would render its field; here there is none, and no
    // sentence stands in for it.
    expect(screen.queryByLabelText(/full name/i)).toBeNull();
    expect(screen.queryByText(/no attributes to edit/i)).toBeNull();
  });
});
