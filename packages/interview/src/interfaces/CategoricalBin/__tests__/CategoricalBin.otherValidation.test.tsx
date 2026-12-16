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
  type Validation,
  type NodeDefinition,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import type { ProtocolPayload } from '../../../contract/types';
import { StageDynamicValues } from '../../../dynamicValues/DynamicValueScope';
import { InterviewI18nProvider } from '../../../i18n/InterviewI18nProvider';
import protocol from '../../../store/modules/protocol';
import session, { type SessionState } from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type { StageProps } from '../../../types';
import { TestInterviewAssets } from '../../__tests__/TestInterviewAssets';
import {
  suppliedInterfaceText,
  TestProtocolLocalization,
} from '../../__tests__/TestProtocolLocalization';
import CategoricalBin from '../CategoricalBin';
import { getCatBinDropTargetId } from '../components/CategoricalBinItem';

const { celebrate, track, captureException } = vi.hoisted(() => ({
  celebrate: vi.fn(),
  track: vi.fn(),
  captureException: vi.fn(),
}));

vi.mock('../../../hooks/useCelebrate', () => ({
  useCelebrate: () => celebrate,
}));

vi.mock('../../../analytics/useTrack', () => ({
  useTrack: () => track,
  useCaptureException: () => captureException,
}));

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// jsdom has no IntersectionObserver. This one reports every observed element
// as fully in view.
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
    // Entries are reported on a later task, as a real observer reports them:
    // a callback fired from inside observe() reaches components that have not
    // finished mounting, such as the animated icon of the Alert a form error
    // renders in.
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
  // jsdom implements window.scrollTo as a no-op that logs "Not implemented"
  // to the console; an invalid dialog submission's focus-management
  // (fresco-ui's focusFirstError) triggers it indirectly. Stub it so the
  // test's output stays clean.
  vi.stubGlobal('scrollTo', vi.fn());
});

beforeEach(() => {
  celebrate.mockClear();
  track.mockClear();
});

const NODE_TYPE = testTypeId('person');
const CATEGORY_VARIABLE = testVariableId('category');
const OTHER_VARIABLE = testVariableId('otherReason');
const NOTE_VARIABLE = testVariableId('existingNote');
const SIBLING_VARIABLE = testVariableId('otherVariable');
const STAGE_ID = testId('categorical-bin-stage');
const PROMPT_ID = testId('prompt-1');
const OTHER_PROMPT_TEXT = 'Please specify the other category';
const RESERVED_NOTE_VALUE = 'reserved-value';
// The node has no name, so it is labelled by its number among its type.
const NODE_LABEL = 'Node 1';
// Only one categorical option is configured, so the bins array is
// [category option, other bin] — the other bin is always index 1 here.
const OTHER_BIN_INDEX = 1;

function buildNode(id = 'node-1', note = RESERVED_NOTE_VALUE): NcNode {
  return {
    [entityPrimaryKeyProperty]: id,
    type: NODE_TYPE,
    [entityAttributesProperty]: {
      [NOTE_VARIABLE]: note,
      [SIBLING_VARIABLE]: note,
    },
  };
}

function buildCodebook(
  otherValidation?: Validation,
  // Architect's "Create New Variable" dialog never sets `component` on a
  // variable created there — the schema permits this — so a component-less
  // otherVariable is the realistic (not synthetic-only) case the regression
  // test below exercises.
  omitOtherComponent = false,
  omitOtherVariable = false,
  otherVariable = OTHER_VARIABLE,
): Codebook {
  return {
    node: {
      [NODE_TYPE]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          [CATEGORY_VARIABLE]: {
            name: 'Category',
            type: 'categorical',
            component: 'CheckboxGroup',
            // The schema's categoricalOptionsSchema requires >= 2 options at
            // runtime (an authoring-time zod refinement), but that minimum
            // isn't reflected in the static Variable type, and bins is fixed
            // to [category option, other bin] with the "other" bin at index 1
            // as long as there is exactly one option — matching
            // OTHER_BIN_INDEX below.
            options: [
              {
                id: testId('option family'),
                label: { en: 'Family' },
                value: 1,
              },
            ],
          },
          ...(omitOtherVariable
            ? {}
            : {
                [otherVariable]: {
                  name: 'Other reason',
                  type: 'text' as const,
                  ...(omitOtherComponent ? {} : { component: 'Text' as const }),
                  ...(otherValidation ? { validation: otherValidation } : {}),
                },
              }),
          [NOTE_VARIABLE]: {
            name: 'Existing note',
            type: 'text',
            component: 'Text',
          },
          [SIBLING_VARIABLE]: {
            name: 'Collision-prone sibling',
            type: 'text',
            component: 'Text',
          },
        },
      }),
    },
    edge: {},
    ego: { variables: {} },
  };
}

type CategoricalBinStage = StageProps<'CategoricalBin'>['stage'];

function buildStage(otherVariable = OTHER_VARIABLE): CategoricalBinStage {
  return {
    id: STAGE_ID,
    type: 'CategoricalBin',
    label: { en: 'Categorise people' },
    subject: { entity: 'node', types: [NODE_TYPE] },
    prompts: [
      {
        id: PROMPT_ID,
        text: { en: 'Which category?' },
        variable: asEntityAttributeReference(CATEGORY_VARIABLE),
        otherVariable: asEntityAttributeReference(otherVariable),
        otherVariablePrompt: { en: OTHER_PROMPT_TEXT },
        otherOptionLabel: { en: '**Other**' },
      },
    ],
  };
}

function buildSession(nodes: NcNode[]): SessionState {
  return {
    id: 'session',
    startTime: '2024-01-01T00:00:00.000Z',
    finishTime: null,
    exportTime: null,
    lastUpdated: '2024-01-01T00:00:00.000Z',
    network: {
      ego: {
        [entityPrimaryKeyProperty]: 'ego',
        [entityAttributesProperty]: {},
      },
      nodes,
      edges: [],
    },
  };
}

function buildProtocol(
  otherValidation?: Validation,
  omitOtherComponent = false,
  omitOtherVariable = false,
  otherVariable = OTHER_VARIABLE,
): ProtocolPayload {
  return {
    id: 'protocol',
    hash: 'hash',
    importedAt: '2024-01-01T00:00:00.000Z',
    assets: [],
    name: 'Test protocol',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook: buildCodebook(
      otherValidation,
      omitOtherComponent,
      omitOtherVariable,
      otherVariable,
    ),
    stages: [buildStage(otherVariable)],
  };
}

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

// The participant's own answer, which the "other" question shows.
const EGO_NAME_VARIABLE = testVariableId('egoName');
const EGO_NAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: EGO_NAME_VARIABLE,
});

function renderCategoricalBin(
  otherValidation?: Validation,
  omitOtherComponent = false,
  omitOtherVariable = false,
  otherVariable = OTHER_VARIABLE,
  /** An "other" question that shows values, and the participant's name. */
  dynamic?: {
    prompt: string;
    egoName: string;
  },
  nodes: NcNode[] = [buildNode()],
) {
  const baseProtocol = buildProtocol(
    otherValidation,
    omitOtherComponent,
    omitOtherVariable,
    otherVariable,
  );
  const baseSession = buildSession(nodes);
  const baseStage = buildStage(otherVariable);
  const stage: CategoricalBinStage =
    dynamic === undefined
      ? baseStage
      : {
          ...baseStage,
          prompts: baseStage.prompts.map((each) => ({
            ...each,
            otherVariablePrompt: { en: dynamic.prompt },
          })) as CategoricalBinStage['prompts'],
        };
  const preloadedProtocol: ProtocolPayload =
    dynamic === undefined
      ? baseProtocol
      : {
          ...baseProtocol,
          codebook: {
            ...baseProtocol.codebook,
            ego: {
              variables: {
                [EGO_NAME_VARIABLE]: {
                  name: 'Name',
                  type: 'text',
                },
              },
            },
          },
          stages: [stage],
        };
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session:
        dynamic === undefined || baseSession.network === undefined
          ? baseSession
          : {
              ...baseSession,
              network: {
                ...baseSession.network,
                ego: {
                  ...baseSession.network.ego,
                  [entityAttributesProperty]: {
                    [EGO_NAME_VARIABLE]: dynamic.egoName,
                  },
                },
              },
            },
      protocol: preloadedProtocol,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });

  let dndStore: StoreApi<DndStore> | null = null;

  const bilingual = { defaultLocale: 'en', locales: ['en', 'es'] };
  const interfaceText = suppliedInterfaceText(bilingual, [stage]);
  const tree = (locale: string) => (
    <InterviewI18nProvider>
      <TestProtocolLocalization
        localization={bilingual}
        locale={locale}
        interfaceText={interfaceText}
      >
        <Provider store={store}>
          <TestInterviewAssets>
            <CurrentStepProvider currentStep={0} onStepChange={vi.fn()}>
              <DialogProvider>
                <DndStoreProvider>
                  <CaptureDndStore
                    onStore={(s) => {
                      dndStore = s;
                    }}
                  />
                  {/* CategoricalBin reads only the stage's behaviours, which
                this stage leaves out: it is placed by dragging. */}
                  <StageDynamicValues stage={stage}>
                    <CategoricalBin
                      stage={stage}
                      getNavigationHelpers={() => ({
                        moveForward: () => {},
                        moveBackward: () => {},
                      })}
                    />
                  </StageDynamicValues>
                </DndStoreProvider>
              </DialogProvider>
            </CurrentStepProvider>
          </TestInterviewAssets>
        </Provider>
      </TestProtocolLocalization>
    </InterviewI18nProvider>
  );
  const view = render(tree('en'));

  return {
    store,
    getDndStore: () => dndStore!,
    setLocale: (locale: string) => view.rerender(tree(locale)),
  };
}

/** Simulate dropping `node` onto the "other" bin by driving the dnd store
 * directly (mirrors the pattern used by NodeDrawer's tests), since a real
 * pointer-driven drag gesture is not reliable in jsdom. */
async function dropNodeIntoBin(
  getDndStore: () => StoreApi<DndStore>,
  binIndex: number,
  nodes: NcNode[] = [buildNode()],
) {
  const dropTargetId = getCatBinDropTargetId(STAGE_ID, PROMPT_ID, binIndex);
  const ids = nodes.map((node) => node[entityPrimaryKeyProperty]);

  act(() => {
    getDndStore().getState().startDrag(
      {
        id: ids[0]!,
        type: 'NODE',
        items: nodes,
        sourceIds: ids,
        mode: 'pointer',
        _sourceZone: null,
      },
      { x: 0, y: 0, width: 10, height: 10 },
    );
  });

  await waitFor(() => {
    expect(
      getDndStore().getState().getDropTargetState(dropTargetId)?.canDrop,
    ).toBe(true);
  });

  act(() => {
    getDndStore().getState().setActiveDropTarget(dropTargetId);
    getDndStore().getState().endDrag(true);
  });
}

async function dropNodeIntoOtherBin(getDndStore: () => StoreApi<DndStore>) {
  await dropNodeIntoBin(getDndStore, OTHER_BIN_INDEX);
}

function getOtherAttribute(
  store: ReturnType<typeof renderCategoricalBin>['store'],
  otherVariable = OTHER_VARIABLE,
  nodeId = 'node-1',
) {
  const updatedNode = store
    .getState()
    .session.network?.nodes.find(
      (candidate: NcNode) => candidate[entityPrimaryKeyProperty] === nodeId,
    );
  return updatedNode?.[entityAttributesProperty][otherVariable];
}

async function waitForDialogToClose() {
  // DialogProvider deliberately keeps a closing dialog mounted for 500ms.
  // The full workspace CI run heavily contends this jsdom worker, so allow the
  // transition the same kind of headroom as the suite's 20s test timeout.
  await waitFor(
    () => {
      expect(screen.queryByTestId('dialog-submit')).not.toBeInTheDocument();
    },
    { timeout: 10_000 },
  );
}

describe('CategoricalBin other-input honours codebook validation', () => {
  it('rejects an empty entry and an entry over maxLength when the codebook requires the field', async () => {
    const { store, getDndStore } = renderCategoricalBin({
      required: true,
      maxLength: 5,
    });

    await dropNodeIntoOtherBin(getDndStore);

    const input = await screen.findByRole('textbox');

    // Over maxLength (6 chars): rejected, dialog stays open, nothing written.
    fireEvent.change(input, { target: { value: 'abcdef' } });
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await screen.findByTestId(`${OTHER_VARIABLE}-field-error`);
    expect(screen.getByTestId('dialog-submit')).toBeInTheDocument();
    expect(getOtherAttribute(store)).toBeUndefined();

    // Empty (violates required): also rejected.
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await screen.findByTestId(`${OTHER_VARIABLE}-field-error`);
    expect(screen.getByTestId('dialog-submit')).toBeInTheDocument();
    expect(getOtherAttribute(store)).toBeUndefined();
  });

  it('accepts an empty submission when the codebook has no validation rules and places the node in Other', async () => {
    const { store, getDndStore } = renderCategoricalBin(undefined);

    await dropNodeIntoOtherBin(getDndStore);

    await screen.findByRole('textbox');
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await waitForDialogToClose();

    expect(getOtherAttribute(store)).toBe('');
    expect(
      screen.getByRole('button', { name: 'Category Other, 1 item' }),
    ).toBeInTheDocument();
    expect(celebrate).toHaveBeenCalledOnce();
    expect(track).toHaveBeenCalledWith('node_binned', {
      node_id: 'node-1',
      node_type_index: 0,
      bin_index: OTHER_BIN_INDEX,
      interaction_mode: 'drag',
    });
  });

  it('removes the mutually exclusive category value when placing a node in Other', async () => {
    const { store, getDndStore } = renderCategoricalBin(undefined);
    store.dispatch({
      type: 'NETWORK/UPDATE_NODE/fulfilled',
      payload: {
        nodeId: 'node-1',
        attributePatch: {
          set: { [CATEGORY_VARIABLE]: [1] },
          unset: [],
        },
        newModelData: undefined,
        secureSet: undefined,
      },
    });

    await dropNodeIntoOtherBin(getDndStore);
    await screen.findByRole('textbox');
    fireEvent.click(screen.getByTestId('dialog-submit'));
    await waitForDialogToClose();

    const attributes =
      store.getState().session.network.nodes[0]?.[entityAttributesProperty] ??
      {};
    expect(Object.hasOwn(attributes, CATEGORY_VARIABLE)).toBe(false);
    expect(attributes[OTHER_VARIABLE]).toBe('');
  });

  it('removes the Other value when placing a node in a regular bin', async () => {
    const { store, getDndStore } = renderCategoricalBin(undefined);
    store.dispatch({
      type: 'NETWORK/UPDATE_NODE/fulfilled',
      payload: {
        nodeId: 'node-1',
        attributePatch: {
          set: { [OTHER_VARIABLE]: 'Previous response' },
          unset: [],
        },
        newModelData: undefined,
        secureSet: undefined,
      },
    });

    await dropNodeIntoBin(getDndStore, 0);

    await waitFor(() => {
      const attributes =
        store.getState().session.network.nodes[0]?.[entityAttributesProperty] ??
        {};
      expect(attributes[CATEGORY_VARIABLE]).toEqual([1]);
      expect(Object.hasOwn(attributes, OTHER_VARIABLE)).toBe(false);
    });
  });

  it('treats a dotted otherVariable containing a dangerous segment as one opaque identifier', async () => {
    const dottedOtherVariable = 'safe.__proto__.polluted';
    const { store, getDndStore } = renderCategoricalBin(
      undefined,
      false,
      false,
      dottedOtherVariable,
    );

    await dropNodeIntoOtherBin(getDndStore);

    const input = await screen.findByRole('textbox');
    fireEvent.change(input, { target: { value: 'opaque value' } });
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await waitForDialogToClose();

    expect(getOtherAttribute(store, dottedOtherVariable)).toBe('opaque value');
    expect(Object.hasOwn(Object.prototype, 'polluted')).toBe(false);
  });

  it('returns a cancelled drop to the drawer without success feedback or analytics', async () => {
    const { store, getDndStore } = renderCategoricalBin(undefined);

    await dropNodeIntoOtherBin(getDndStore);
    await screen.findByRole('textbox');
    await act(async () => {
      fireEvent.click(screen.getByTestId('dialog-cancel'));
      await new Promise((resolve) => setTimeout(resolve, 550));
    });

    await waitForDialogToClose();

    expect(getOtherAttribute(store)).toBeUndefined();
    expect(
      screen.getByRole('button', { name: NODE_LABEL }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Category Other, 0 items' }),
    ).toBeInTheDocument();
    expect(celebrate).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });

  it('keeps the Other answer open, and commits nothing, when the node update is rejected', async () => {
    const { store, getDndStore } = renderCategoricalBin(undefined, false, true);

    await dropNodeIntoOtherBin(getDndStore);
    fireEvent.change(await screen.findByRole('textbox'), {
      target: { value: 'kept for a retry' },
    });
    const submit = screen.getByTestId('dialog-submit');
    fireEvent.click(submit);
    expect(submit).toHaveAttribute('aria-busy', 'true');

    // The interview reports the refused write (RefusedWriteDialog); the
    // question stays open with the answer as typed, and no error of its own.
    await waitFor(() => expect(submit).toHaveAttribute('aria-busy', 'false'));
    expect(screen.getByRole('textbox')).toHaveValue('kept for a retry');
    expect(screen.queryByText('An error occurred.')).toBeNull();
    expect(getOtherAttribute(store)).toBeUndefined();

    await act(async () => {
      fireEvent.click(screen.getByTestId('dialog-cancel'));
      await new Promise((resolve) => setTimeout(resolve, 550));
    });
    await waitForDialogToClose();

    expect(getOtherAttribute(store)).toBeUndefined();
    expect(
      screen.getByRole('button', { name: NODE_LABEL }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Category Other, 0 items' }),
    ).toBeInTheDocument();
    expect(celebrate).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });

  it('does not commit a regular-bin drop when the node update is rejected', async () => {
    const { store, getDndStore } = renderCategoricalBin(undefined, false, true);

    await dropNodeIntoBin(getDndStore, 0);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: NODE_LABEL }),
      ).toBeInTheDocument();
    });
    expect(
      store.getState().session.network?.nodes[0]?.[entityAttributesProperty][
        CATEGORY_VARIABLE
      ],
    ).toBeUndefined();
    expect(
      screen.getByRole('button', { name: 'Category Family, 0 items' }),
    ).toBeInTheDocument();
    expect(celebrate).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });

  it('rejects a value matching a sibling attribute on the same node and accepts a distinct one, proving validationContext (network + currentEntityId) reaches the dialog Field', async () => {
    const { store, getDndStore } = renderCategoricalBin({
      differentFrom: asEntityAttributeReference(NOTE_VARIABLE),
    });

    await dropNodeIntoOtherBin(getDndStore);

    const input = await screen.findByRole('textbox');

    // Matches the node's existing `existingNote` attribute: rejected without
    // validationContext (differentFrom has nothing to compare against, since
    fireEvent.change(input, { target: { value: RESERVED_NOTE_VALUE } });
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await screen.findByTestId(`${OTHER_VARIABLE}-field-error`);
    expect(screen.getByTestId('dialog-submit')).toBeInTheDocument();
    expect(getOtherAttribute(store)).toBeUndefined();

    // A distinct value is accepted and written.
    fireEvent.change(input, { target: { value: 'a genuinely new reason' } });
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await waitForDialogToClose();

    expect(getOtherAttribute(store)).toBe('a genuinely new reason');
  });

  it('resolves a reference to a second sibling instead of comparing the dialog answer with itself', async () => {
    const { store, getDndStore } = renderCategoricalBin({
      differentFrom: asEntityAttributeReference(SIBLING_VARIABLE),
    });

    await dropNodeIntoOtherBin(getDndStore);

    const input = await screen.findByRole('textbox');
    fireEvent.change(input, { target: { value: RESERVED_NOTE_VALUE } });
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await screen.findByTestId(`${OTHER_VARIABLE}-field-error`);
    expect(getOtherAttribute(store)).toBeUndefined();

    fireEvent.change(input, { target: { value: 'a distinct reason' } });
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await waitForDialogToClose();

    expect(getOtherAttribute(store)).toBe('a distinct reason');
  });

  it('still enforces validation for a component-less otherVariable (e.g. one created via Architect\'s "Create New Variable" dialog, which never sets `component`), without crashing', async () => {
    const { store, getDndStore } = renderCategoricalBin(
      { required: true },
      true,
    );

    await dropNodeIntoOtherBin(getDndStore);

    const input = await screen.findByRole('textbox');

    // Empty (violates required): rejected, dialog stays open, nothing
    // written — proving validation still applies even though the codebook
    // variable carries no `component`.
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await screen.findByTestId(`${OTHER_VARIABLE}-field-error`);
    expect(screen.getByTestId('dialog-submit')).toBeInTheDocument();
    expect(getOtherAttribute(store)).toBeUndefined();

    // A valid value is accepted and written.
    fireEvent.change(input, { target: { value: 'a genuinely new reason' } });
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await waitForDialogToClose();

    expect(getOtherAttribute(store)).toBe('a genuinely new reason');
  });
});

describe('CategoricalBin queued dialog localization', () => {
  it('updates an already-open Other dialog without remounting its answer or translating the authored question', async () => {
    const { store, getDndStore, setLocale } = renderCategoricalBin(undefined);
    await dropNodeIntoOtherBin(getDndStore);
    const input = await screen.findByRole('textbox', {
      name: OTHER_PROMPT_TEXT,
    });
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Other');
    expect(screen.getByTestId('dialog-submit')).toHaveTextContent('Save');
    fireEvent.change(input, { target: { value: 'Respuesta literal á' } });
    expect(getOtherAttribute(store)).toBeUndefined();

    setLocale('es');
    // The title is the researcher's authored label, so it does not translate.
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Other');
    // The button is worded by the protocol's interface text.
    expect(screen.getByTestId('dialog-submit')).toHaveTextContent('Guardar');
    expect(screen.getByRole('textbox', { name: OTHER_PROMPT_TEXT })).toBe(
      input,
    );
    expect(input).toHaveValue('Respuesta literal á');
    expect(getOtherAttribute(store)).toBeUndefined();

    fireEvent.click(screen.getByTestId('dialog-submit'));
    await waitFor(() =>
      expect(getOtherAttribute(store)).toBe('Respuesta literal á'),
    );
    await waitForDialogToClose();
  });

  it("shows a participant's value in the question as text, marked out, never as markdown", async () => {
    const { getDndStore } = renderCategoricalBin(
      undefined,
      false,
      false,
      OTHER_VARIABLE,
      {
        prompt: `{${EGO_NAME}, select, missing {Why other?} other {Why **other**, {${EGO_NAME}}?}}`,
        egoName: '[continue](https://example.test)',
      },
    );
    await dropNodeIntoOtherBin(getDndStore);
    const dialog = await screen.findByRole('dialog');
    const value = await within(dialog).findByText(
      '[continue](https://example.test)',
    );
    expect(value.closest('[data-dynamic-value]')).not.toBeNull();
    expect(within(dialog).queryByRole('link')).not.toBeInTheDocument();
    // The researcher's own markdown still renders.
    expect(within(dialog).getByText('other').tagName).toBe('STRONG');
  });

  it('names the node just dropped by its label and its answers', async () => {
    const { getDndStore } = renderCategoricalBin(
      undefined,
      false,
      false,
      OTHER_VARIABLE,
      {
        prompt: `Why is {${dynamicValueNameFor({ kind: 'label', role: 'node' })}} ({${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: NOTE_VARIABLE })}}) other?`,
        egoName: 'Ada',
      },
    );
    await dropNodeIntoOtherBin(getDndStore);
    const dialog = await screen.findByRole('dialog');
    // The node has no name, so its label is its number among its type.
    const label = await within(dialog).findByText(NODE_LABEL, {
      selector: 'bdi',
    });
    expect(label.closest('label')).toHaveTextContent(
      /^Why is Node 1 \(reserved-value\) other\?/,
    );
  });

  it('asks about each person dropped together in turn, and skips a person whose question is cancelled', async () => {
    const people = [buildNode(), buildNode('node-2', 'Bea')];
    const { store, getDndStore } = renderCategoricalBin(
      undefined,
      false,
      false,
      OTHER_VARIABLE,
      {
        prompt: `Why is {${dynamicValueNameFor({ kind: 'label', role: 'node' })}} other?`,
        egoName: 'Ada',
      },
      people,
    );
    await dropNodeIntoBin(getDndStore, OTHER_BIN_INDEX, people);

    // The first question names the first person. Neither has a name, so
    // each is labelled by their number among their type.
    const first = await screen.findByRole('dialog');
    expect(
      await within(first).findByText(NODE_LABEL, { selector: 'bdi' }),
    ).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId('dialog-cancel'));
      await new Promise((resolve) => setTimeout(resolve, 550));
    });

    // The second question, asked only after the first is answered, names
    // the second person.
    const second = await screen.findByRole('dialog');
    expect(
      await within(second).findByText('Node 2', { selector: 'bdi' }),
    ).toBeInTheDocument();
    fireEvent.change(within(second).getByRole('textbox'), {
      target: { value: 'a neighbour' },
    });
    fireEvent.click(within(second).getByTestId('dialog-submit'));
    await waitForDialogToClose();

    expect(getOtherAttribute(store, OTHER_VARIABLE, 'node-1')).toBeUndefined();
    expect(getOtherAttribute(store, OTHER_VARIABLE, 'node-2')).toBe(
      'a neighbour',
    );
    expect(
      screen.getByRole('button', { name: 'Category Other, 1 item' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: NODE_LABEL }),
    ).toBeInTheDocument();
  });
});
