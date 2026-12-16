import { configureStore } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import Form from '@codaco/fresco-ui/form/Form';
import {
  asEntityAttributeReference,
  dynamicValueNameFor,
  fieldBlockMarkdown,
  type FormField,
  type Stage,
  type Variable,
} from '@codaco/protocol-validation';
import {
  type formOf,
  nodeTypeFixture,
} from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import { DecryptLockedAnswers } from '../../dynamicValues/DecryptLockedAnswers';
import { StageDynamicValues } from '../../dynamicValues/DynamicValueScope';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import {
  encryptionFor,
  unlockWith,
} from '../../interfaces/Anonymisation/__tests__/encryptionFixtures';
import { generateSecureAttributes } from '../../interfaces/Anonymisation/utils';
import type { AttributePatch } from '../../store/entityAttributePatch';
import protocol from '../../store/modules/protocol';
import session, { type SessionState } from '../../store/modules/session';
import ui from '../../store/modules/ui';
import useProtocolForm from '../useProtocolForm';

const NODE_TYPE = testTypeId('person');
const NAME = testVariableId('name');
const NOTE = testVariableId('note');
const SHOWS_NAME = testVariableId('shows name');
const OTHER_NAME = testVariableId('other name');
const OTHER_NOTE = testVariableId('other note');
const NAME_FIELD = testId('field name');
const NOTE_FIELD = testId('field note');
const SHOWS_NAME_FIELD = testId('field shows name');
const OTHER_NAME_FIELD = testId('field other name');
const OTHER_NOTE_FIELD = testId('field other note');
const HAS_NAME = testId('has name');
const NAME_SHOWN = testId('name shown');
const NODE_ID = 'node-1';
const PASSPHRASE = 'locked logic passphrase';

const variables: Record<string, Variable> = {
  [NAME]: { name: 'name', type: 'text', component: 'Text', encrypted: true },
  // Required, so a question that is checked and left empty would stop the
  // form from being submitted.
  [NOTE]: {
    name: 'note',
    type: 'text',
    component: 'Text',
    validation: { required: true },
  },
  // Answered to show the name's question (`NAME_SHOWN`).
  [SHOWS_NAME]: { name: 'shows_name', type: 'text', component: 'Text' },
  [OTHER_NAME]: {
    name: 'other_name',
    type: 'text',
    component: 'Text',
    validation: { differentFrom: asEntityAttributeReference(NAME) },
  },
  [OTHER_NOTE]: {
    name: 'other_note',
    type: 'text',
    component: 'Text',
    validation: { differentFrom: asEntityAttributeReference(NOTE) },
  },
};

const hasName = dynamicValueNameFor({
  kind: 'condition',
  conditionId: HAS_NAME,
});

/**
 * The name's question, then the note's, shown only if the person's name has
 * an answer (`met`) or only if it has none (`notMet`): logic that reads the
 * encrypted name, in the only way that the schema allows.
 */
const formShowingNote = (when: 'met' | 'notMet') =>
  ({
    content: {
      en: [
        fieldBlockMarkdown(NAME_FIELD),
        when === 'met'
          ? `{${hasName}, select, true {${fieldBlockMarkdown(NOTE_FIELD)}} other {}}`
          : `{${hasName}, select, false {${fieldBlockMarkdown(NOTE_FIELD)}} other {}}`,
      ].join('\n\n'),
    },
    fields: [
      {
        id: NAME_FIELD,
        variable: asEntityAttributeReference(NAME),
        prompt: { en: 'Name' },
      },
      {
        id: NOTE_FIELD,
        variable: asEntityAttributeReference(NOTE),
        prompt: { en: 'Note' },
      },
    ],
  }) as unknown as ReturnType<typeof formOf<FormField>>;

const namesShown = dynamicValueNameFor({
  kind: 'condition',
  conditionId: NAME_SHOWN,
});

const fieldOf = (id: string, variable: string, prompt: string) => ({
  id,
  variable: asEntityAttributeReference(variable),
  prompt: { en: prompt },
});

/**
 * The question that shows the name's, then the name's question, shown only
 * while that one is answered: logic that reads an answer in the clear, so it
 * is decided while the name is locked. Then a question whose rule names the
 * name.
 */
const formShowingName = () =>
  ({
    content: {
      en: [
        fieldBlockMarkdown(SHOWS_NAME_FIELD),
        `{${namesShown}, select, true {${fieldBlockMarkdown(NAME_FIELD)}} other {}}`,
        fieldBlockMarkdown(OTHER_NAME_FIELD),
      ].join('\n\n'),
    },
    fields: [
      fieldOf(SHOWS_NAME_FIELD, SHOWS_NAME, 'Shows name'),
      fieldOf(NAME_FIELD, NAME, 'Name'),
      fieldOf(OTHER_NAME_FIELD, OTHER_NAME, 'Other name'),
    ],
  }) as unknown as ReturnType<typeof formOf<FormField>>;

/**
 * `formShowingNote('met')`, then a question whose rule names the note: the
 * note is locked while it is shown, as the logic around it reads the locked
 * name.
 */
const formComparingNote = () => {
  const form = formShowingNote('met');
  return {
    content: {
      en: [form.content.en, fieldBlockMarkdown(OTHER_NOTE_FIELD)].join('\n\n'),
    },
    fields: [
      ...form.fields,
      fieldOf(OTHER_NOTE_FIELD, OTHER_NOTE, 'Other note'),
    ],
  } as unknown as ReturnType<typeof formOf<FormField>>;
};

const stageWith = (form: ReturnType<typeof formOf<FormField>>) =>
  ({
    id: 'stage',
    type: 'NameGenerator',
    label: { en: 'People' },
    subject: { entity: 'node', types: [NODE_TYPE] },
    form,
    prompts: [{ id: 'prompt', text: { en: 'Who?' } }],
    conditions: {
      // "Show if" the person's name has an answer: it reads the encrypted
      // name. A rule can ask nothing else of an encrypted answer.
      [HAS_NAME]: {
        about: 'node',
        join: 'AND',
        rules: [
          {
            type: 'node',
            id: testId('has name rule'),
            options: {
              type: NODE_TYPE,
              attribute: NAME,
              operator: 'EXISTS',
            },
          },
        ],
      },
      // "Show if" the question that shows the name has an answer.
      [NAME_SHOWN]: {
        about: 'node',
        join: 'AND',
        rules: [
          {
            type: 'node',
            id: testId('name shown rule'),
            options: {
              type: NODE_TYPE,
              attribute: SHOWS_NAME,
              operator: 'EXISTS',
            },
          },
        ],
      },
    },
  }) as unknown as Stage;

/**
 * The stored person, with their name encrypted and, unless `note` is null,
 * a note stored in the clear.
 */
async function storedPerson(
  name: string,
  note: string | null,
): Promise<NcNode> {
  const { encryptedAttributes, secureAttributes } =
    await generateSecureAttributes(
      { [NAME]: name },
      variables,
      (await encryptionFor(PASSPHRASE)).key,
      NODE_ID,
    );
  return {
    [entityPrimaryKeyProperty]: NODE_ID,
    type: NODE_TYPE,
    [entityAttributesProperty]: {
      ...encryptedAttributes,
      ...(note !== null && { [NOTE]: note }),
    },
    [entitySecureAttributesMeta]: secureAttributes,
  };
}

async function renderPersonForm({
  unlocked = false,
  note = 'Kept note',
  showNoteWhen = 'met',
  form = formShowingNote(showNoteWhen),
}: {
  unlocked?: boolean;
  note?: string | null;
  showNoteWhen?: 'met' | 'notMet';
  form?: ReturnType<typeof formOf<FormField>>;
} = {}) {
  const stage = stageWith(form);
  const name = 'Alice';
  const sessionState: SessionState = {
    id: 'session-1',
    startTime: '2026-01-01T00:00:00.000Z',
    finishTime: null,
    exportTime: null,
    lastUpdated: '2026-01-01T00:00:00.000Z',
    promptIndex: 0,
    network: {
      ego: {
        [entityPrimaryKeyProperty]: 'ego',
        [entityAttributesProperty]: {},
      },
      nodes: [await storedPerson(name, note)],
      edges: [],
    },
  };
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: sessionState,
      protocol: {
        id: 'p',
        hash: 'h',
        importedAt: '2026-01-01T00:00:00.000Z',
        assets: [],
        name: 'Locked logic protocol',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook: {
          node: {
            [NODE_TYPE]: {
              ...nodeTypeFixture({ name: 'person' }),
              variables,
            },
          },
          edge: {},
          ego: { variables: {} },
        },
        stages: [stage],
      } as never,
    },
    middleware: (getDefault) => getDefault({ serializableCheck: false }),
  });
  if (unlocked) await unlockWith(store, PASSPHRASE);

  const patches: AttributePatch[] = [];
  function PersonForm() {
    const { formContent, toAttributePatch, locked, passphraseNeeded } =
      useProtocolForm({
        form,
        currentEntityId: NODE_ID,
      });
    return (
      <Form
        aria-label="Person"
        onSubmit={(values) => {
          const result = toAttributePatch(values);
          if (result.success) patches.push(result.patch);
          return { success: true };
        }}
      >
        <output data-testid="locked">{JSON.stringify(locked)}</output>
        <output data-testid="passphrase-needed">
          {String(passphraseNeeded)}
        </output>
        {formContent}
      </Form>
    );
  }

  render(
    <TestProtocolLocalization>
      <Provider store={store}>
        <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
          <StageDynamicValues stage={stage}>
            <DecryptLockedAnswers>
              <PersonForm />
            </DecryptLockedAnswers>
          </StageDynamicValues>
        </CurrentStepProvider>
      </Provider>
    </TestProtocolLocalization>,
  );
  return {
    store,
    patches,
    submit: () =>
      fireEvent.submit(screen.getByRole('form', { name: 'Person' })),
  };
}

/** The note's question, which is marked when the note is required. */
const NOTE_LABEL = /^Note/;

const lockedAnswers = (): unknown =>
  JSON.parse(screen.getByTestId('locked').textContent ?? '{}');

describe('a form whose logic reads a locked answer', () => {
  // The form leaves a locked answer out, so it would read the name as
  // unanswered and hide the note, if it decided the logic.
  it('shows the question that the logic controls as a locked answer', async () => {
    await renderPersonForm();

    const name = screen.getByLabelText('Name');
    expect(name).toBeDisabled();
    expect(name).toHaveAttribute('type', 'password');
    const note = screen.getByLabelText(NOTE_LABEL);
    expect(note).toBeDisabled();
    expect(note).toHaveAttribute('type', 'password');
    // A stand-in for the stored answer, never the answer itself.
    expect(note).not.toHaveValue('Kept note');
    expect(note).not.toHaveValue('');
    expect(lockedAnswers()).toEqual({
      [NAME]: 'answered',
      [NOTE]: 'answered',
    });
  });

  it('keeps the stored answer to that question when the form is saved', async () => {
    const { patches, submit } = await renderPersonForm();

    submit();

    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]?.set).toEqual({});
    expect(patches[0]?.unset).not.toContain(NOTE);
    expect(patches[0]?.unset).not.toContain(NAME);
  });

  it('shows the question by its logic once the passphrase is entered', async () => {
    const { store } = await renderPersonForm();
    expect(screen.getByLabelText(NOTE_LABEL)).toBeDisabled();

    await act(() => unlockWith(store, PASSPHRASE));

    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: NOTE_LABEL })).toHaveValue(
        'Kept note',
      ),
    );
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Alice');
    expect(lockedAnswers()).toEqual({});
  });

  it('hides the question by its logic once the passphrase is entered, and clears its answer', async () => {
    // Shown only if the name has no answer.
    const { store, patches, submit } = await renderPersonForm({
      showNoteWhen: 'notMet',
    });
    expect(screen.getByLabelText(NOTE_LABEL)).toBeDisabled();

    await act(() => unlockWith(store, PASSPHRASE));

    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue(
        'Alice',
      ),
    );
    expect(screen.queryByLabelText(NOTE_LABEL)).toBeNull();

    submit();

    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]?.unset).toContain(NOTE);
  });

  it('decides the logic as ever when the passphrase is already in force', async () => {
    await renderPersonForm({ unlocked: true });

    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: NOTE_LABEL })).toHaveValue(
        'Kept note',
      ),
    );
    expect(lockedAnswers()).toEqual({});
  });

  it('does not require an empty question that the logic controls', async () => {
    // Shown only if the name has no answer. The form leaves the locked name
    // out, so the empty, required note would be shown and checked if the
    // logic were decided.
    const { patches, submit } = await renderPersonForm({
      note: null,
      showNoteWhen: 'notMet',
    });

    submit();

    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]).toEqual({ set: {}, unset: [] });
    const note = screen.getByLabelText(NOTE_LABEL);
    expect(note).toBeDisabled();
    expect(note).toHaveProperty('value', '');
    expect(lockedAnswers()).toEqual({
      [NAME]: 'answered',
      [NOTE]: 'unanswered',
    });
  });
});

describe('a rule naming a question that the form asks', () => {
  const PASSPHRASE_ERROR = /Enter your passphrase, then try again/;
  const DIFFERENT_ERROR = /must be different/;

  const passphraseNeeded = () =>
    screen.getByTestId('passphrase-needed').textContent;

  it('compares with no answer, and needs no passphrase, while logic hides that question, though its stored answer is locked', async () => {
    const { patches, submit } = await renderPersonForm({
      form: formShowingName(),
    });
    expect(screen.queryByLabelText('Name')).toBeNull();
    expect(lockedAnswers()).toEqual({ [NAME]: 'answered' });
    const other = screen.getByLabelText('Other name');
    fireEvent.change(other, { target: { value: 'Al' } });

    submit();

    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]?.set).toEqual({ [OTHER_NAME]: 'Al' });
    expect(other).not.toHaveAccessibleDescription(PASSPHRASE_ERROR);
    expect(passphraseNeeded()).toBe('false');
  });

  it('asks for the passphrase while that question is shown locked, and not once logic hides it again', async () => {
    const { patches, submit } = await renderPersonForm({
      form: formShowingName(),
    });
    const showsName = screen.getByLabelText('Shows name');
    fireEvent.change(showsName, { target: { value: 'yes' } });
    await waitFor(() => expect(screen.getByLabelText('Name')).toBeDisabled());
    const other = screen.getByLabelText('Other name');
    fireEvent.change(other, { target: { value: 'Al' } });

    submit();

    await waitFor(() =>
      expect(other).toHaveAccessibleDescription(PASSPHRASE_ERROR),
    );
    expect(patches).toHaveLength(0);
    expect(passphraseNeeded()).toBe('true');

    fireEvent.change(showsName, { target: { value: '' } });
    await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());

    submit();

    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]?.set).toEqual({ [OTHER_NAME]: 'Al' });
    expect(passphraseNeeded()).toBe('false');
  });

  it('compares with the stored answer to that question while it is shown locked', async () => {
    const { patches, submit } = await renderPersonForm({
      form: formComparingNote(),
    });
    expect(screen.getByLabelText(NOTE_LABEL)).toBeDisabled();
    const other = screen.getByLabelText('Other note');
    fireEvent.change(other, { target: { value: 'Kept note' } });

    submit();

    await waitFor(() =>
      expect(other).toHaveAccessibleDescription(DIFFERENT_ERROR),
    );
    expect(patches).toHaveLength(0);

    fireEvent.change(other, { target: { value: 'Another note' } });
    submit();

    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]?.set).toEqual({ [OTHER_NOTE]: 'Another note' });
  });
});
