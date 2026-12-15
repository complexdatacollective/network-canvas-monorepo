import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/DndStoreProvider';
import { asEntityAttributeReference } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { StageMetadataProvider } from '../../../contexts/StageMetadataContext';
import useInterviewNavigation from '../../../hooks/useInterviewNavigation';
import { InterviewI18nProvider } from '../../../i18n/InterviewI18nProvider';
import { TestInterviewAssets } from '../../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import {
  AGE_VARIABLE,
  createEncryptionStore,
  encryptedOnlyInSpanishNameGeneratorStages,
  encryptedVariables,
  encryptionFor,
  makeEncryptedPerson,
  NAME_VARIABLE,
  NODE_TYPE,
  unlockWith,
} from '../../Anonymisation/__tests__/encryptionFixtures';
import { readEncryptedAttribute } from '../../Anonymisation/decryptionScope';
import { decryptValue } from '../../Anonymisation/encryptionFormat';
import NameGenerator from '../NameGenerator';

vi.mock('../../../hooks/useCelebrate', () => ({
  useCelebrate: () => vi.fn(),
}));
vi.mock('../../../hooks/useMediaQuery', () => ({ default: () => false }));

// A panel's roster row whose name the codebook marks encrypted.
vi.mock('../../../hooks/useExternalData', () => ({
  default: () => ({
    externalData: [
      {
        [entityPrimaryKeyProperty]: 'roster-row-1',
        type: NODE_TYPE,
        [entityAttributesProperty]: { [NAME_VARIABLE]: 'Alice' },
      },
    ],
    status: { state: 'ready' },
  }),
}));

// The list's virtualised rows do not lay out in jsdom; the tap it reports is
// what is under test, so its handler is captured and called directly.
let tapNode: ((node: NcNode) => void) | undefined;
vi.mock('../../../components/NodeList', () => ({
  default: (props: { id?: string; onItemClick?: (node: NcNode) => void }) => {
    if (props.id === 'MAIN_NODE_LIST') tapNode = props.onItemClick;
    return null;
  },
}));

// jsdom has neither observer; the stage's lists and dialogs use them.
class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubObserver);
  vi.stubGlobal('IntersectionObserver', StubObserver);
});

type Stages = Parameters<typeof createEncryptionStore>[1];

const quickAddStages: Stages = [
  {
    id: testId('quick-add'),
    type: 'NameGeneratorQuickAdd',
    addNamePlaceholder: { en: 'Type a name, then press Enter' },
    label: { en: 'Quick add' },
    subject: { entity: 'node', types: [NODE_TYPE] },
    quickAdd: asEntityAttributeReference(NAME_VARIABLE),
    prompts: [{ id: testId('prompt-1'), text: { en: 'Name people' } }],
  },
];

async function renderNameGenerator({
  nodes = [],
  stages,
  unlocked = false,
}: {
  nodes?: NcNode[];
  stages?: Stages;
  unlocked?: boolean;
} = {}) {
  const store = createEncryptionStore(nodes, stages);
  if (unlocked) await unlockWith(store, 'pw');

  const [stage] = store.getState().protocol.stages;
  if (
    stage?.type !== 'NameGenerator' &&
    stage?.type !== 'NameGeneratorQuickAdd'
  ) {
    throw new Error('The stage is a name generator');
  }

  const onStepChange = vi.fn();
  let moveForward: (() => Promise<void>) | undefined;

  function Navigation({ children }: { children: ReactNode }) {
    const navigation = useInterviewNavigation(0);
    moveForward = navigation.moveForward;
    return (
      <StageMetadataProvider value={navigation.registerBeforeNext}>
        {children}
      </StageMetadataProvider>
    );
  }

  render(
    <Provider store={store}>
      <TestInterviewAssets>
        <TestProtocolLocalization>
          <InterviewI18nProvider>
            <CurrentStepProvider currentStep={0} onStepChange={onStepChange}>
              <Navigation>
                <DndStoreProvider>
                  <NameGenerator
                    stage={stage}
                    getNavigationHelpers={() => ({
                      moveForward: vi.fn(),
                      moveBackward: vi.fn(),
                    })}
                  />
                </DndStoreProvider>
              </Navigation>
            </CurrentStepProvider>
          </InterviewI18nProvider>
        </TestProtocolLocalization>
      </TestInterviewAssets>
    </Provider>,
  );

  const next = () =>
    act(async () => {
      await moveForward?.();
    });

  return { store, onStepChange, next };
}

/** The plaintext of a node's stored name, which must be bound to its id. */
async function storedName(node: NcNode | undefined) {
  const stored = node
    ? readEncryptedAttribute(node, NAME_VARIABLE, encryptedVariables)
    : undefined;
  if (stored?.status !== 'encrypted') {
    throw new Error('Expected the name to be stored encrypted');
  }
  expect(stored.value.nodeId).toBe(node?.[entityPrimaryKeyProperty]);
  const { key } = await encryptionFor('pw');
  return decryptValue(key, stored.value, stored.value);
}

describe('NameGenerator asking for encrypted answers', () => {
  it('takes no new people until the passphrase is entered, and opens a tapped person with the protected answer locked', async () => {
    const person = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const { store } = await renderNameGenerator({ nodes: [person] });

    const add = screen.getByRole('button', { name: 'Add a person' });
    expect(add).toBeDisabled();
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);

    expect(tapNode).toBeInstanceOf(Function);
    act(() => {
      tapNode?.(person);
    });
    const dialog = await screen.findByRole('dialog');
    const name = within(dialog).getByLabelText('Name');
    expect(name).toBeDisabled();
    expect(name).toHaveAttribute('type', 'password');
    expect(within(dialog).queryByRole('textbox', { name: 'Name' })).toBeNull();

    await act(() => unlockWith(store, 'pw'));
    expect(add).toBeEnabled();
    expect(
      await within(dialog).findByRole('textbox', { name: 'Name' }),
    ).toHaveValue('Alice');
  });

  it('opens a tapped person on their decrypted answers once the passphrase works', async () => {
    const person = await makeEncryptedPerson('n1', 'Alice', 'pw');
    await renderNameGenerator({ nodes: [person], unlocked: true });

    act(() => {
      tapNode?.(person);
    });

    expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveValue(
      'Alice',
    );
  });

  it('stores a person added through the form with their name encrypted for the id they are given', async () => {
    const { store } = await renderNameGenerator({ unlocked: true });
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Add a person' }));
    await user.type(
      await screen.findByRole('textbox', { name: 'Name' }),
      'Bob',
    );
    await user.click(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() =>
      expect(store.getState().session.network.nodes).toHaveLength(1),
    );
    await expect(
      storedName(store.getState().session.network.nodes[0]),
    ).resolves.toBe('Bob');
  });

  it('stores a quickly added person with their name encrypted for the id they are given', async () => {
    const { store } = await renderNameGenerator({
      stages: quickAddStages,
      unlocked: true,
    });
    const user = userEvent.setup();

    await user.click(screen.getByTestId('quick-add-toggle'));
    const input = await screen.findByTestId('quick-add-input');
    await user.type(input, 'Bob');
    const form = input.closest('form');
    if (!form) throw new Error('Expected the quick-add field in a form');
    fireEvent.submit(form);

    await waitFor(() =>
      expect(store.getState().session.network.nodes).toHaveLength(1),
    );
    await expect(
      storedName(store.getState().session.network.nodes[0]),
    ).resolves.toBe('Bob');
  });
});

describe('NameGenerator whose encrypted question is only in another language', () => {
  it('takes new people without the passphrase, and stores what they are asked as it is', async () => {
    const { store } = await renderNameGenerator({
      stages: encryptedOnlyInSpanishNameGeneratorStages,
    });
    const user = userEvent.setup();

    const add = screen.getByRole('button', { name: 'Add a person' });
    expect(add).toBeEnabled();
    expect(store.getState().ui.showPassphrasePrompter).toBe(false);

    await user.click(add);
    await user.type(
      await screen.findByRole('spinbutton', { name: 'Age' }),
      '30',
    );
    await user.click(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() =>
      expect(store.getState().session.network.nodes).toHaveLength(1),
    );
    expect(
      store.getState().session.network.nodes[0]?.[entityAttributesProperty],
    ).toEqual({ [AGE_VARIABLE]: 30 });
    expect(store.getState().ui.showPassphrasePrompter).toBe(false);
  });
});
