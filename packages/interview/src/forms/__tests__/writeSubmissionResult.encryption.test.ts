import { describe, expect, it } from 'vitest';

import {
  createEncryptionStore,
  NAME_VARIABLE,
  NODE_TYPE,
} from '../../interfaces/Anonymisation/__tests__/encryptionFixtures';
import { addNode } from '../../store/modules/session';
import { writeSubmissionResult } from '../writeSubmissionResult';

const addProtectedPerson = (store: ReturnType<typeof createEncryptionStore>) =>
  store.dispatch(
    addNode({
      type: NODE_TYPE,
      attributeData: { [NAME_VARIABLE]: 'Alice' },
      useEncryption: true,
      currentStep: 0,
    }),
  );

describe('a form submission for a protected answer that was not saved', () => {
  // The interview reports the refused write itself (RefusedWriteDialog), so
  // the form only stays open, with no error of its own.
  it('keeps the form open without an error of its own', async () => {
    const store = createEncryptionStore([]);

    expect(writeSubmissionResult(await addProtectedPerson(store))).toEqual({
      success: false,
    });
  });

  it('reports success once the answer is saved', async () => {
    const store = createEncryptionStore([]);
    const added = await store.dispatch(
      addNode({
        type: NODE_TYPE,
        attributeData: { [NAME_VARIABLE]: 'Alice' },
        useEncryption: false,
        currentStep: 0,
      }),
    );

    expect(writeSubmissionResult(added)).toEqual({ success: true });
  });
});
