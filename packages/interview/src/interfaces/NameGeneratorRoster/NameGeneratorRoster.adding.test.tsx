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
import {
  asEntityAttributeReference,
  type Variable,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId } from '../../__tests__/testIds';
import type { DropTargetProp } from '../../components/dragAndDropProps';
import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import { InterviewI18nProvider } from '../../i18n/InterviewI18nProvider';
import { interviewToastManager } from '../../toast/interviewToastManager';
import type { StageProps } from '../../types';
import { TestInterviewAssets } from '../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../__tests__/TestProtocolLocalization';
import {
  createEncryptionStore,
  AGE_VARIABLE,
  NAME_VARIABLE,
  NODE_TYPE,
} from '../Anonymisation/__tests__/encryptionFixtures';
import NameGeneratorRoster from './NameGeneratorRoster';
import type { UseItemElement } from './useItems';

const BOOLEAN_VARIABLE = 'is-neighbour';

/** The person type's attributes, none of them encrypted. */
const variables: Record<string, Variable> = {
  [NAME_VARIABLE]: { name: 'name', type: 'text', component: 'Text' },
  [AGE_VARIABLE]: { name: 'age', type: 'number', component: 'Number' },
  [BOOLEAN_VARIABLE]: { name: 'is_neighbour', type: 'boolean' },
};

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
let roster: {
  items: UseItemElement[];
  disabledKeys?: Iterable<unknown>;
  filterKeys?: readonly unknown[];
} = {
  items: [],
};
vi.mock('@codaco/fresco-ui/collection/components/Collection', () => ({
  Collection: (props: {
    items: UseItemElement[];
    disabledKeys?: Iterable<unknown>;
    filterKeys?: readonly unknown[];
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
  panelTitle: { en: 'Available to add' },
  label: 'Roster',
  subject: { entity: 'node', types: [NODE_TYPE] },
  dataSource: 'roster-data',
  columnMapping: [
    { column: 'name', variable: asEntityAttributeReference(NAME_VARIABLE) },
    { column: 'age', variable: asEntityAttributeReference(AGE_VARIABLE) },
  ],
  prompts: [{ id: testId('prompt-1'), text: { en: 'Who do you know?' } }],
};

/** Renders the roster in a new interview. */
function renderRoster(
  rosterStage: StageProps<'NameGeneratorRoster'>['stage'] = stage,
) {
  const store = createEncryptionStore([], [rosterStage], variables);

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

describe('NameGeneratorRoster search', () => {
  const searchedBy = (ids: string[]) => {
    renderRoster({
      ...stage,
      searchOptions: {
        fuzziness: 0.5,
        matchProperties: ids.map((id) => asEntityAttributeReference(id)),
      },
    });
    return roster.filterKeys;
  };

  it('matches only Text and Number attributes', () => {
    expect(searchedBy([NAME_VARIABLE, AGE_VARIABLE, BOOLEAN_VARIABLE])).toEqual(
      [
        ['data', entityAttributesProperty, NAME_VARIABLE],
        ['data', entityAttributesProperty, AGE_VARIABLE],
      ],
    );
  });

  it('is off when it names no Text or Number attribute', () => {
    expect(searchedBy([BOOLEAN_VARIABLE])).toBeUndefined();
  });
});

describe('NameGeneratorRoster adding several people at once', () => {
  it('adds everyone dropped together, in the order of the drop', async () => {
    external.rosterPeople = [aliceRow, bobRow];
    const { store } = renderRoster();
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
    const { store, startDroppingAlice } = renderRoster();
    const [alice] = roster.items;
    if (!alice) throw new Error('The roster lists Alice');

    startDroppingAlice(alice);

    expect(store.getState().session.network.nodes).toEqual([]);
    expect(roster.items).toEqual([]);
    await store.writesSettled();
  });

  it('adds someone dropped again before their add finishes only once, holding nothing back', async () => {
    const toast = vi.spyOn(interviewToastManager, 'add');
    const { store, startDroppingAlice } = renderRoster();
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
    const { store, startDroppingAlice } = renderRoster();
    const refused = vi.fn();
    const stopListening = store.onWriteRefused(refused);
    const [alice] = roster.items;
    if (!alice) throw new Error('The roster lists Alice');
    // An answer that the codebook does not declare cannot be saved.
    startDroppingAlice({
      ...alice,
      data: {
        ...alice.data,
        attributes: { ...alice.data.attributes, undeclared: 'x' },
      },
    });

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

  const addedIds = (store: ReturnType<typeof renderRoster>['store']) =>
    store
      .getState()
      .session.network.nodes.map(
        (node: NcNode) => node[entityPrimaryKeyProperty],
      );

  it('lets no one else be dragged in, or dropped, until the add finishes', async () => {
    external.rosterPeople = [aliceRow, bobRow];
    const { store, draggable, startDroppingAlice } = renderRoster(stageOfOne);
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
    const { store } = renderRoster(stageOfOne);

    let taken: Awaited<ReturnType<DropOnList>> = undefined;
    await act(async () => {
      taken = await dropOnAddedList?.(roster.items.map((item) => item.data));
    });

    expect(taken).toBe(true);
    expect(addedIds(store)).toEqual(['roster-alice']);
  });

  it('refuses a drop made through a list rendered before the last add finished', async () => {
    external.rosterPeople = [aliceRow, bobRow];
    const { store } = renderRoster(stageOfOne);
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
