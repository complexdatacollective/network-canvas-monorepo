import { act, render, waitFor } from '@testing-library/react';
import { type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import {
  asEntityAttributeReference,
  type Variable,
} from '@codaco/protocol-validation';
import { formOf } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';
import type { DropTargetProp } from '../../../components/dragAndDropProps';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { getStageNodeCount } from '../../../selectors/session';
import { updatePrompt } from '../../../store/modules/session';
import type { StageProps } from '../../../types';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import {
  createEncryptionStore,
  encryptionFor,
  unlockWith,
} from '../../Anonymisation/__tests__/encryptionFixtures';
import { readEncryptedAttribute } from '../../Anonymisation/decryptionScope';
import { decryptValue } from '../../Anonymisation/encryptionFormat';

// The main list's drop handler is the subject; everything else the stage
// renders is stubbed.
type DropOnList = DropTargetProp['onDrop'];
const mainListDrops: DropOnList[] = [];

vi.mock('../../../components/NodeList', () => ({
  default: (props: { id?: string; dropTarget?: DropTargetProp }) => {
    if (props.id === 'MAIN_NODE_LIST' && props.dropTarget) {
      mainListDrops.push(props.dropTarget.onDrop);
    }
    return null;
  },
}));
vi.mock('../../../components/NodeBin', () => ({ default: () => null }));
vi.mock('../../../components/Prompts', () => ({ default: () => null }));
// Whether the stage still lets people be added from a panel or the form. A
// panel is asked about someone new to the stage.
const addingAllowed = { fromPanels: true, fromForm: true };
let isPanelNodeDisabled: ((node: NcNode) => boolean) | undefined;
vi.mock('../components/NodePanels', () => ({
  default: (props: { isNodeDisabled: (node: NcNode) => boolean }) => {
    isPanelNodeDisabled = props.isNodeDisabled;
    addingAllowed.fromPanels = !props.isNodeDisabled({
      [entityPrimaryKeyProperty]: 'someone-new',
      type: NODE_TYPE,
      [entityAttributesProperty]: {},
    });
    return null;
  },
}));
vi.mock('../components/NodeForm', () => ({
  default: (props: { disabled: boolean }) => {
    addingAllowed.fromForm = !props.disabled;
    return null;
  },
}));
vi.mock('../components/QuickNodeForm', () => ({ default: () => null }));
vi.mock('../../../hooks/useMediaQuery', () => ({ default: () => false }));

const { default: NameGenerator } = await import('../NameGenerator');

const NODE_TYPE = testTypeId('person');
const NAME_VAR = testVariableId('var-name');
const NICKNAME_VAR = testVariableId('var-nickname');
const PASSPHRASE = 'name generator passphrase';

const variables: Record<string, Variable> = {
  [NAME_VAR]: {
    name: 'name',
    type: 'text',
    component: 'Text',
    encrypted: true,
  },
  [NICKNAME_VAR]: {
    name: 'nickname',
    type: 'text',
    component: 'Text',
  },
};

// The stage's own form asks only for a value that is not encrypted, so the
// encrypted name can only arrive through the panel's external data.
const stage: StageProps<'NameGenerator'>['stage'] = {
  id: testId('ng1'),
  type: 'NameGenerator',
  label: { en: 'Name Generator' },
  subject: { entity: 'node', types: [NODE_TYPE] },
  form: {
    title: { en: 'Add a person' },
    ...formOf([
      {
        id: testId('field-1'),
        variable: asEntityAttributeReference(NICKNAME_VAR),
        prompt: { en: 'Nickname' },
      },
    ]),
  },
  panels: [
    {
      id: testId('panel-1'),
      title: { en: 'Roster' },
      dataSource: 'roster-asset',
      // Validation refuses a column mapped to an encrypted attribute, because
      // the data file is stored unencrypted. The stage still protects an
      // encrypted answer that reaches it, which is what these tests check.
      columnMapping: [
        { column: 'name', variable: asEntityAttributeReference(NAME_VAR) },
      ],
    },
  ],
  prompts: [{ id: testId('p1'), text: { en: 'Name the people you know' } }],
};

const externalNode: NcNode = {
  [entityPrimaryKeyProperty]: 'roster-row-1',
  type: NODE_TYPE,
  [entityAttributesProperty]: { [NAME_VAR]: 'Alice' },
};

async function makeStore({
  unlocked,
  stageToRender = stage,
  nodes = [],
}: {
  unlocked: boolean;
  stageToRender?: StageProps<'NameGenerator'>['stage'];
  nodes?: NcNode[];
}) {
  const store = createEncryptionStore(nodes, [stageToRender], variables);
  if (unlocked) await unlockWith(store, PASSPHRASE);
  return store;
}

function renderStage(
  store: Awaited<ReturnType<typeof makeStore>>,
  stageToRender: StageProps<'NameGenerator'>['stage'] = stage,
) {
  mainListDrops.length = 0;
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <TestProtocolLocalization>
          <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
            {children}
          </CurrentStepProvider>
        </TestProtocolLocalization>
      </Provider>
    );
  }
  render(
    <NameGenerator
      stage={stageToRender}
      getNavigationHelpers={() => ({
        moveForward: vi.fn(),
        moveBackward: vi.fn(),
      })}
    />,
    { wrapper: Wrapper },
  );
  const drop = mainListDrops.at(-1);
  if (!drop) throw new Error('Expected the main list to accept drops');
  return drop;
}

describe('NameGenerator with an encrypted variable in panel data', () => {
  it('stores a dropped external value as ciphertext bound to the id the person keeps', async () => {
    const store = await makeStore({ unlocked: true });
    const drop = renderStage(store);

    // The list says it took the drop once the person is stored, which is
    // when its drop sound plays.
    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      taken = await drop([externalNode]);
    });
    expect(taken).toBe(true);

    await waitFor(() => {
      expect(store.getState().session.network.nodes).toHaveLength(1);
    });
    const [node] = store.getState().session.network.nodes;
    expect(node?.[entityPrimaryKeyProperty]).toBe('roster-row-1');
    const stored = node
      ? readEncryptedAttribute(node, NAME_VAR, variables)
      : undefined;
    if (stored?.status !== 'encrypted') {
      throw new Error('Expected the name to be stored encrypted');
    }
    expect(stored.value.nodeId).toBe('roster-row-1');
    const { key } = await encryptionFor(PASSPHRASE);
    await expect(decryptValue(key, stored.value, stored.value)).resolves.toBe(
      'Alice',
    );
  });

  it('asks for the passphrase instead of storing a dropped encrypted value it could not save', async () => {
    const store = await makeStore({ unlocked: false });
    const drop = renderStage(store);
    const before = store.getState().session.network;
    expect(store.getState().ui.showPassphrasePrompter).toBe(false);

    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      taken = await drop([externalNode]);
      await encryptionFor(PASSPHRASE);
    });

    // Refused, so the list's drop sound does not play.
    expect(taken).toBe(false);
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);
    expect(store.getState().session.network).toBe(before);
  });

  it('stores everyone dropped together', async () => {
    const store = await makeStore({ unlocked: true });
    const drop = renderStage(store);
    const secondNode: NcNode = {
      [entityPrimaryKeyProperty]: 'roster-row-2',
      type: NODE_TYPE,
      [entityAttributesProperty]: { [NAME_VAR]: 'Bea' },
    };

    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      taken = await drop([externalNode, secondNode]);
    });

    expect(taken).toBe(true);
    await waitFor(() => {
      expect(
        store
          .getState()
          .session.network.nodes.map((node) => node[entityPrimaryKeyProperty]),
      ).toEqual(['roster-row-1', 'roster-row-2']);
    });
  });

  it('stores nobody dropped together, and asks once for the passphrase, when it could not save them', async () => {
    const store = await makeStore({ unlocked: false });
    const drop = renderStage(store);
    const before = store.getState().session.network;

    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      taken = await drop([
        externalNode,
        { ...externalNode, [entityPrimaryKeyProperty]: 'roster-row-2' },
      ]);
      await encryptionFor(PASSPHRASE);
    });

    expect(taken).toBe(false);
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);
    expect(store.getState().session.network).toBe(before);
  });
});

describe('NameGenerator with a maximum, while an add is under way', () => {
  const stageOfOne = { ...stage, behaviours: { maxNodes: 1 } };
  const secondNode: NcNode = {
    [entityPrimaryKeyProperty]: 'roster-row-2',
    type: NODE_TYPE,
    [entityAttributesProperty]: { [NAME_VAR]: 'Bea' },
  };

  const addedIds = (store: Awaited<ReturnType<typeof makeStore>>) =>
    store
      .getState()
      .session.network.nodes.map((node) => node[entityPrimaryKeyProperty]);

  it('lets no one else be added, or dropped, until the add finishes', async () => {
    const store = await makeStore({
      unlocked: true,
      stageToRender: stageOfOne,
    });
    renderStage(store, stageOfOne);
    expect(addingAllowed).toEqual({ fromPanels: true, fromForm: true });

    act(() => {
      void mainListDrops.at(-1)?.([externalNode]);
    });

    expect(store.getState().session.network.nodes).toEqual([]);
    expect(addingAllowed).toEqual({ fromPanels: false, fromForm: false });

    // A drag of a second person that began before the first was dropped.
    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      taken = await mainListDrops.at(-1)?.([secondNode]);
    });

    expect(taken).toBe(false);
    await store.writesSettled();
    expect(addedIds(store)).toEqual(['roster-row-1']);
  });

  it('adds only as many of the people dropped together as the maximum allows', async () => {
    const store = await makeStore({
      unlocked: true,
      stageToRender: stageOfOne,
    });
    const drop = renderStage(store, stageOfOne);

    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      taken = await drop([externalNode, secondNode]);
    });

    expect(taken).toBe(true);
    await store.writesSettled();
    expect(addedIds(store)).toEqual(['roster-row-1']);
  });
});

describe('NameGenerator with a maximum, on a stage with several prompts', () => {
  const promptA = testId('p1');
  const promptB = testId('p2');
  const stageOfTwo: StageProps<'NameGenerator'>['stage'] = {
    ...stage,
    behaviours: { maxNodes: 2 },
    prompts: [
      { id: promptA, text: { en: 'Name the people you know' } },
      { id: promptB, text: { en: 'Name the people you trust' } },
    ],
  };
  const namedOnPromptA: NcNode = {
    [entityPrimaryKeyProperty]: 'already-named',
    type: NODE_TYPE,
    promptIDs: [promptA],
    [entityAttributesProperty]: { [NICKNAME_VAR]: 'Cy' },
  };

  it('still takes someone already named on this stage once the maximum is reached, refusing only the new people past it', async () => {
    const store = await makeStore({
      unlocked: true,
      stageToRender: stageOfTwo,
      nodes: [namedOnPromptA],
    });
    store.dispatch(updatePrompt(1));
    const drop = renderStage(store, stageOfTwo);

    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      taken = await drop([
        externalNode,
        { ...externalNode, [entityPrimaryKeyProperty]: 'roster-row-2' },
        namedOnPromptA,
      ]);
    });
    await store.writesSettled();

    expect(taken).toBe(true);
    const nodes = store.getState().session.network.nodes;
    expect(nodes.map((node) => node[entityPrimaryKeyProperty])).toEqual([
      'already-named',
      'roster-row-1',
    ]);
    expect(
      nodes.find((node) => node[entityPrimaryKeyProperty] === 'already-named')
        ?.promptIDs,
    ).toEqual([promptA, promptB]);
    expect(getStageNodeCount(store.getState(), 0)).toBe(2);
  });
});

describe('NameGenerator panels at the maximum, on a stage with several prompts', () => {
  const promptA = testId('p1');
  const promptB = testId('p2');
  const stageOfTwo: StageProps<'NameGenerator'>['stage'] = {
    ...stage,
    behaviours: { maxNodes: 2 },
    prompts: [
      { id: promptA, text: { en: 'Name the people you know' } },
      { id: promptB, text: { en: 'Name the people you trust' } },
    ],
  };
  const onPromptA = (id: string, nickname: string): NcNode => ({
    [entityPrimaryKeyProperty]: id,
    type: NODE_TYPE,
    promptIDs: [promptA],
    [entityAttributesProperty]: { [NICKNAME_VAR]: nickname },
  });

  it('lets someone already named on the stage be dragged in, and holds back someone new', async () => {
    const alice = onPromptA('alice', 'Alice');
    const store = await makeStore({
      unlocked: true,
      stageToRender: stageOfTwo,
      nodes: [alice, onPromptA('bob', 'Bob')],
    });
    store.dispatch(updatePrompt(1));
    renderStage(store, stageOfTwo);

    expect(isPanelNodeDisabled).toBeInstanceOf(Function);
    expect(isPanelNodeDisabled?.(alice)).toBe(false);
    expect(isPanelNodeDisabled?.(externalNode)).toBe(true);
    // From a panel of the existing network: in it, but on another stage.
    expect(
      isPanelNodeDisabled?.({
        ...externalNode,
        promptIDs: [testId('another-stage-prompt')],
      }),
    ).toBe(true);
  });

  it('holds back everyone while the passphrase its answers need is missing', async () => {
    // The stage's own form asks for the encrypted name.
    const askingForName: StageProps<'NameGenerator'>['stage'] = {
      ...stageOfTwo,
      form: {
        title: { en: 'Add a person' },
        ...formOf([
          {
            id: testId('field-name'),
            variable: asEntityAttributeReference(NAME_VAR),
            prompt: { en: 'Name' },
          },
        ]),
      },
    };
    const alice = onPromptA('alice', 'Alice');
    const store = await makeStore({
      unlocked: false,
      stageToRender: askingForName,
      nodes: [alice],
    });
    renderStage(store, askingForName);

    expect(isPanelNodeDisabled?.(alice)).toBe(true);
  });
});
