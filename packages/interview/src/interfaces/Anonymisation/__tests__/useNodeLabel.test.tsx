import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  dynamicValueNameFor,
  type Label,
  type Variable,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testVariableId } from '../../../__tests__/testIds';
import { deleteNode, transitionStage } from '../../../store/modules/session';
import { dateRead, encryptionUnlocked } from '../../../store/modules/ui';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import { installEncryptionKey } from '../unlockEncryption';
import { useNodeLabel, useNodeLabelsIn } from '../useNodeLabel';
import {
  createEncryptionStore,
  encryptionFor,
  AGE_VARIABLE,
  makeEncryptedPerson,
  NAME_VARIABLE,
  NODE_TYPE,
  unlockWith,
} from './encryptionFixtures';

const UNAVAILABLE = 'Answer unavailable';

type EncryptionStore = ReturnType<typeof createEncryptionStore>;

async function lockedStore(nodes: NcNode[]) {
  return createEncryptionStore(nodes);
}

function renderLabel(
  store: EncryptionStore,
  node: NcNode,
  options?: Parameters<typeof useNodeLabel>[1],
) {
  const seen: (string | undefined)[] = [];
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <TestProtocolLocalization>{children}</TestProtocolLocalization>
    </Provider>
  );
  const rendered = renderHook(
    () => {
      const label = useNodeLabel(node, options);
      seen.push(label);
      return label;
    },
    { wrapper },
  );
  return { ...rendered, seen };
}

// Lets any decryption the hook started settle before asserting on what it
// rendered, so a label that would only appear late is not missed.
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

async function installKeyOf(store: EncryptionStore, passphrase: string) {
  const { key } = await encryptionFor(passphrase);
  act(() => {
    installEncryptionKey(store, key);
  });
}

const LABEL_VARIABLE = testVariableId('label');
const NOTE_VARIABLE = testVariableId('note');

/** A person's answers, none of them encrypted. */
const plainVariables: Record<string, Variable> = {
  [NAME_VARIABLE]: { name: 'name', type: 'text', component: 'Text' },
  [LABEL_VARIABLE]: { name: 'label', type: 'text', component: 'Text' },
  [NOTE_VARIABLE]: { name: 'note', type: 'text', component: 'Text' },
  [AGE_VARIABLE]: { name: 'age', type: 'number', component: 'Number' },
};

const person = (
  id: string,
  attributes: NcNode[typeof entityAttributesProperty],
): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: NODE_TYPE,
  [entityAttributesProperty]: attributes,
});

describe('useNodeLabel with the starting Label', () => {
  it('shows the name, else the label, else the node’s number among its type', () => {
    const named = person('a', {
      [NAME_VARIABLE]: 'Ada',
      [LABEL_VARIABLE]: 'x',
    });
    const labelled = person('b', { [LABEL_VARIABLE]: 'The Boss' });
    const blank = person('c', { [NAME_VARIABLE]: '   ', [NOTE_VARIABLE]: 'n' });
    const store = createEncryptionStore(
      [named, labelled, blank],
      undefined,
      plainVariables,
    );

    expect(renderLabel(store, named).result.current).toBe('Ada');
    expect(renderLabel(store, labelled).result.current).toBe('The Boss');
    // A name of only spaces is no answer, and a note is not a name.
    expect(renderLabel(store, blank).result.current).toBe('Node 3');
  });

  it('numbers again the nodes after one that is deleted', () => {
    const first = person('a', {});
    const second = person('b', {});
    const store = createEncryptionStore(
      [first, second],
      undefined,
      plainVariables,
    );
    const { result } = renderLabel(store, second);
    expect(result.current).toBe('Node 2');

    act(() => {
      store.dispatch(deleteNode('a'));
    });
    expect(result.current).toBe('Node 1');
  });

  it('shows nothing for a node whose researcher Label comes out blank', () => {
    const nickname = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: NOTE_VARIABLE,
    });
    const label: Label = { en: `{${nickname}}` };
    const noNote = person('a', { [NAME_VARIABLE]: 'Ada' });
    const withNote = person('b', { [NOTE_VARIABLE]: 'Bee' });
    const store = createEncryptionStore(
      [noNote, withNote],
      undefined,
      plainVariables,
      { personType: { label } },
    );

    expect(renderLabel(store, noNote).result.current).toBe('');
    expect(renderLabel(store, withNote).result.current).toBe('Bee');
  });
});

describe('useNodeLabel with a Label whose function reads another function', () => {
  it('follows a count that a nested Number of nodes gives as nodes are deleted', () => {
    const LETTERS = testId('letters');
    const COUNT = testId('count');
    const label: Label = {
      en: `{${dynamicValueNameFor({ kind: 'function', id: LETTERS })}}`,
    };
    const ada = person('a', { [NAME_VARIABLE]: 'Ada' });
    const bob = person('b', { [NAME_VARIABLE]: 'Bob' });
    const store = createEncryptionStore([ada, bob], undefined, plainVariables, {
      personType: {
        label,
        functions: {
          [LETTERS]: {
            function: 'firstLetters',
            from: {
              value: dynamicValueNameFor({
                kind: 'attribute',
                role: 'node',
                variableId: NAME_VARIABLE,
              }),
            },
            count: {
              value: dynamicValueNameFor({ kind: 'function', id: COUNT }),
            },
          },
          [COUNT]: { function: 'numberOfNodes', nodeType: NODE_TYPE },
        },
      },
    });
    const { result } = renderLabel(store, ada);
    expect(result.current).toBe('Ad');

    act(() => {
      store.dispatch(deleteNode('b'));
    });
    expect(result.current).toBe('A');
  });
});

describe('useNodeLabel with a Label that shows today’s date', () => {
  const TODAY = testId('function today');
  const label: Label = {
    en: `Added {${dynamicValueNameFor({ kind: 'function', id: TODAY })}}`,
  };
  const node = person('a', {});
  const storeOn = (date: string) => {
    vi.setSystemTime(new Date(`${date}T12:00:00`));
    return createEncryptionStore([node], undefined, plainVariables, {
      personType: { label, functions: { [TODAY]: { function: 'today' } } },
    });
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the date on which its stage was reached until another stage is', () => {
    const store = storeOn('2020-03-04');
    const { result } = renderLabel(store, node);
    expect(result.current).toBe('Added March 4, 2020');

    // Next is pressed the day after: the stage being left keeps its date.
    vi.setSystemTime(new Date('2020-03-05T12:00:00'));
    act(() => {
      store.dispatch(dateRead());
    });
    expect(result.current).toBe('Added March 4, 2020');

    act(() => {
      store.dispatch(transitionStage());
    });
    expect(result.current).toBe('Added March 5, 2020');
  });
});

describe('useNodeLabel with encrypted labels', () => {
  it('shows the decrypted label once the key is in force', async () => {
    const node = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const store = await lockedStore([node]);
    await unlockWith(store, 'pw');

    const { result } = renderLabel(store, node);

    await waitFor(() => expect(result.current).toBe('Alice'));
  });

  it('never serves plaintext decrypted by an earlier interview to one without the key', async () => {
    const node = await makeEncryptedPerson('n1', 'Alice', 'pw');

    const unlocked = await lockedStore([node]);
    await unlockWith(unlocked, 'pw');
    const first = renderLabel(unlocked, node);
    await waitFor(() => expect(first.result.current).toBe('Alice'));
    first.unmount();

    // The same interview mounted again (e.g. resumed): a new store, no key in
    // memory, the same stored node.
    const resumed = await lockedStore([node]);
    const second = renderLabel(resumed, node);
    await waitFor(() => expect(second.result.current).toBe('🔒'));
    await settle();

    expect(second.result.current).toBe('🔒');
    expect(second.seen).not.toContain('Alice');
    expect(resumed.getState().ui.showPassphrasePrompter).toBe(true);
  });

  it('locks the label again when the key stops being in force', async () => {
    const node = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const store = await lockedStore([node]);
    await unlockWith(store, 'pw');

    const { result, seen } = renderLabel(store, node);
    await waitFor(() => expect(result.current).toBe('Alice'));

    const seenBeforeClearing = seen.length;
    act(() => {
      store.dispatch(encryptionUnlocked('another-scope'));
    });
    await waitFor(() => expect(result.current).toBe('🔒'));
    await settle();

    expect(result.current).toBe('🔒');
    expect(seen.slice(seenBeforeClearing)).not.toContain('Alice');
  });

  it('does not show plaintext decrypted under one key once another replaces it', async () => {
    const node = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const store = await lockedStore([node]);
    await unlockWith(store, 'pw');

    const { result, seen } = renderLabel(store, node);
    await waitFor(() => expect(result.current).toBe('Alice'));

    const seenBeforeReplacing = seen.length;
    await installKeyOf(store, 'another passphrase');
    await waitFor(() => expect(result.current).toBe(UNAVAILABLE));

    expect(seen.slice(seenBeforeReplacing)).not.toContain('Alice');
  });

  it('shows a label the key cannot decrypt as unavailable, without asking for the passphrase again', async () => {
    const alice = await makeEncryptedPerson('n1', 'Alice', 'pw');
    // Alice's stored name, copied onto someone else: it is bound to Alice.
    const moved: NcNode = { ...alice, [entityPrimaryKeyProperty]: 'n2' };
    const store = await lockedStore([alice, moved]);
    await unlockWith(store, 'pw');
    const keyId = store.getState().ui.encryptionKeyId;

    const { result, seen } = renderLabel(store, moved);
    await waitFor(() => expect(result.current).toBe(UNAVAILABLE));
    const rendersOnceSettled = seen.length;
    await settle();

    expect(result.current).toBe(UNAVAILABLE);
    expect(seen).not.toContain('Alice');
    expect(seen.length).toBe(rendersOnceSettled);
    expect(store.getState().ui.showPassphrasePrompter).toBe(false);
    expect(store.getState().ui.encryptionKeyId).toBe(keyId);
  });

  it('shows a schema 8 label as unavailable, without asking for a passphrase', async () => {
    const legacy: NcNode = {
      [entityPrimaryKeyProperty]: 'legacy-1',
      type: NODE_TYPE,
      [entityAttributesProperty]: { [NAME_VARIABLE]: [9, 8, 7, 6] },
      [entitySecureAttributesMeta]: {
        [NAME_VARIABLE]: {
          iv: Array.from({ length: 12 }, () => 1),
          salt: [2, 3, 4],
        },
      },
    };
    const store = createEncryptionStore([legacy]);

    const { result } = renderLabel(store, legacy);
    await settle();

    expect(result.current).toBe(UNAVAILABLE);
    expect(store.getState().ui.showPassphrasePrompter).toBe(false);
  });

  it('does not keep an unreadable outcome once the right key is put in force', async () => {
    const node = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const store = await lockedStore([node]);
    await installKeyOf(store, 'another passphrase');

    const { result } = renderLabel(store, node);
    await waitFor(() => expect(result.current).toBe(UNAVAILABLE));

    await installKeyOf(store, 'pw');
    await waitFor(() => expect(result.current).toBe('Alice'));
  });

  it('decrypts a name its record says is encrypted, though the codebook no longer marks it', async () => {
    // As a protocol re-imported without its encryption declares the name.
    const unmarkedVariables: Record<string, Variable> = {
      [NAME_VARIABLE]: { name: 'name', type: 'text', component: 'Text' },
      [AGE_VARIABLE]: { name: 'age', type: 'number', component: 'Number' },
    };
    const node = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const store = createEncryptionStore([node], undefined, unmarkedVariables);

    const { result, seen } = renderLabel(store, node);
    await waitFor(() => expect(result.current).toBe('🔒'));
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);

    await unlockWith(store, 'pw');
    await waitFor(() => expect(result.current).toBe('Alice'));
    expect(seen).not.toContain('Person');
  });

  it('takes First letters from the decrypted name, and shows the lock until then', async () => {
    const firstLetter = testId('function first letter');
    const findName = testId('function find name');
    const label: Label = {
      en: `{${dynamicValueNameFor({ kind: 'function', id: firstLetter })}}.`,
    };
    const node = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const store = createEncryptionStore([node], undefined, undefined, {
      personType: {
        label,
        functions: {
          [findName]: {
            function: 'findAttribute',
            about: 'node',
            search: { text: 'name' },
          },
          [firstLetter]: {
            function: 'firstLetters',
            from: {
              value: dynamicValueNameFor({ kind: 'function', id: findName }),
            },
            count: { number: 1 },
          },
        },
      },
    });

    const { result, seen } = renderLabel(store, node);
    expect(result.current).toBe('🔒.');
    await unlockWith(store, 'pw');
    await waitFor(() => expect(result.current).toBe('A.'));
    expect(seen.join(' ')).not.toContain('Alice');
  });

  it('never shows an unreadable outcome to an interview that later unlocks with the right key', async () => {
    const node = await makeEncryptedPerson('n1', 'Alice', 'pw');

    const failed = await lockedStore([node]);
    await installKeyOf(failed, 'another passphrase');
    const first = renderLabel(failed, node);
    await waitFor(() => expect(first.result.current).toBe(UNAVAILABLE));
    first.unmount();

    const unlocked = await lockedStore([node]);
    await unlockWith(unlocked, 'pw');
    const second = renderLabel(unlocked, node);
    await waitFor(() => expect(second.result.current).toBe('Alice'));
    expect(second.seen).not.toContain(UNAVAILABLE);
  });
});

describe('useNodeLabelsIn', () => {
  type Drawn = Parameters<typeof useNodeLabelsIn>[1];

  function renderLabels(store: EncryptionStore, drawn: Drawn) {
    return renderHook(
      ({ network }: { network: Drawn }) =>
        Object.fromEntries(useNodeLabelsIn(network.nodes, network)),
      {
        initialProps: { network: drawn },
        wrapper: ({ children }: { children: ReactNode }) => (
          <Provider store={store}>
            <TestProtocolLocalization>{children}</TestProtocolLocalization>
          </Provider>
        ),
      },
    );
  }

  it('reads the network that it is given, not the one that is stored', () => {
    const stored = person('a', {});
    const store = createEncryptionStore([stored], undefined, plainVariables);
    const { result, rerender } = renderLabels(store, {
      nodes: [person('new', { [NAME_VARIABLE]: 'Ada' }), stored],
      edges: [],
    });
    // The stored node is the second one drawn.
    expect(result.current).toEqual({ new: 'Ada', a: 'Node 2' });

    rerender({ network: { nodes: [stored], edges: [] } });
    expect(result.current).toEqual({ a: 'Node 1' });
  });

  it('asks for the passphrase once for all the labels, and decrypts them all once it is entered', async () => {
    const nodes = [
      await makeEncryptedPerson('n1', 'Alice', 'pw'),
      await makeEncryptedPerson('n2', 'Bob', 'pw'),
    ];
    const store = await lockedStore(nodes);
    const dispatched = vi.spyOn(store, 'dispatch');
    const { result } = renderLabels(store, { nodes, edges: [] });
    expect(result.current).toEqual({ n1: '🔒', n2: '🔒' });
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);
    expect(dispatched).toHaveBeenCalledTimes(1);

    await unlockWith(store, 'pw');
    await waitFor(() =>
      expect(result.current).toEqual({ n1: 'Alice', n2: 'Bob' }),
    );
  });
});
