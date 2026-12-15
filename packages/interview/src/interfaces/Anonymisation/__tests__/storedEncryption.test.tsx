import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Variable } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testVariableId } from '../../../__tests__/testIds';
import { AnalyticsContext } from '../../../analytics/AnalyticsContext';
import type { Tracker } from '../../../analytics/tracker';
import { readEncryptedAttribute } from '../decryptionScope';
import { useDecryptedNodes } from '../useDecryptedNodes';
import { useProtectedFormValues } from '../useProtectedFormValues';
import {
  createEncryptionStore,
  AGE_VARIABLE,
  makeEncryptedPerson,
  NAME_VARIABLE,
  NICKNAME_VARIABLE,
  NODE_TYPE,
  unlockWith,
} from './encryptionFixtures';

const PETS_VARIABLE = testVariableId('pets');

afterEach(() => {
  vi.restoreAllMocks();
});

// The variables as a protocol re-imported without its encryption declares
// them: the name the interview stored encrypted is no longer marked.
const unmarkedVariables: Record<string, Variable> = {
  [NAME_VARIABLE]: { name: 'name', type: 'text', component: 'Text' },
  [NICKNAME_VARIABLE]: {
    name: 'nickname',
    type: 'text',
    component: 'Text',
  },
  [AGE_VARIABLE]: { name: 'age', type: 'number', component: 'Number' },
  [PETS_VARIABLE]: {
    name: 'pets',
    type: 'categorical',
    component: 'CheckboxGroup',
    options: [
      {
        id: testId('storedEncryption option 1'),
        label: { en: 'Cat' },
        value: 1,
      },
      {
        id: testId('storedEncryption option 2'),
        label: { en: 'Dog' },
        value: 2,
      },
    ],
  },
};

type EncryptionStore = ReturnType<typeof createEncryptionStore>;

async function unmarkedStore(nodes: NcNode[]) {
  return createEncryptionStore(nodes, undefined, unmarkedVariables);
}

function renderInInterview<T>(store: EncryptionStore, hook: () => T) {
  const tracker: Tracker = { track: vi.fn(), captureException: vi.fn() };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AnalyticsContext.Provider value={tracker}>
      <Provider store={store}>{children}</Provider>
    </AnalyticsContext.Provider>
  );
  return renderHook(hook, { wrapper });
}

const isNumberArray = (value: unknown) =>
  Array.isArray(value) && value.every((item) => typeof item === 'number');

describe('a value stored encrypted under a variable the codebook does not mark', () => {
  it('is read as ciphertext by its record, and plain bytes without one as an answer', async () => {
    const alice = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const node: NcNode = {
      ...alice,
      [entityAttributesProperty]: {
        ...alice[entityAttributesProperty],
        [PETS_VARIABLE]: [1, 2],
      },
    };

    expect(
      readEncryptedAttribute(node, NAME_VARIABLE, unmarkedVariables),
    ).toEqual({
      status: 'encrypted',
      value: expect.objectContaining({
        nodeId: 'n1',
        variableId: NAME_VARIABLE,
      }),
    });
    expect(
      readEncryptedAttribute(node, PETS_VARIABLE, unmarkedVariables),
    ).toBeUndefined();
  });

  it('is unreadable when its record is from schema 8', async () => {
    const alice = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const legacy: NcNode = {
      ...alice,
      [entitySecureAttributesMeta]: {
        [NAME_VARIABLE]: { iv: [1, 2, 3], salt: [4, 5, 6] },
      },
    };

    expect(
      readEncryptedAttribute(legacy, NAME_VARIABLE, unmarkedVariables),
    ).toEqual({
      status: 'unreadable',
      reason: 'legacy-format',
    });
  });

  it('finds no record for an attribute named like an Object method', () => {
    const node: NcNode = {
      [entityPrimaryKeyProperty]: 'n1',
      type: NODE_TYPE,
      [entityAttributesProperty]: { constructor: [1, 2] },
      [entitySecureAttributesMeta]: {},
    };

    expect(
      readEncryptedAttribute(node, 'constructor', unmarkedVariables),
    ).toBeUndefined();
  });

  it('keeps a list of people locked until the passphrase is entered, then shows the name', async () => {
    const alice = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const store = await unmarkedStore([alice]);
    const nodes = [alice];

    const { result } = renderInInterview(store, () => useDecryptedNodes(nodes));

    expect(result.current).toEqual({ status: 'locked' });
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);

    await unlockWith(store, 'pw');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const ready = result.current;
    if (ready.status !== 'ready') throw new Error('expected ready nodes');
    expect(ready.nodes[0]?.[entityAttributesProperty]).toEqual({
      [NAME_VARIABLE]: 'Alice',
      [AGE_VARIABLE]: 40,
    });
  });

  it('keeps the name in a form locked until the passphrase is entered, then starts it from the name, never the ciphertext', async () => {
    const alice = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const store = await unmarkedStore([alice]);
    const fields = [{ variable: NAME_VARIABLE }, { variable: AGE_VARIABLE }];

    const { result } = renderInInterview(store, () =>
      useProtectedFormValues(alice, fields, unmarkedVariables),
    );

    expect(result.current.locked).toEqual({ [NAME_VARIABLE]: 'answered' });
    expect(result.current.values).toEqual({ [AGE_VARIABLE]: 40 });
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);

    await unlockWith(store, 'pw');
    await waitFor(() => expect(result.current.locked).toEqual({}));
    const ready = result.current;
    expect(ready.values).toEqual({
      [NAME_VARIABLE]: 'Alice',
      [AGE_VARIABLE]: 40,
    });
    expect(Object.values(ready.values).some(isNumberArray)).toBe(false);
  });

  it('leaves a form with only plaintext answers ready without a passphrase', async () => {
    const store = await unmarkedStore([]);
    const bob: NcNode = {
      [entityPrimaryKeyProperty]: 'n2',
      type: NODE_TYPE,
      [entityAttributesProperty]: {
        [NAME_VARIABLE]: 'Bob',
        [PETS_VARIABLE]: [1],
      },
    };
    const fields = [{ variable: NAME_VARIABLE }, { variable: PETS_VARIABLE }];

    const { result } = renderInInterview(store, () =>
      useProtectedFormValues(bob, fields, unmarkedVariables),
    );

    expect(result.current).toEqual({
      values: { [NAME_VARIABLE]: 'Bob', [PETS_VARIABLE]: [1] },
      unavailable: [],
      locked: {},
      needsPassphrase: false,
    });
    expect(store.getState().ui.showPassphrasePrompter).toBe(false);
  });
});
