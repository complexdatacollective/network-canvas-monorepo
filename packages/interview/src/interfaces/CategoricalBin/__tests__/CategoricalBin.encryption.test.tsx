import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useEffect } from 'react';
import { Provider } from 'react-redux';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { StoreApi } from 'zustand';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { type DndStore, DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { useDndStoreApi } from '@codaco/fresco-ui/dnd/DndStoreProvider';
import {
  asEntityAttributeReference,
  dynamicValueNameFor,
  type Variable,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testVariableId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { StageDynamicValues } from '../../../dynamicValues/DynamicValueScope';
import { InterviewI18nProvider } from '../../../i18n/InterviewI18nProvider';
import { interviewToastManager } from '../../../toast/interviewToastManager';
import type { StageProps } from '../../../types';
import { TestInterviewAssets } from '../../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import {
  createEncryptionStore,
  encryptionFor,
  NAME_VARIABLE,
  NODE_TYPE,
  unlockWith,
} from '../../Anonymisation/__tests__/encryptionFixtures';
import {
  getDecryptionScope,
  readEncryptedAttribute,
} from '../../Anonymisation/decryptionScope';
import { decryptValue } from '../../Anonymisation/encryptionFormat';
import { generateSecureAttributes } from '../../Anonymisation/utils';
import CategoricalBin from '../CategoricalBin';
import { getCatBinDropTargetId } from '../components/CategoricalBinItem';

vi.mock('../../../hooks/useCelebrate', () => ({
  useCelebrate: () => vi.fn(),
}));

// Records when a list holding encrypted values has been decrypted, so a test
// can wait for stored values to be readable before relying on them.
const decryption = vi.hoisted(() => ({ ready: false }));
vi.mock('../../Anonymisation/useDecryptedNodes', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('../../Anonymisation/useDecryptedNodes')
    >();
  return {
    ...actual,
    useDecryptedNodes: (
      ...args: Parameters<typeof actual.useDecryptedNodes>
    ) => {
      const result = actual.useDecryptedNodes(...args);
      if (result.status === 'ready' && result.nodes !== args[0]) {
        decryption.ready = true;
      }
      return result;
    },
  };
});

// jsdom has neither observer; the bins and the dialog use them.
class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubObserver);
  vi.stubGlobal('IntersectionObserver', StubObserver);
  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(() => {
  vi.restoreAllMocks();
});

const STAGE_ID = testId('categorical-bin-stage');
const PROMPT_ID = testId('prompt-1');
// One option, so the "other" bin is the second.
const OTHER_BIN_INDEX = 1;
const CATEGORY_VARIABLE = testVariableId('category');
const OTHER_REASON_VARIABLE = testVariableId('otherReason');
const NICKNAME_VARIABLE = testVariableId('nickname');

const variables: Record<string, Variable> = {
  [NAME_VARIABLE]: { name: 'name', type: 'text', component: 'Text' },
  [CATEGORY_VARIABLE]: {
    name: 'Category',
    type: 'categorical',
    component: 'CheckboxGroup',
    options: [
      {
        id: testId('CategoricalBin option 1'),
        label: { en: 'Family' },
        value: 1,
      },
    ],
  },
  [OTHER_REASON_VARIABLE]: {
    name: 'Other reason',
    type: 'text',
    component: 'Text',
    encrypted: true,
  },
};

const stage: StageProps<'CategoricalBin'>['stage'] = {
  id: STAGE_ID,
  type: 'CategoricalBin',
  label: { en: 'Categorise people' },
  subject: { entity: 'node', types: [NODE_TYPE] },
  prompts: [
    {
      id: PROMPT_ID,
      text: { en: 'Which category?' },
      variable: asEntityAttributeReference(CATEGORY_VARIABLE),
      otherVariable: asEntityAttributeReference(OTHER_REASON_VARIABLE),
      otherVariablePrompt: { en: 'Please specify' },
      otherOptionLabel: { en: 'Other' },
    },
  ],
};

const person: NcNode = {
  [entityPrimaryKeyProperty]: 'n1',
  type: NODE_TYPE,
  [entityAttributesProperty]: { [NAME_VARIABLE]: 'Alice' },
};

function CaptureDndStore({
  onStore,
}: {
  onStore: (store: StoreApi<DndStore>) => void;
}) {
  const store = useDndStoreApi();
  useEffect(() => {
    onStore(store);
  }, [store, onStore]);
  return null;
}

async function renderCategoricalBin({
  unlocked = false,
  subject = person,
  others = [],
  stageVariables = variables,
  binStage = stage,
}: {
  unlocked?: boolean;
  subject?: NcNode;
  others?: NcNode[];
  stageVariables?: Record<string, Variable>;
  binStage?: StageProps<'CategoricalBin'>['stage'];
} = {}) {
  const store = createEncryptionStore(
    [subject, ...others],
    [binStage],
    stageVariables,
  );
  if (unlocked) await unlockWith(store, 'pw');

  let dndStore: StoreApi<DndStore> | undefined;
  render(
    <InterviewI18nProvider>
      <Provider store={store}>
        <TestInterviewAssets>
          <TestProtocolLocalization>
            <CurrentStepProvider currentStep={0} onStepChange={vi.fn()}>
              <DialogProvider>
                <DndStoreProvider>
                  <CaptureDndStore
                    onStore={(captured) => {
                      dndStore = captured;
                    }}
                  />
                  <StageDynamicValues stage={binStage}>
                    <CategoricalBin
                      stage={binStage}
                      getNavigationHelpers={() => ({
                        moveForward: () => {},
                        moveBackward: () => {},
                      })}
                    />
                  </StageDynamicValues>
                </DndStoreProvider>
              </DialogProvider>
            </CurrentStepProvider>
          </TestProtocolLocalization>
        </TestInterviewAssets>
      </Provider>
    </InterviewI18nProvider>,
  );

  const dropIntoOther = async (beforeDrop?: () => void) => {
    const target = getCatBinDropTargetId(STAGE_ID, PROMPT_ID, OTHER_BIN_INDEX);
    act(() => {
      dndStore?.getState().startDrag(
        {
          id: subject[entityPrimaryKeyProperty],
          type: 'NODE',
          items: [subject],
          sourceIds: [subject[entityPrimaryKeyProperty]],
          mode: 'pointer',
          _sourceZone: null,
        },
        { x: 0, y: 0, width: 10, height: 10 },
      );
    });
    await waitFor(() =>
      expect(dndStore?.getState().getDropTargetState(target)?.canDrop).toBe(
        true,
      ),
    );
    act(() => {
      beforeDrop?.();
      dndStore?.getState().setActiveDropTarget(target);
      dndStore?.getState().endDrag(true);
    });
  };

  // Whether a bin is taking drops at all: a disabled bin is not registered
  // as a drop target.
  const binTakesDrops = (binIndex: number) =>
    !!dndStore
      ?.getState()
      .dropTargets.has(getCatBinDropTargetId(STAGE_ID, PROMPT_ID, binIndex));
  const otherBinTakesDrops = () => binTakesDrops(OTHER_BIN_INDEX);

  return { store, dropIntoOther, binTakesDrops, otherBinTakesDrops };
}

const FAMILY_BIN_INDEX = 0;

describe('CategoricalBin asking for an encrypted "other" answer', () => {
  it('takes nobody in the "other" bin, and asks for the passphrase, until an answer could be saved', async () => {
    const toast = vi.spyOn(interviewToastManager, 'add');
    const { store, binTakesDrops, otherBinTakesDrops } =
      await renderCategoricalBin();

    await waitFor(() =>
      expect(store.getState().ui.showPassphrasePrompter).toBe(true),
    );
    // The "other" bin is disabled rather than refusing a drop with a notice.
    // A category is never protected, so the other bins take people.
    await waitFor(() => expect(binTakesDrops(FAMILY_BIN_INDEX)).toBe(true));
    expect(otherBinTakesDrops()).toBe(false);
    expect(toast).not.toHaveBeenCalled();

    await act(() => unlockWith(store, 'pw'));
    await waitFor(() => expect(otherBinTakesDrops()).toBe(true));
  });

  it('takes nobody in any bin while the names shown are locked', async () => {
    const namedVariables: Record<string, Variable> = {
      ...variables,
      [NAME_VARIABLE]: {
        name: 'name',
        type: 'text',
        component: 'Text',
        encrypted: true,
      },
      [OTHER_REASON_VARIABLE]: {
        name: 'Other reason',
        type: 'text',
        component: 'Text',
      },
    };
    const { encryptedAttributes, secureAttributes } =
      await generateSecureAttributes(
        { [NAME_VARIABLE]: 'Alice' },
        namedVariables,
        (await encryptionFor('pw')).key,
        person[entityPrimaryKeyProperty],
      );
    const { store, binTakesDrops, otherBinTakesDrops } =
      await renderCategoricalBin({
        subject: {
          ...person,
          [entityAttributesProperty]: encryptedAttributes,
          [entitySecureAttributesMeta]: secureAttributes,
        },
        stageVariables: namedVariables,
      });

    await waitFor(() =>
      expect(store.getState().ui.showPassphrasePrompter).toBe(true),
    );
    expect(binTakesDrops(FAMILY_BIN_INDEX)).toBe(false);
    expect(otherBinTakesDrops()).toBe(false);

    await act(() => unlockWith(store, 'pw'));
    await waitFor(() => expect(binTakesDrops(FAMILY_BIN_INDEX)).toBe(true));
    expect(otherBinTakesDrops()).toBe(true);
  });

  it('saves the answer encrypted once the passphrase is in force', async () => {
    const { store, dropIntoOther } = await renderCategoricalBin({
      unlocked: true,
    });

    await dropIntoOther();
    fireEvent.change(await screen.findByRole('textbox'), {
      target: { value: 'Cousin' },
    });
    fireEvent.click(screen.getByTestId('dialog-submit'));

    const stored = await waitFor(() => {
      const [saved] = store.getState().session.network.nodes;
      const attribute = saved
        ? readEncryptedAttribute(saved, OTHER_REASON_VARIABLE, variables)
        : undefined;
      if (attribute?.status !== 'encrypted') {
        throw new Error('Expected the answer to be stored encrypted');
      }
      return attribute.value;
    });
    expect(stored.nodeId).toBe(person[entityPrimaryKeyProperty]);
    const { key } = await encryptionFor('pw');
    await expect(decryptValue(key, stored, stored)).resolves.toBe('Cousin');
  });

  it('shows the decrypted answer when it is asked again', async () => {
    const { encryptedAttributes, secureAttributes } =
      await generateSecureAttributes(
        { [OTHER_REASON_VARIABLE]: 'Cousin' },
        variables,
        (await encryptionFor('pw')).key,
        person[entityPrimaryKeyProperty],
      );
    const { dropIntoOther } = await renderCategoricalBin({
      unlocked: true,
      subject: {
        ...person,
        [entityAttributesProperty]: {
          ...person[entityAttributesProperty],
          ...encryptedAttributes,
        },
        [entitySecureAttributesMeta]: secureAttributes,
      },
    });

    await dropIntoOther();

    expect(await screen.findByRole('textbox')).toHaveValue('Cousin');
  });

  it('shows a plaintext answer stored under the encrypted variable', async () => {
    // External data can hold the answer in the clear.
    const { dropIntoOther } = await renderCategoricalBin({
      unlocked: true,
      subject: {
        ...person,
        [entityAttributesProperty]: {
          ...person[entityAttributesProperty],
          [OTHER_REASON_VARIABLE]: 'Cousin',
        },
      },
    });

    await dropIntoOther();

    expect(await screen.findByRole('textbox')).toHaveValue('Cousin');
  });

  it('keeps an answer it cannot read when nothing new is typed', async () => {
    // Ciphertext that lost its record can never be decrypted.
    const unreadable = [1, 2, 3];
    const { store, dropIntoOther } = await renderCategoricalBin({
      unlocked: true,
      subject: {
        ...person,
        [entityAttributesProperty]: {
          ...person[entityAttributesProperty],
          [CATEGORY_VARIABLE]: [1],
          [OTHER_REASON_VARIABLE]: unreadable,
        },
      },
    });

    await dropIntoOther();
    expect(await screen.findByRole('textbox')).toHaveValue('');
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await waitFor(() =>
      expect(
        store.getState().session.network.nodes[0]?.[entityAttributesProperty][
          CATEGORY_VARIABLE
        ],
      ).toBeUndefined(),
    );
    expect(
      store.getState().session.network.nodes[0]?.[entityAttributesProperty][
        OTHER_REASON_VARIABLE
      ],
    ).toEqual(unreadable);
  });

  it('shows the person by their decrypted name while asking', async () => {
    const namedVariables: Record<string, Variable> = {
      ...variables,
      [NAME_VARIABLE]: {
        name: 'name',
        type: 'text',
        component: 'Text',
        encrypted: true,
      },
    };
    const { encryptedAttributes, secureAttributes } =
      await generateSecureAttributes(
        { [NAME_VARIABLE]: 'Alice' },
        namedVariables,
        (await encryptionFor('pw')).key,
        person[entityPrimaryKeyProperty],
      );
    const { dropIntoOther } = await renderCategoricalBin({
      unlocked: true,
      subject: {
        ...person,
        [entityAttributesProperty]: encryptedAttributes,
        [entitySecureAttributesMeta]: secureAttributes,
      },
      stageVariables: namedVariables,
    });

    await dropIntoOther();

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Alice')).toBeVisible();
    expect(within(dialog).queryByText('Person')).toBeNull();
  });

  it('names the person in the question once their name has decrypted', async () => {
    const namedVariables: Record<string, Variable> = {
      ...variables,
      [NAME_VARIABLE]: {
        name: 'name',
        type: 'text',
        component: 'Text',
        encrypted: true,
      },
    };
    const { encryptedAttributes, secureAttributes } =
      await generateSecureAttributes(
        { [NAME_VARIABLE]: 'Alice' },
        namedVariables,
        (await encryptionFor('pw')).key,
        person[entityPrimaryKeyProperty],
      );
    const { store, dropIntoOther } = await renderCategoricalBin({
      unlocked: true,
      subject: {
        ...person,
        [entityAttributesProperty]: encryptedAttributes,
        [entitySecureAttributesMeta]: secureAttributes,
      },
      stageVariables: namedVariables,
      binStage: {
        ...stage,
        prompts: [
          {
            id: PROMPT_ID,
            text: { en: 'Which category?' },
            variable: asEntityAttributeReference(CATEGORY_VARIABLE),
            otherVariable: asEntityAttributeReference(OTHER_REASON_VARIABLE),
            otherVariablePrompt: {
              en: `Why {${dynamicValueNameFor({ kind: 'label', role: 'node' })}}?`,
            },
            otherOptionLabel: { en: 'Other' },
          },
        ],
      },
    });
    // The name has not decrypted yet when the person is dropped, such as
    // just after the passphrase is entered.
    await dropIntoOther(() =>
      getDecryptionScope(store.getState)?.outcomes.clear(),
    );

    const dialog = await screen.findByRole('dialog');
    const value = await within(dialog).findByText('Alice', { selector: 'bdi' });
    expect(value.closest('label')).toHaveTextContent(/^Why Alice/);
  });
});

describe('CategoricalBin validating an encrypted "other" answer', () => {
  it('rejects an answer another person already gave', async () => {
    const uniqueVariables: Record<string, Variable> = {
      ...variables,
      [OTHER_REASON_VARIABLE]: {
        name: 'Other reason',
        type: 'text',
        component: 'Text',
        encrypted: true,
        validation: { unique: true },
      },
    };
    const { encryptedAttributes, secureAttributes } =
      await generateSecureAttributes(
        { [OTHER_REASON_VARIABLE]: 'Neighbour' },
        uniqueVariables,
        (await encryptionFor('pw')).key,
        'n2',
      );
    const neighbour: NcNode = {
      [entityPrimaryKeyProperty]: 'n2',
      type: NODE_TYPE,
      [entityAttributesProperty]: encryptedAttributes,
      [entitySecureAttributesMeta]: secureAttributes,
    };
    decryption.ready = false;
    const { store, dropIntoOther } = await renderCategoricalBin({
      unlocked: true,
      others: [neighbour],
      stageVariables: uniqueVariables,
    });

    // The question reads the stored answers when it is asked.
    await dropIntoOther();
    await waitFor(() => expect(decryption.ready).toBe(true));
    const input = await screen.findByRole('textbox');
    fireEvent.change(input, { target: { value: 'Neighbour' } });
    fireEvent.click(screen.getByTestId('dialog-submit'));

    await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'));
    expect(
      store.getState().session.network.nodes[0]?.[entityAttributesProperty][
        OTHER_REASON_VARIABLE
      ],
    ).toBeUndefined();
  });

  it('takes the passphrase inside the dialog when the answer is checked against a protected one', async () => {
    // The answer is not encrypted, but must differ from the person's
    // nickname, which is. Their name, which labels them, is not protected,
    // so they can be placed before the passphrase is entered.
    const comparedVariables: Record<string, Variable> = {
      ...variables,
      [NICKNAME_VARIABLE]: {
        name: 'Nickname',
        type: 'text',
        component: 'Text',
        encrypted: true,
      },
      [OTHER_REASON_VARIABLE]: {
        name: 'Other reason',
        type: 'text',
        component: 'Text',
        validation: {
          differentFrom: asEntityAttributeReference(NICKNAME_VARIABLE),
        },
      },
    };
    const { encryptedAttributes, secureAttributes } =
      await generateSecureAttributes(
        { [NAME_VARIABLE]: 'Alice', [NICKNAME_VARIABLE]: 'Ally' },
        comparedVariables,
        (await encryptionFor('pw')).key,
        person[entityPrimaryKeyProperty],
      );
    const { store, dropIntoOther } = await renderCategoricalBin({
      subject: {
        ...person,
        [entityAttributesProperty]: encryptedAttributes,
        [entitySecureAttributesMeta]: secureAttributes,
      },
      stageVariables: comparedVariables,
    });

    await dropIntoOther();
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByRole('textbox');
    const submit = within(dialog).getByTestId('dialog-submit');
    fireEvent.change(input, { target: { value: 'Ally' } });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(input).toHaveAccessibleDescription(
        /Your answers have not been saved/,
      ),
    );

    fireEvent.click(within(dialog).getByRole('button', { name: 'Passphrase' }));
    const prompt = await screen.findByRole('dialog', {
      name: 'Passphrase',
    });
    fireEvent.change(
      within(prompt).getByLabelText(/^Passphrase/, { selector: 'input' }),
      { target: { value: 'pw' } },
    );
    fireEvent.click(within(prompt).getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(prompt).not.toBeInTheDocument());
    expect(
      within(dialog).queryByRole('button', { name: 'Passphrase' }),
    ).toBeNull();

    // Now compared with the nickname as the participant gave it.
    fireEvent.click(submit);
    await waitFor(() =>
      expect(input).toHaveAccessibleDescription(
        /Your answer must be different/,
      ),
    );

    fireEvent.change(input, { target: { value: 'Cousin' } });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(
        store.getState().session.network.nodes[0]?.[entityAttributesProperty][
          OTHER_REASON_VARIABLE
        ],
      ).toBe('Cousin'),
    );
  });
});
