import { act, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcNode,
} from '@codaco/shared-consts';

import { AnalyticsContext } from '../../../../analytics/AnalyticsContext';
import { NULL_TRACKER } from '../../../../analytics/tracker';
import { TestProtocolLocalization } from '../../../__tests__/TestProtocolLocalization';
import {
  createEncryptionStore,
  makeEncryptedPerson,
  NAME_VARIABLE,
  NODE_TYPE,
} from '../../../Anonymisation/__tests__/encryptionFixtures';
import BinSummary from '../BinSummary';

type EncryptionStore = ReturnType<typeof createEncryptionStore>;

// Unlike BinSummary.test.tsx, nothing here is mocked: what is checked is that
// the label the summary shows is read the way every other shown label is,
// asking for the passphrase and reporting answers that can never be read.
function renderSummary(
  store: EncryptionStore,
  nodes: NcNode[],
  captureException = vi.fn(),
) {
  render(
    <AnalyticsContext.Provider value={{ ...NULL_TRACKER, captureException }}>
      <Provider store={store}>
        <TestProtocolLocalization>
          <BinSummary nodes={nodes} />
        </TestProtocolLocalization>
      </Provider>
    </AnalyticsContext.Provider>,
  );
  return captureException;
}

// Lets any effect or decryption the summary started settle before asserting.
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

describe('BinSummary with encrypted labels', () => {
  it('asks for the passphrase when the name it shows is encrypted and no key is in force', async () => {
    const alice = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const bea = await makeEncryptedPerson('n2', 'Bea', 'pw');
    // A resumed interview: the stored nodes, and no key in memory.
    const store = createEncryptionStore([alice, bea]);

    renderSummary(store, [alice, bea]);

    await waitFor(() =>
      expect(store.getState().ui.showPassphrasePrompter).toBe(true),
    );
    expect(screen.getByText('+1').closest('p')?.textContent).toBe('🔒 +1');
    expect(screen.queryByText('Alice')).not.toBeInTheDocument();
  });

  it('reports a name that can never be read, without asking for a passphrase', async () => {
    // Encrypted by schema 8, which no key in this runtime can read.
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

    const captureException = renderSummary(store, [legacy]);
    await settle();

    expect(captureException).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ feature: 'encrypted-attributes' }),
    );
    expect(store.getState().ui.showPassphrasePrompter).toBe(false);
  });
});
