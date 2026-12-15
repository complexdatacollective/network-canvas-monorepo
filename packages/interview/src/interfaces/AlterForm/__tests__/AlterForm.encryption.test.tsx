import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import {
  asEntityAttributeReference,
  type Variable,
} from '@codaco/protocol-validation';
import { formOf } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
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
  alterFormStages,
  createEncryptionStore,
  encryptedOnlyInSpanishAlterFormStages,
  encryptedVariables,
  encryptionFor,
  makeEncryptedPerson,
  NAME_VARIABLE,
  NICKNAME_VARIABLE,
  NODE_TYPE,
  unlockWith,
} from '../../Anonymisation/__tests__/encryptionFixtures';
import { readEncryptedAttribute } from '../../Anonymisation/decryptionScope';
import { decryptValue } from '../../Anonymisation/encryptionFormat';
import AlterForm from '../AlterForm';

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

class ImmediateIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds: readonly number[] = [];
  private callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
  }

  // Reported after mount, as a real observer would, so motion's viewport
  // handlers are not run before the element they animate exists.
  observe(target: Element) {
    const bounds = target.getBoundingClientRect();
    queueMicrotask(() =>
      this.callback(
        [
          {
            target,
            isIntersecting: true,
            intersectionRatio: 1,
            boundingClientRect: bounds,
            intersectionRect: bounds,
            rootBounds: null,
            time: 0,
          },
        ],
        this,
      ),
    );
  }

  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver);
  vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver);
});

type Stages = Parameters<typeof createEncryptionStore>[1];

async function renderAlterForm({
  person,
  unlocked = false,
  stages = alterFormStages,
  variables = encryptedVariables,
}: {
  person?: NcNode;
  unlocked?: boolean;
  stages?: Stages;
  variables?: Record<string, Variable>;
} = {}) {
  const store = createEncryptionStore(
    [person ?? (await makeEncryptedPerson('n1', 'Alice', 'pw'))],
    stages,
    variables,
  );
  const alterFormStage = stages?.[0];
  if (unlocked) await unlockWith(store, 'pw');

  // Every time the passphrase is asked for, not only the latest state.
  let prompts = 0;
  store.subscribe(() => {
    if (store.getState().ui.showPassphrasePrompter) prompts += 1;
  });

  const onStepChange = vi.fn();
  let moveForward: (() => Promise<void>) | undefined;
  let moveBackward: (() => Promise<void>) | undefined;
  let goToStage: ((targetIndex: number) => Promise<void>) | undefined;

  function Harness() {
    const navigation = useInterviewNavigation(0);
    moveForward = navigation.moveForward;
    moveBackward = navigation.moveBackward;
    goToStage = navigation.goToStage;
    if (alterFormStage?.type !== 'AlterForm') return null;

    return (
      <StageMetadataProvider value={navigation.registerBeforeNext}>
        <AlterForm
          stage={alterFormStage}
          getNavigationHelpers={() => ({
            moveForward: () => void navigation.moveForward(),
            moveBackward: () => void navigation.moveBackward(),
          })}
        />
      </StageMetadataProvider>
    );
  }

  render(
    <Provider store={store}>
      <TestInterviewAssets>
        <TestProtocolLocalization>
          <InterviewI18nProvider>
            <CurrentStepProvider currentStep={0} onStepChange={onStepChange}>
              <DialogProvider>
                <Harness />
              </DialogProvider>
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

  const back = () =>
    act(async () => {
      await moveBackward?.();
    });

  // Started without waiting, since leaving can wait on a confirmation.
  const leave = (how: 'back' | 'jump') =>
    how === 'back' ? moveBackward?.() : goToStage?.(1);

  return { store, onStepChange, next, back, leave, prompts: () => prompts };
}

/** A ciphertext written for another person fails to decrypt for this one. */
async function unreadablePerson(): Promise<NcNode> {
  const elsewhere = await makeEncryptedPerson('elsewhere', 'Alice', 'pw');
  return { ...elsewhere, [entityPrimaryKeyProperty]: 'n1' };
}

async function storedName(store: ReturnType<typeof createEncryptionStore>) {
  const [saved] = store.getState().session.network.nodes;
  const stored = saved
    ? readEncryptedAttribute(saved, NAME_VARIABLE, encryptedVariables)
    : undefined;
  if (stored?.status !== 'encrypted') {
    throw new Error('Expected the name to be stored encrypted');
  }
  expect(stored.value.nodeId).toBe(saved?.[entityPrimaryKeyProperty]);
  const { key } = await encryptionFor('pw');
  return decryptValue(key, stored.value, stored.value);
}

describe('AlterForm with an encrypted question', () => {
  it('shows a protected answer locked, and saves the other answers without touching it', async () => {
    const person = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const { store, onStepChange, next } = await renderAlterForm({ person });
    const user = userEvent.setup();

    const name = await screen.findByLabelText('Name');
    expect(name).toBeDisabled();
    expect(name).toHaveAttribute('type', 'password');
    // A stand-in for the stored answer, never the answer or its ciphertext.
    expect(name).not.toHaveValue('');
    expect(name).not.toHaveValue('Alice');
    expect(screen.queryByRole('textbox', { name: 'Name' })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);

    const age = screen.getByRole('spinbutton', { name: 'Age' });
    expect(age).toBeEnabled();
    await user.clear(age);
    await user.type(age, '41');
    await next();

    await waitFor(() => expect(onStepChange).toHaveBeenCalled());
    const [saved] = store.getState().session.network.nodes;
    expect(saved?.[entityAttributesProperty]).toEqual({
      ...person[entityAttributesProperty],
      [AGE_VARIABLE]: 41,
    });
    expect(saved?.[entitySecureAttributesMeta]).toEqual(
      person[entitySecureAttributesMeta],
    );
  });

  it('shows an unanswered protected question as an empty locked field', async () => {
    const person = await makeEncryptedPerson('n1', 'Alice', 'pw');
    const { onStepChange, next } = await renderAlterForm({
      person: {
        ...person,
        [entityAttributesProperty]: { [AGE_VARIABLE]: 40 },
        [entitySecureAttributesMeta]: {},
      },
    });

    const name = await screen.findByLabelText('Name');
    expect(name).toBeDisabled();
    expect(name).toHaveAttribute('type', 'password');
    expect(name).toHaveValue('');

    await next();
    await waitFor(() => expect(onStepChange).toHaveBeenCalled());
  });

  it('moves on from a slide whose required question is locked', async () => {
    const { onStepChange, next } = await renderAlterForm({
      variables: {
        ...encryptedVariables,
        [NAME_VARIABLE]: {
          name: 'name',
          type: 'text',
          component: 'Text',
          encrypted: true,
          validation: { required: true },
        },
      },
    });

    expect(await screen.findByLabelText('Name')).toBeDisabled();
    await next();

    await waitFor(() => expect(onStepChange).toHaveBeenCalled());
    expect(screen.queryByText(/You must answer this question/)).toBeNull();
  });

  it('keeps the answers already entered when the passphrase is entered on the slide', async () => {
    const { store } = await renderAlterForm();
    const user = userEvent.setup();

    expect(await screen.findByLabelText('Name')).toBeDisabled();
    const age = screen.getByRole('spinbutton', { name: 'Age' });
    await user.clear(age);
    await user.type(age, '41');

    await act(() => unlockWith(store, 'pw'));

    expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveValue(
      'Alice',
    );
    expect(screen.getByRole('spinbutton', { name: 'Age' })).toHaveValue(41);
  });

  it('shows decrypted answers and saves encrypted and plain answers together once the passphrase is in force', async () => {
    const { store, onStepChange, next } = await renderAlterForm({
      unlocked: true,
    });
    const user = userEvent.setup();

    const name = await screen.findByRole('textbox', { name: 'Name' });
    expect(name).toHaveValue('Alice');
    const age = screen.getByRole('spinbutton', { name: 'Age' });
    await user.clear(age);
    await user.type(age, '41');

    await user.clear(name);
    await user.type(name, 'Alicia');
    await next();

    await waitFor(() => expect(onStepChange).toHaveBeenCalled());
    await expect(storedName(store)).resolves.toBe('Alicia');
    expect(
      store.getState().session.network.nodes[0]?.[entityAttributesProperty][
        AGE_VARIABLE
      ],
    ).toBe(41);
  });

  it('shows an answer the key cannot read as unavailable and keeps it through a save, without asking for the passphrase again', async () => {
    const person = await unreadablePerson();
    const { store, onStepChange, next, prompts } = await renderAlterForm({
      person,
      unlocked: true,
    });
    const user = userEvent.setup();

    const name = await screen.findByRole('textbox', { name: 'Name' });
    expect(name).toHaveValue('Answer unavailable');
    expect(name).toHaveAttribute('readonly');
    expect(name).toHaveAccessibleDescription(/cannot be shown here/);

    const age = screen.getByRole('spinbutton', { name: 'Age' });
    expect(age).toHaveValue(40);
    await user.clear(age);
    await user.type(age, '41');
    await next();

    await waitFor(() => expect(onStepChange).toHaveBeenCalled());
    const [saved] = store.getState().session.network.nodes;
    expect(saved?.[entityAttributesProperty]).toEqual({
      ...person[entityAttributesProperty],
      [AGE_VARIABLE]: 41,
    });
    expect(saved?.[entitySecureAttributesMeta]).toEqual(
      person[entitySecureAttributesMeta],
    );
    expect(prompts()).toBe(0);
  });

  it('replaces an unavailable answer once a new one is entered', async () => {
    const { store, onStepChange, next } = await renderAlterForm({
      person: await unreadablePerson(),
      unlocked: true,
    });
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('button', { name: 'Enter a new answer' }),
    );
    const name = screen.getByRole('textbox', { name: 'Name' });
    expect(name).toHaveValue('');
    expect(name).toHaveFocus();
    await user.type(name, 'Alicia');
    await next();

    await waitFor(() => expect(onStepChange).toHaveBeenCalled());
    await expect(storedName(store)).resolves.toBe('Alicia');
  });

  it('keeps an unavailable answer when its new answer is left empty', async () => {
    const person = await unreadablePerson();
    const { store, onStepChange, next } = await renderAlterForm({
      person,
      unlocked: true,
    });
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('button', { name: 'Enter a new answer' }),
    );
    await next();

    await waitFor(() => expect(onStepChange).toHaveBeenCalled());
    const [saved] = store.getState().session.network.nodes;
    expect(saved?.[entityAttributesProperty]).toEqual(
      person[entityAttributesProperty],
    );
    expect(saved?.[entitySecureAttributesMeta]).toEqual(
      person[entitySecureAttributesMeta],
    );
  });
});

describe('AlterForm whose encrypted question is only in another language', () => {
  it('asks the questions without the passphrase, and leaves the encrypted answer as stored', async () => {
    const person = await makeEncryptedPerson('n1', 'Alice', 'pw');
    // The slide's heading, the person's Label, still shows their encrypted
    // name, and may ask for the passphrase; the form itself does not wait.
    const { store, onStepChange, next } = await renderAlterForm({
      person,
      stages: encryptedOnlyInSpanishAlterFormStages,
    });
    const user = userEvent.setup();

    const age = await screen.findByRole('spinbutton', { name: 'Age' });
    expect(age).toHaveValue(40);
    expect(
      screen.queryByText(/Some answers here are protected by your passphrase/),
    ).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Name' })).toBeNull();

    await user.clear(age);
    await user.type(age, '41');
    await next();

    await waitFor(() => expect(onStepChange).toHaveBeenCalled());
    const [saved] = store.getState().session.network.nodes;
    expect(saved?.[entityAttributesProperty]).toEqual({
      ...person[entityAttributesProperty],
      [AGE_VARIABLE]: 41,
    });
    expect(saved?.[entitySecureAttributesMeta]).toEqual(
      person[entitySecureAttributesMeta],
    );
  });
});

describe('AlterForm going back from the first person', () => {
  it('saves the answers entered before leaving the stage', async () => {
    const { store, back } = await renderAlterForm({ unlocked: true });
    const user = userEvent.setup();

    const name = await screen.findByRole('textbox', { name: 'Name' });
    await waitFor(() => expect(name).toHaveValue('Alice'));
    await user.clear(name);
    await user.type(name, 'Alicia');
    await back();

    expect(
      screen.queryByRole('dialog', { name: 'Discard changes?' }),
    ).toBeNull();
    await expect(storedName(store)).resolves.toBe('Alicia');
  });
});

describe('AlterForm comparing an answer with a protected one', () => {
  const variables: Record<string, Variable> = {
    ...encryptedVariables,
    [NICKNAME_VARIABLE]: {
      name: 'nickname',
      type: 'text',
      component: 'Text',
      validation: { differentFrom: asEntityAttributeReference(NAME_VARIABLE) },
    },
  };
  const stages: Stages = [
    {
      id: testId('alter-form'),
      type: 'AlterForm',
      label: { en: 'Alter form' },
      subject: { entity: 'node', types: [NODE_TYPE] },
      form: formOf([
        {
          id: testId('field-1'),
          variable: asEntityAttributeReference(NICKNAME_VARIABLE),
          prompt: { en: 'Nickname' },
        },
      ]),
    },
    ...alterFormStages.slice(1),
  ];

  // Answers the participant types, and is then asked whether to discard.
  async function discardDialogOnLeaving(
    leave: (how: 'back' | 'jump') => Promise<void> | undefined,
    how: 'back' | 'jump',
  ) {
    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Nickname' }),
      'Alice',
    );
    let leaving: Promise<void> | undefined;
    await act(async () => {
      leaving = leave(how);
      await Promise.resolve();
    });
    const dialog = await screen.findByRole('dialog', {
      name: 'Discard changes?',
    });
    const keep = async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await act(async () => {
        await leaving;
      });
    };
    return { dialog, keep };
  }

  it.each(['back', 'jump'] as const)(
    'says the passphrase is needed to save the answer before discarding it on going %s',
    async (how) => {
      const { onStepChange, leave } = await renderAlterForm({
        stages,
        variables,
      });

      const { dialog, keep } = await discardDialogOnLeaving(leave, how);

      expect(
        within(dialog).getByText(
          'Your answers have not been saved. Enter your passphrase, then try again.',
        ),
      ).toBeInTheDocument();
      expect(
        within(dialog).queryByText(/Do you want to discard your changes\?/),
      ).toBeNull();

      await keep();
      expect(onStepChange).not.toHaveBeenCalled();
      expect(screen.getByRole('textbox', { name: 'Nickname' })).toHaveValue(
        'Alice',
      );
    },
  );

  it.each(['back', 'jump'] as const)(
    'says the answer is invalid before discarding it on going %s once the passphrase is in force',
    async (how) => {
      const { leave } = await renderAlterForm({
        stages,
        variables,
        unlocked: true,
      });

      const { dialog, keep } = await discardDialogOnLeaving(leave, how);

      expect(
        within(dialog).getByText(/Do you want to discard your changes\?/),
      ).toBeInTheDocument();
      expect(within(dialog).queryByText(/Enter your passphrase/)).toBeNull();
      await keep();
    },
  );

  it('moves on with the answer left empty, which has nothing to compare', async () => {
    const { onStepChange, next } = await renderAlterForm({
      stages,
      variables,
    });

    expect(
      await screen.findByRole('textbox', { name: 'Nickname' }),
    ).toHaveValue('');
    await next();

    await waitFor(() => expect(onStepChange).toHaveBeenCalled());
    expect(
      screen.queryByText(/Enter your passphrase, then try again/),
    ).toBeNull();
  });

  it('asks for the passphrase before checking the answer, then checks it against the protected one', async () => {
    const { store, onStepChange, next } = await renderAlterForm({
      stages,
      variables,
    });
    const user = userEvent.setup();

    const nickname = await screen.findByRole('textbox', { name: 'Nickname' });
    await user.type(nickname, 'Alice');
    await next();

    expect(
      await screen.findByText(
        'Your answers have not been saved. Enter your passphrase, then try again.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Something went wrong.')).toBeNull();
    expect(onStepChange).not.toHaveBeenCalled();
    expect(store.getState().ui.showPassphrasePrompter).toBe(true);

    await act(() => unlockWith(store, 'pw'));
    await next();

    expect(
      await screen.findByText(/must be different from your earlier answer/i),
    ).toBeInTheDocument();
    expect(onStepChange).not.toHaveBeenCalled();

    await user.clear(nickname);
    await user.type(nickname, 'Ali');
    await next();

    await waitFor(() => expect(onStepChange).toHaveBeenCalled());
    expect(
      store.getState().session.network.nodes[0]?.[entityAttributesProperty][
        NICKNAME_VARIABLE
      ],
    ).toBe('Ali');
  });
});
