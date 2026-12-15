import { render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import type { NcNode } from '@codaco/shared-consts';

import { InterviewI18nProvider } from '../../i18n/InterviewI18nProvider';
import {
  createEncryptionStore,
  makeEncryptedPerson,
} from '../../interfaces/Anonymisation/__tests__/encryptionFixtures';
import PassphraseOverlay from '../PassphraseOverlay';

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver);
});

const CHOOSING_ADVICE =
  'Some answers on this screen are protected by a passphrase. Keep it safe: you will need it to see or change these answers later, and it cannot be recovered if it is forgotten.';

const LOCKED_ANSWERS =
  'Some answers here are protected by your passphrase. Enter your passphrase to see and change them.';

// Opened as its callers open it: choosing when the interview has no answers
// encrypted yet, entering when it has.
async function openOverlay(nodes: NcNode[]) {
  const store = createEncryptionStore(nodes);
  render(
    <Provider store={store}>
      <InterviewI18nProvider>
        <PassphraseOverlay
          show
          choosing={nodes.length === 0}
          onAccepted={() => {}}
          onClose={() => {}}
        />
      </InterviewI18nProvider>
    </Provider>,
  );
  const dialog = await screen.findByRole('dialog');
  // Each label also carries a visual required marker.
  await within(dialog).findByLabelText(/^Passphrase/, { selector: 'input' });
  return dialog;
}

describe('PassphraseOverlay', () => {
  it('gives the advice on keeping a passphrase safe while one is chosen', async () => {
    const dialog = await openOverlay([]);

    expect(within(dialog).getByText(CHOOSING_ADVICE)).toBeInTheDocument();
    expect(within(dialog).queryByText(LOCKED_ANSWERS)).not.toBeInTheDocument();
    expect(
      within(dialog).getByLabelText(/^Confirm Passphrase/, {
        selector: 'input',
      }),
    ).toBeInTheDocument();
  });

  it('says that answers are protected, without the advice, when a passphrase chosen earlier is entered', async () => {
    const dialog = await openOverlay([
      await makeEncryptedPerson('n1', 'Alice', 'pw'),
    ]);

    expect(within(dialog).getByText(LOCKED_ANSWERS)).toBeInTheDocument();
    expect(within(dialog).queryByText(/Keep it safe/)).not.toBeInTheDocument();
    expect(
      within(dialog).queryByLabelText(/^Confirm Passphrase/, {
        selector: 'input',
      }),
    ).not.toBeInTheDocument();
  });
});
