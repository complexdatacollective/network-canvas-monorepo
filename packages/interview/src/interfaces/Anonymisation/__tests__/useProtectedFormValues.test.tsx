import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import type { Variable } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcNode,
} from '@codaco/shared-consts';

import { AnalyticsContext } from '../../../analytics/AnalyticsContext';
import type { Tracker } from '../../../analytics/tracker';
import { addNode } from '../../../store/modules/session';
import { unlockEncryption } from '../unlockEncryption';
import { useProtectedFormValues } from '../useProtectedFormValues';
import {
  createEncryptionStore,
  AGE_VARIABLE,
  encryptedVariables,
  makeEncryptedPerson,
  NAME_VARIABLE,
  NODE_TYPE,
  unlockWith,
} from './encryptionFixtures';

const fields = [{ variable: NAME_VARIABLE }, { variable: AGE_VARIABLE }];

/** The codebook of a protocol re-imported without the name's encryption. */
const unmarkedVariables: Record<string, Variable> = {
  ...encryptedVariables,
  [NAME_VARIABLE]: { name: 'name', type: 'text', component: 'Text' },
};

type EncryptionStore = ReturnType<typeof createEncryptionStore>;

async function lockedStore(
  nodes: NcNode[],
  variables: Record<string, Variable> = encryptedVariables,
) {
  return createEncryptionStore(nodes, undefined, variables);
}

function renderValuesFor(
  store: EncryptionStore,
  entity: NcNode,
  variables: Record<string, Variable> = encryptedVariables,
) {
  const captureException = vi.fn<Tracker['captureException']>();
  const tracker: Tracker = { track: vi.fn(), captureException };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AnalyticsContext.Provider value={tracker}>
      <Provider store={store}>{children}</Provider>
    </AnalyticsContext.Provider>
  );
  const rendered = renderHook(
    ({ entity: current }: { entity: NcNode }) =>
      useProtectedFormValues(current, fields, variables),
    { wrapper, initialProps: { entity } },
  );
  return { ...rendered, captureException };
}

async function renderValues() {
  const person = await makeEncryptedPerson('n1', 'Alice', 'pw');
  const store = await lockedStore([person]);
  await unlockWith(store, 'pw');
  const rendered = renderValuesFor(store, person);
  await waitFor(() => expect(rendered.result.current.locked).toEqual({}));
  return { ...rendered, person, store };
}

function readyValues(result: {
  current: ReturnType<typeof useProtectedFormValues>;
}) {
  expect(result.current.locked).toEqual({});
  return result.current.values;
}

describe('useProtectedFormValues', () => {
  it('hands a form the same values object while the answers are unchanged', async () => {
    const { result, rerender, person, store } = await renderValues();
    const opened = readyValues(result);
    expect(opened).toEqual({ [NAME_VARIABLE]: 'Alice', [AGE_VARIABLE]: 40 });

    rerender({ entity: person });
    expect(readyValues(result)).toBe(opened);

    await act(async () => {
      await store.dispatch(
        addNode({
          type: NODE_TYPE,
          attributeData: { [AGE_VARIABLE]: 30 },
          useEncryption: true,
          currentStep: 0,
        }),
      );
    });
    rerender({ entity: person });
    expect(readyValues(result)).toBe(opened);
  });

  it('hands a form new values when an answer changes', async () => {
    const { result, rerender, person } = await renderValues();
    const opened = readyValues(result);

    rerender({
      entity: {
        ...person,
        [entityAttributesProperty]: {
          ...person[entityAttributesProperty],
          [AGE_VARIABLE]: 41,
        },
      },
    });

    const changed = readyValues(result);
    expect(changed).not.toBe(opened);
    expect(changed).toEqual({ [NAME_VARIABLE]: 'Alice', [AGE_VARIABLE]: 41 });
  });

  it('locks only the protected question, and asks for the passphrase, while the key is not in memory', async () => {
    const person = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const store = await lockedStore([person]);

    const { result } = renderValuesFor(store, person);

    expect(result.current).toEqual({
      values: { [AGE_VARIABLE]: 40 },
      unavailable: [],
      locked: { [NAME_VARIABLE]: 'answered' },
      needsPassphrase: true,
    });
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);
  });

  it('locks a protected question that has not been answered, without showing an answer for it', async () => {
    const person = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const unanswered: NcNode = {
      ...person,
      [entityAttributesProperty]: { [AGE_VARIABLE]: 40 },
      [entitySecureAttributesMeta]: {},
    };
    const store = await lockedStore([unanswered]);

    const { result } = renderValuesFor(store, unanswered);

    expect(result.current.locked).toEqual({ [NAME_VARIABLE]: 'unanswered' });
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);
  });

  it('shows an answer still being decrypted as locked, without asking for the passphrase', async () => {
    const person = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const store = await lockedStore([person]);
    await unlockWith(store, 'pw');

    const { result } = renderValuesFor(store, person);

    // Decryption has only been asked for on the first render.
    expect(result.current.locked).toEqual({ [NAME_VARIABLE]: 'answered' });
    expect(result.current.values).toEqual({ [AGE_VARIABLE]: 40 });
    expect(result.current.needsPassphrase).toBe(false);
    expect(store.getState().ui.showPassphrasePrompter).toBe(false);

    await waitFor(() => expect(result.current.locked).toEqual({}));
    expect(result.current.values).toEqual({
      [NAME_VARIABLE]: 'Alice',
      [AGE_VARIABLE]: 40,
    });
  });

  it('waits for the passphrase to show an answer stored encrypted under a question the codebook no longer protects', async () => {
    const alice = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const store = await lockedStore([alice], unmarkedVariables);

    const { result } = renderValuesFor(store, alice, unmarkedVariables);

    expect(result.current.locked).toEqual({ [NAME_VARIABLE]: 'answered' });
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);

    await act(() => unlockWith(store, 'pw'));
    await waitFor(() => expect(result.current.locked).toEqual({}));
    expect(result.current).toEqual({
      values: { [NAME_VARIABLE]: 'Alice', [AGE_VARIABLE]: 40 },
      unavailable: [],
      locked: {},
      needsPassphrase: false,
    });
  });

  it('reports an answer the key cannot decrypt as unavailable, without asking for the passphrase again', async () => {
    const alice = await makeEncryptedPerson('n1', 'Alice', 'pw');
    // Alice's stored name, copied onto someone else: it is bound to Alice.
    const moved: NcNode = { ...alice, [entityPrimaryKeyProperty]: 'n2' };
    const store = await lockedStore([alice, moved]);
    await unlockWith(store, 'pw');

    const { result, captureException } = renderValuesFor(store, moved);
    await waitFor(() => expect(result.current.locked).toEqual({}));

    expect(result.current).toEqual({
      values: { [AGE_VARIABLE]: 40 },
      unavailable: [NAME_VARIABLE],
      locked: {},
      needsPassphrase: false,
    });
    expect(store.getState().ui.showPassphrasePrompter).toBe(false);
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0]?.[1]).toEqual({
      feature: 'encrypted-attributes',
      reason: 'decryption-failed',
    });
  });

  it('reports a schema 8 answer as unavailable once a new passphrase is chosen', async () => {
    const legacy: NcNode = {
      [entityPrimaryKeyProperty]: 'legacy-1',
      type: NODE_TYPE,
      [entityAttributesProperty]: {
        [NAME_VARIABLE]: [9, 8, 7, 6],
        [AGE_VARIABLE]: 40,
      },
      [entitySecureAttributesMeta]: {
        [NAME_VARIABLE]: {
          iv: Array.from({ length: 12 }, () => 1),
          salt: [2, 3, 4],
        },
      },
    };
    const store = createEncryptionStore([legacy]);
    const { result, captureException } = renderValuesFor(store, legacy);
    // Saving a new answer needs a key, so the question waits for a
    // passphrase. The answer that can never be read is reported already.
    expect(result.current).toEqual({
      values: { [AGE_VARIABLE]: 40 },
      unavailable: [],
      locked: { [NAME_VARIABLE]: 'answered' },
      needsPassphrase: true,
    });
    expect(captureException.mock.calls.map(([, props]) => props)).toEqual([
      { feature: 'encrypted-attributes', reason: 'legacy-format' },
    ]);

    await act(async () => {
      await unlockEncryption(store, 'a new passphrase');
    });

    expect(result.current).toEqual({
      values: { [AGE_VARIABLE]: 40 },
      unavailable: [NAME_VARIABLE],
      locked: {},
      needsPassphrase: false,
    });
    expect(captureException.mock.calls.map(([, props]) => props)).toEqual([
      { feature: 'encrypted-attributes', reason: 'legacy-format' },
    ]);
  });

  it('leaves a question the codebook encrypts unlocked when it is not text, as its answer is stored as given', async () => {
    const numberMarked: Record<string, Variable> = {
      ...encryptedVariables,
      [AGE_VARIABLE]: {
        name: 'age',
        type: 'number',
        component: 'Number',
        encrypted: true,
      },
    };
    const person = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const store = await lockedStore([person], numberMarked);

    const { result } = renderValuesFor(store, person, numberMarked);

    expect(result.current.locked).toEqual({ [NAME_VARIABLE]: 'answered' });
    expect(result.current.values).toEqual({ [AGE_VARIABLE]: 40 });
  });

  it('reports an answer stored without its encryption record while the key is not in memory', async () => {
    const person = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const withoutRecord: NcNode = {
      ...person,
      [entitySecureAttributesMeta]: {},
    };
    const store = await lockedStore([withoutRecord]);

    const { result, captureException } = renderValuesFor(store, withoutRecord);

    expect(result.current.locked).toEqual({ [NAME_VARIABLE]: 'answered' });
    expect(captureException.mock.calls.map(([, props]) => props)).toEqual([
      { feature: 'encrypted-attributes', reason: 'missing-metadata' },
    ]);
  });
});
