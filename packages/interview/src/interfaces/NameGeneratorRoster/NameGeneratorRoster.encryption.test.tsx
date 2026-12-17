import { act, render, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import type { Variable } from '@codaco/protocol-validation';
import {
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testVariableId } from '../../__tests__/testIds';
import type { DropTargetProp } from '../../components/dragAndDropProps';
import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import { InterviewI18nProvider } from '../../i18n/InterviewI18nProvider';
import { interviewToastManager } from '../../toast/interviewToastManager';
import type { StageProps } from '../../types';
import { TestInterviewAssets } from '../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../__tests__/TestProtocolLocalization';
import {
  createEncryptionStore,
  encryptedVariables,
  encryptionFor,
  AGE_VARIABLE,
  NAME_VARIABLE,
  NODE_TYPE,
  unlockWith,
} from '../Anonymisation/__tests__/encryptionFixtures';
import { readEncryptedAttribute } from '../Anonymisation/decryptionScope';
import { decryptValue } from '../Anonymisation/encryptionFormat';
import * as anonymisation from '../Anonymisation/utils';
import NameGeneratorRoster from './NameGeneratorRoster';
import type { UseItemElement } from './useItems';

const aliceRow = {
  _uid: 'roster-alice',
  type: NODE_TYPE,
  attributes: { [NAME_VARIABLE]: 'Alice', [AGE_VARIABLE]: 40 },
};

const bobRow = {
  _uid: 'roster-bob',
  type: NODE_TYPE,
  attributes: { [NAME_VARIABLE]: 'Bob', [AGE_VARIABLE]: 52 },
};

const external = vi.hoisted(() => ({
  rosterPeople: [] as {
    _uid: string;
    type: string;
    attributes: Record<string, string | number>;
  }[],
}));

vi.mock('../../hooks/useMediaQuery', () => ({ default: () => false }));

vi.mock('../../hooks/useExternalData', () => ({
  default: () => ({
    externalData: external.rosterPeople,
    status: { state: 'ready' },
  }),
}));

// The roster's virtualised cards do not lay out in jsdom, nor can a drag be
// performed there. What the roster hands its collection, and what it does with
// a drop onto the added list, is what is under test, so both are captured.
let roster: { items: UseItemElement[]; disabledKeys?: Iterable<unknown> } = {
  items: [],
};
vi.mock('@codaco/fresco-ui/collection/components/Collection', () => ({
  Collection: (props: {
    items: UseItemElement[];
    disabledKeys?: Iterable<unknown>;
  }) => {
    roster = props;
    return null;
  },
}));

type DropOnList = DropTargetProp['onDrop'];
let dropOnAddedList: DropOnList | undefined;
vi.mock('../../components/NodeList', () => ({
  default: (props: { dropTarget?: DropTargetProp }) => {
    dropOnAddedList = props.dropTarget?.onDrop;
    return null;
  },
}));

class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubObserver);
  vi.stubGlobal('IntersectionObserver', StubObserver);
});

beforeEach(() => {
  external.rosterPeople = [aliceRow];
});

afterEach(() => {
  vi.restoreAllMocks();
});

const stage: StageProps<'NameGeneratorRoster'>['stage'] = {
  id: testId('roster-stage'),
  type: 'NameGeneratorRoster',
  allAddedNotice: { en: 'There is nothing left to add from this list.' },
  unnamedLabel: { en: 'Unnamed {count}' },
  panelTitle: { en: 'Available to add' },
  label: { en: 'Roster' },
  subject: { entity: 'node', types: [NODE_TYPE] },
  dataSource: 'roster-data',
  prompts: [{ id: testId('prompt-1'), text: { en: 'Who do you know?' } }],
};

const PASSPHRASE = 'roster passphrase';

/**
 * Renders the roster in an interview where no passphrase has been entered
 * yet, or (`resumed`) one whose key is in force unless `locked`.
 */
async function renderRoster(
  interview: 'fresh' | { resumed: true; locked: boolean },
  variables?: Record<string, Variable>,
  rosterStage: StageProps<'NameGeneratorRoster'>['stage'] = stage,
) {
  const store = createEncryptionStore([], [rosterStage], variables);
  if (typeof interview === 'object' && !interview.locked) {
    await unlockWith(store, PASSPHRASE);
  }

  render(
    <InterviewI18nProvider>
      <Provider store={store}>
        <TestInterviewAssets>
          <TestProtocolLocalization>
            <CurrentStepProvider currentStep={0} onStepChange={vi.fn()}>
              <DndStoreProvider>
                <NameGeneratorRoster
                  stage={rosterStage}
                  getNavigationHelpers={() => ({
                    moveForward: () => {},
                    moveBackward: () => {},
                  })}
                />
              </DndStoreProvider>
            </CurrentStepProvider>
          </TestProtocolLocalization>
        </TestInterviewAssets>
      </Provider>
    </InterviewI18nProvider>,
  );

  const draggable = () => {
    const disabled = new Set(roster.disabledKeys);
    return roster.items.filter((item) => !disabled.has(item.id));
  };

  // Starts adding Alice the way a drop onto the added list does, without
  // waiting for the add to finish.
  const startDroppingAlice = (alice: UseItemElement) => {
    act(() => {
      void dropOnAddedList?.([alice.data]);
    });
  };

  // Gives whether the list took the drop, which is what decides whether the
  // list's drop sound plays.
  const dropAlice = async () => {
    const [alice] = roster.items;
    if (!alice) throw new Error('The roster lists Alice');
    expect(dropOnAddedList).toBeInstanceOf(Function);
    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      // A drag from the roster carries the people themselves.
      taken = await dropOnAddedList?.([alice.data]);
    });
    return taken;
  };

  return { store, draggable, dropAlice, startDroppingAlice };
}

describe('NameGeneratorRoster adding people whose answers are encrypted', () => {
  it('lets no one be dragged in, and asks for the passphrase, before one is entered', async () => {
    const toast = vi.spyOn(interviewToastManager, 'add');
    const { store, draggable, dropAlice } = await renderRoster('fresh');

    expect(roster.items).toHaveLength(1);
    expect(draggable()).toEqual([]);
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);

    expect(await dropAlice()).toBe(false);

    expect(store.getState().session.network.nodes).toEqual([]);
    expect(toast).not.toHaveBeenCalled();
  });

  // A roster's columns are keyed by variable id once read, not by the
  // variable's name.
  it('holds back a row whose encrypted column is keyed by a variable id unlike its name', async () => {
    const rosterName = testVariableId('roster-name');
    const rosterAge = testVariableId('roster-age');
    external.rosterPeople = [
      { ...aliceRow, attributes: { [rosterName]: 'Alice', [rosterAge]: 40 } },
    ];
    const { store, draggable } = await renderRoster('fresh', {
      [rosterName]: {
        name: 'name',
        type: 'text',
        component: 'Text',
        encrypted: true,
      },
      [rosterAge]: {
        name: 'age',
        type: 'number',
        component: 'Number',
      },
    });

    expect(roster.items).toHaveLength(1);
    expect(draggable()).toEqual([]);
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);
  });

  it('takes no one in a resumed interview, asking for the passphrase rather than trying to save, until it is entered again', async () => {
    const toast = vi.spyOn(interviewToastManager, 'add');
    const { store, draggable, dropAlice } = await renderRoster({
      resumed: true,
      locked: true,
    });

    expect(draggable()).toEqual([]);
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);

    expect(await dropAlice()).toBe(false);

    expect(store.getState().session.network.nodes).toEqual([]);
    // A write the session refused would be reported with a toast; the roster
    // should not have attempted one.
    expect(toast).not.toHaveBeenCalled();

    await act(() => unlockWith(store, PASSPHRASE));

    expect(draggable()).toHaveLength(1);
  });

  it('adds a dropped person under their roster id, with their name encrypted for that id', async () => {
    const { store, draggable, dropAlice } = await renderRoster({
      resumed: true,
      locked: false,
    });

    expect(draggable()).toHaveLength(1);

    expect(await dropAlice()).toBe(true);

    await waitFor(() =>
      expect(store.getState().session.network.nodes).toHaveLength(1),
    );
    const [added] = store.getState().session.network.nodes;
    if (!added) throw new Error('Expected Alice to be added');
    expect(added[entityPrimaryKeyProperty]).toBe('roster-alice');
    const stored = readEncryptedAttribute(
      added,
      NAME_VARIABLE,
      encryptedVariables,
    );
    if (stored?.status !== 'encrypted') {
      throw new Error('Expected a stored ciphertext');
    }
    expect(stored.value.nodeId).toBe('roster-alice');
    expect(
      Object.keys(added[entitySecureAttributesMeta]?.[NAME_VARIABLE] ?? {}),
    ).toEqual(['iv']);
    const { key } = await encryptionFor(PASSPHRASE);
    await expect(decryptValue(key, stored.value, stored.value)).resolves.toBe(
      'Alice',
    );
  });
});

describe('NameGeneratorRoster adding several people at once', () => {
  it('adds everyone dropped together, in the order of the drop', async () => {
    external.rosterPeople = [aliceRow, bobRow];
    const { store } = await renderRoster({ resumed: true, locked: false });
    const people = roster.items.map((item) => item.data);
    expect(people).toHaveLength(2);

    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      taken = await dropOnAddedList?.(people);
    });

    // The drop resolves once everyone in it is added.
    expect(taken).toBe(true);
    expect(
      store
        .getState()
        .session.network.nodes.map(
          (node: NcNode) => node[entityPrimaryKeyProperty],
        ),
    ).toEqual(['roster-alice', 'roster-bob']);
  });
});

describe('NameGeneratorRoster while a dropped person is being added', () => {
  it('takes them out of the roster as soon as they are dropped', async () => {
    const { store, startDroppingAlice } = await renderRoster({
      resumed: true,
      locked: false,
    });
    const [alice] = roster.items;
    if (!alice) throw new Error('The roster lists Alice');

    startDroppingAlice(alice);

    expect(store.getState().session.network.nodes).toEqual([]);
    expect(roster.items).toEqual([]);
    await store.writesSettled();
  });

  it('adds someone dropped again before their add finishes only once, holding nothing back', async () => {
    const toast = vi.spyOn(interviewToastManager, 'add');
    const { store, startDroppingAlice } = await renderRoster({
      resumed: true,
      locked: false,
    });
    const [alice] = roster.items;
    if (!alice) throw new Error('The roster lists Alice');

    startDroppingAlice(alice);
    // A drag that began before the card left the roster, ending on the list.
    startDroppingAlice(alice);

    // Leaving the stage waits for the adds under way, and stays if any was
    // refused.
    expect(await store.writesSettled()).toBe(true);
    expect(store.getState().session.network.nodes).toHaveLength(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it('puts them back in the roster, and leaves the interview to report it, when they could not be added', async () => {
    const toast = vi.spyOn(interviewToastManager, 'add');
    const { store, startDroppingAlice } = await renderRoster({
      resumed: true,
      locked: false,
    });
    const refused = vi.fn();
    const stopListening = store.onWriteRefused(refused);
    const [alice] = roster.items;
    if (!alice) throw new Error('The roster lists Alice');
    // The key their answers were being protected with stopped being in force.
    vi.spyOn(anonymisation, 'generateSecureAttributes').mockRejectedValue(
      new anonymisation.PassphraseRequiredError(),
    );

    startDroppingAlice(alice);

    expect(await store.writesSettled()).toBe(false);
    await waitFor(() =>
      expect(roster.items.map((item) => item.id)).toEqual([alice.id]),
    );
    expect(store.getState().session.network.nodes).toEqual([]);
    // The interview's own report of the refusal (RefusedWriteDialog) hears
    // of it; the stage shows nothing of its own.
    expect(refused).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
    stopListening();
  });
});

describe('NameGeneratorRoster with a maximum, while an add is under way', () => {
  const stageOfOne = { ...stage, behaviours: { maxNodes: 1 } };

  const addedIds = (store: Awaited<ReturnType<typeof renderRoster>>['store']) =>
    store
      .getState()
      .session.network.nodes.map(
        (node: NcNode) => node[entityPrimaryKeyProperty],
      );

  it('lets no one else be dragged in, or dropped, until the add finishes', async () => {
    external.rosterPeople = [aliceRow, bobRow];
    const { store, draggable, startDroppingAlice } = await renderRoster(
      { resumed: true, locked: false },
      undefined,
      stageOfOne,
    );
    const [alice, bob] = roster.items;
    if (!alice || !bob) throw new Error('The roster lists Alice and Bob');

    startDroppingAlice(alice);

    expect(store.getState().session.network.nodes).toEqual([]);
    expect(draggable()).toEqual([]);

    // A drag of Bob that began before Alice was dropped, ending on the list.
    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      taken = await dropOnAddedList?.([bob.data]);
    });

    expect(taken).toBe(false);
    await store.writesSettled();
    expect(addedIds(store)).toEqual(['roster-alice']);
  });

  it('adds only as many of the people dropped together as the maximum allows', async () => {
    external.rosterPeople = [aliceRow, bobRow];
    const { store } = await renderRoster(
      { resumed: true, locked: false },
      undefined,
      stageOfOne,
    );

    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      taken = await dropOnAddedList?.(roster.items.map((item) => item.data));
    });

    expect(taken).toBe(true);
    expect(addedIds(store)).toEqual(['roster-alice']);
  });
  it('refuses a drop made through a list rendered before the last add finished', async () => {
    external.rosterPeople = [aliceRow, bobRow];
    const { store } = await renderRoster(
      { resumed: true, locked: false },
      undefined,
      stageOfOne,
    );
    const [alice, bob] = roster.items;
    if (!alice || !bob) throw new Error('The roster lists Alice and Bob');
    // A drop target registered before Alice was added, which a drag already
    // under way still delivers its drop to.
    const dropOnEarlierList = dropOnAddedList;

    await act(async () => {
      await dropOnEarlierList?.([alice.data]);
    });
    expect(addedIds(store)).toEqual(['roster-alice']);

    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      taken = await dropOnEarlierList?.([bob.data]);
    });

    expect(taken).toBe(false);
    await store.writesSettled();
    expect(addedIds(store)).toEqual(['roster-alice']);
  });
});
