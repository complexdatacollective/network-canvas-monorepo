import {
  fireEvent,
  render as renderUnwrapped,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { withSafeTypingIntoRichText } from '@codaco/fresco-ui/testing/withSafeTypingIntoRichText';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import type { ProtocolBuilderProtocolContext } from '../../../protocol-context.ts';
import { chooseSelectOption } from '../../../testing/chooseSelectOption.ts';
import {
  MINTED_ID,
  MINTED_OPTION_ID,
  stubbedOptionId,
} from '../../../testing/mintedId.ts';
import { richTextOf } from '../../../testing/text.ts';
import { codebookRefusalMessage } from '../../compoundFailureCopy.ts';
import type { CodebookWriteOutcome } from '../../writes.ts';
import VariableEditor, {
  type VariableEditorProps,
} from '../VariableEditor.tsx';

// Option rows take their ids from the function made for option ids.
vi.mock('@codaco/protocol-validation', async (importActual) => {
  const actual =
    await importActual<typeof import('@codaco/protocol-validation')>();
  let made = 0;
  return { ...actual, createOptionId: () => stubbedOptionId((made += 1)) };
});

const NEW_VARIABLE_ID = testVariableId('new-variable');
const PREFERENCE_ID = testVariableId('preference');
const GENDER_ID = testVariableId('gender');
const COMMENT_ID = testVariableId('comment');
const BIRTHDAY_ID = testVariableId('birthday');
const SECRET_ID = testVariableId('secret');
const SECOND_VARIABLE_ID = testVariableId('second-variable');
const SUBJECT_ID = testVariableId('subject');
const MET_ID = testVariableId('met');
const CLOSENESS_ID = testVariableId('closeness');
const FLAGGED_ID = testVariableId('flagged');

const PERSON = testTypeId('person');
const AGE = testVariableId('age');

const ENGLISH = { defaultLocale: 'en', locales: ['en'] };

/** Every editor here edits a protocol written in English. */
function InEnglishProtocol({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <ProtocolLocalizationProvider localization={ENGLISH}>
      {/* The options list asks before it removes an option. */}
      <DialogProvider>{children}</DialogProvider>
    </ProtocolLocalizationProvider>
  );
}

const render = (ui: ReactElement) =>
  renderUnwrapped(ui, { wrapper: InEnglishProtocol });

const SUBJECT = { entity: 'node', type: PERSON } as const;
const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON });
const EMPTY_CONTEXT: ProtocolBuilderProtocolContext = {
  codebook: { node: {}, edge: {} },
  assets: {},
  orderedStages: [],
  issues: [],
  localization: ENGLISH,
};
/**
 * The package's own words for a refused save.
 *
 * Written out here rather than imported: the point of the copy is that it is
 * NOT the message the host sent, and a test that read the same table as the
 * component would still pass if that table were replaced by a passthrough.
 */
const REFUSED = {
  heldByNobodyNamed:
    'A section needed for this change is currently being edited.',
  heldBy: (who: string) =>
    `${who} is currently editing a section needed for this change.`,
  threw:
    'This change could not be saved, and nothing was altered. Wait a moment and try again.',
} as const;

const TOO_FEW_OPTIONS =
  'Requires a minimum of two options. If you need fewer options, consider using a boolean attribute.';

/** What a host says. None of it reaches the researcher. */
const HOST_WORDS = `Expected object, received undefined at codebook.node.${PERSON}`;

/**
 * The one thing a thrown refusal says that a researcher can act on.
 *
 * `codebookEditing.duplicateVariableName`, written out here for the reason
 * `REFUSED` is: read from the descriptor it would still pass if the editor
 * stopped decoding it and showed the raw encoded payload instead.
 */
const DUPLICATE_NAME = 'Attribute with name "Age" already exists';

/**
 * What a surface that refused the draft itself says, in the shape
 * `findDraftContradictions` writes. This one DOES reach the researcher.
 */
const CONTRADICTION =
  '“Minimum selected” requires 3 answers, but this attribute has only 2 options to choose from.';

const APPLIED: CodebookWriteOutcome = {
  status: 'applied',
  sectionId: PERSON_SECTION,
};

type SubmitDocument = (
  document: SectionDoc,
  ownedProperties?: readonly string[],
) => Promise<CodebookWriteOutcome>;

const submitting = (
  outcome: CodebookWriteOutcome = APPLIED,
): ReturnType<typeof vi.fn<SubmitDocument>> =>
  vi.fn<SubmitDocument>(async () => outcome);

function personDocument(
  variables: Readonly<Record<string, unknown>> = {},
): SectionDoc {
  return withDefaultNodeLabel({
    name: 'Person',
    color: 'node-color-seq-1',
    shape: { default: 'circle' },
    variables,
  });
}

/** The attribute map of the section document a save handed over. */
function submittedVariables(
  submit: ReturnType<typeof vi.fn<SubmitDocument>>,
  call = 0,
): Record<string, unknown> {
  const document = submit.mock.calls[call]?.[0];
  if (document === undefined) throw new Error('missing submitted document');
  if (!isRecord(document.variables)) {
    throw new Error('expected the submitted variables map');
  }
  return document.variables;
}

/** One row of the options list, counted from one, while it is closed. */
function optionRow(position: number): HTMLElement {
  const row = screen
    .getByRole('button', { name: `Edit option ${position}` })
    .closest<HTMLElement>('li');
  if (row === null) throw new Error(`option ${position} is in no list`);
  return row;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Every polite or assertive region this element sits inside, itself included.
 *
 * Counted rather than asserted about globally: the editor mounts one live
 * region per field by design (`FieldErrors` does, so an error that arrives
 * later is announced at all), and what must never happen is that one
 * announcement is inside another.
 */
function liveRegionsAround(element: HTMLElement): Element[] {
  const isLive = (node: Element) =>
    node.getAttribute('aria-live') !== null ||
    node.getAttribute('role') === 'status' ||
    node.getAttribute('role') === 'alert';
  const regions: Element[] = [];
  for (
    let node: Element | null = element;
    node !== null;
    node = node.parentElement
  ) {
    if (isLive(node)) regions.push(node);
  }
  return regions;
}

function createProps(
  overrides: Partial<Extract<VariableEditorProps, { mode: 'create' }>> = {},
): Extract<VariableEditorProps, { mode: 'create' }> {
  return {
    openId: 'open-1',
    mode: 'create',
    subject: SUBJECT,
    authoritativeDocument: personDocument(),
    variableId: NEW_VARIABLE_ID,
    initialDraft: { name: '', type: 'text' },
    protocolContext: EMPTY_CONTEXT,
    onSubmitDocument: async () => APPLIED,
    onComplete: () => undefined,
    ...overrides,
  };
}

describe('VariableEditor', () => {
  it('creates a categorical variable and returns its stable record id', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const onComplete = vi.fn();

    render(
      <VariableEditor
        {...createProps({
          initialDraft: { name: '', type: 'categorical', options: [] },
          onSubmitDocument,
          onComplete,
        })}
      />,
    );

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    expect(name).toHaveFocus();
    await user.type(name, 'preference');
    // Adding the second option closes the first, which is complete.
    await user.click(screen.getByRole('button', { name: 'Create new option' }));
    await user.type(screen.getByRole('textbox', { name: 'Label' }), 'Yes');
    await user.type(screen.getByRole('textbox', { name: 'Value' }), 'yes');
    await user.click(screen.getByRole('button', { name: 'Create new option' }));
    await user.type(screen.getByRole('textbox', { name: 'Label' }), 'No');
    await user.type(screen.getByRole('textbox', { name: 'Value' }), 'no');
    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(submittedVariables(onSubmitDocument)[NEW_VARIABLE_ID]).toEqual({
      name: 'preference',
      type: 'categorical',
      options: [
        {
          id: MINTED_OPTION_ID,
          label: { en: 'Yes' },
          value: 'yes',
        },
        {
          id: MINTED_OPTION_ID,
          label: { en: 'No' },
          value: 'no',
        },
      ],
    });
    // The name as well as the id: a caller that can no longer use what was
    // created has to be able to say which attribute it was, and the id is a
    // record key the researcher has never seen.
    expect(onComplete).toHaveBeenCalledWith(NEW_VARIABLE_ID, 'preference');
  });

  it('preserves host-supplied properties when creating a new variable', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();

    render(
      <VariableEditor
        {...createProps({
          initialDraft: {
            name: 'comment',
            type: 'text',
            component: 'TextArea',
            validation: { required: true, minLength: 2 },
          },
          onSubmitDocument,
        })}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(submittedVariables(onSubmitDocument)[NEW_VARIABLE_ID]).toEqual({
      name: 'comment',
      type: 'text',
      component: 'TextArea',
      validation: { required: true, minLength: 2 },
    });
  });

  it('updates an existing variable without losing its options', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const existing = {
      name: 'preference',
      type: 'categorical',
      options: [
        { id: testId('option/preference/1'), label: { en: 'Low' }, value: 1 },
        { id: testId('option/preference/2'), label: { en: 'High' }, value: 2 },
      ],
    } as const;
    const authoritativeDocument = personDocument({ [PREFERENCE_ID]: existing });
    const onSubmitDocument = submitting();

    render(
      <VariableEditor
        openId="edit-1"
        mode="update"
        codebook={{}}
        subject={SUBJECT}
        authoritativeDocument={authoritativeDocument}
        variableId={PREFERENCE_ID}
        initialDraft={existing}
        onSubmitDocument={onSubmitDocument}
        onComplete={() => undefined}
      />,
    );

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'ranking');
    await user.selectOptions(
      screen.getByRole('combobox', { name: /attribute type/i }),
      'ordinal',
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(submittedVariables(onSubmitDocument)[PREFERENCE_ID]).toEqual({
      name: 'ranking',
      type: 'ordinal',
      options: existing.options,
    });
  });

  /**
   * Some stages manage the options of an attribute they bind, because they
   * decide what each option means. From anywhere but such a stage the options
   * are shown, naming the stage, and a save of the rest of the attribute
   * leaves them exactly as they are.
   */
  describe('options a stage manages', () => {
    const MANAGED = {
      name: 'gender',
      type: 'categorical',
      options: [
        {
          id: testId('option/gender/woman'),
          label: { en: 'Woman' },
          value: 'woman',
        },
        { id: testId('option/gender/man'), label: { en: 'Man' }, value: 'man' },
      ],
    } as const;

    const openManaged = (
      onSubmitDocument: ReturnType<typeof vi.fn<SubmitDocument>>,
      managedByStages: readonly string[] | null,
    ) =>
      render(
        <VariableEditor
          openId="managed"
          mode="update"
          codebook={{}}
          subject={SUBJECT}
          authoritativeDocument={personDocument({ [GENDER_ID]: MANAGED })}
          variableId={GENDER_ID}
          initialDraft={MANAGED}
          managedByStages={managedByStages}
          onSubmitDocument={onSubmitDocument}
          onComplete={() => undefined}
        />,
      );

    it('shows them read-only under a note naming the stage', () => {
      openManaged(submitting(), ['Family Pedigree']);

      const table = screen.getByRole('table', {
        name: 'These options are managed by the "Family Pedigree" stage, which decides the kinship words each one takes. Edit them there.',
      });
      expect(within(table).getByText('Woman')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Create new option' }),
      ).toBeNull();
      expect(screen.queryByRole('textbox', { name: 'Label' })).toBeNull();
    });

    it('names every stage that manages them', () => {
      openManaged(submitting(), ['Family', 'Household']);

      expect(
        screen.getByRole('table', {
          name: 'These options are managed by the stages "Family" and "Household", which decide the kinship words each one takes. Edit them in any of those stages.',
        }),
      ).toBeInTheDocument();
    });

    it('leaves the options out of what a save writes', async () => {
      const user = userEvent.setup();
      const onSubmitDocument = submitting();
      openManaged(onSubmitDocument, ['Family Pedigree']);

      const name = screen.getByRole('textbox', { name: /attribute name/i });
      await user.clear(name);
      await user.type(name, 'gender_identity');
      await user.click(screen.getByRole('button', { name: 'Save attribute' }));

      await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
      // The options the host held are carried through untouched: the save
      // asked for the name alone, so `options` is not among the properties it
      // owns.
      expect(onSubmitDocument.mock.calls[0]?.[1]).not.toContain('options');
      expect(submittedVariables(onSubmitDocument)[GENDER_ID]).toEqual({
        ...MANAGED,
        name: 'gender_identity',
      });
    });

    it('edits them as usual when no stage manages them', () => {
      openManaged(submitting(), null);

      expect(
        screen.getByRole('button', { name: 'Create new option' }),
      ).toBeEnabled();
    });
  });

  /**
   * A host may add a choice of its own to every option row: held by the
   * editor beside the options, never written to the codebook, and handed back
   * one entry per saved option.
   */
  describe('a host’s choice on every option row', () => {
    const GENDER = {
      name: 'gender',
      type: 'categorical',
      options: [
        {
          id: testId('option/gender/woman'),
          label: { en: 'Woman' },
          value: 'woman',
        },
        { id: testId('option/gender/man'), label: { en: 'Man' }, value: 'man' },
      ],
    } as const;
    const ROW_CHOICE = {
      label: 'Words',
      choices: [
        { value: 'feminine', label: 'Feminine' },
        { value: 'masculine', label: 'Masculine' },
        { value: 'neutral', label: 'Neutral' },
      ],
      initialValue: (option: Readonly<{ value: string | number }>) =>
        option.value === 'woman' ? 'feminine' : 'masculine',
      addedValue: 'neutral',
    };

    const openWithChoice = (
      onSubmitDocument: ReturnType<typeof vi.fn<SubmitDocument>>,
      onComplete: (...args: unknown[]) => void,
      managedByStages: readonly string[] | null = null,
    ) =>
      render(
        <VariableEditor
          openId="row-choice"
          mode="update"
          codebook={{}}
          subject={SUBJECT}
          authoritativeDocument={personDocument({ [GENDER_ID]: GENDER })}
          variableId={GENDER_ID}
          initialDraft={GENDER}
          managedByStages={managedByStages}
          optionRowChoice={ROW_CHOICE}
          typeFixed
          onSubmitDocument={onSubmitDocument}
          onComplete={onComplete}
        />,
      );

    it('shows a fixed type read-only, and each row says and opens on the host’s choice', async () => {
      const user = userEvent.setup();
      openWithChoice(submitting(), vi.fn());

      const type = screen.getByRole('textbox', { name: 'Attribute type' });
      expect(type).toHaveAttribute('readonly');
      expect(type).toHaveValue('Categorical');
      expect(
        screen.queryByRole('combobox', { name: 'Attribute type' }),
      ).toBeNull();
      expect(optionRow(1)).toHaveTextContent('Feminine');
      expect(optionRow(2)).toHaveTextContent('Masculine');
      await user.click(screen.getByRole('button', { name: 'Edit option 1' }));
      expect(screen.getByRole('combobox', { name: 'Words' })).toHaveTextContent(
        'Feminine',
      );
    });

    it('keeps each choice with its option when the options are put in another order', async () => {
      const user = userEvent.setup();
      const onComplete = vi.fn();
      openWithChoice(submitting(), onComplete);

      screen.getByRole('button', { name: 'Reorder option 1 of 2' }).focus();
      await user.keyboard('{ArrowDown}');

      await waitFor(() => expect(optionRow(1)).toHaveTextContent('Man'));
      expect(optionRow(1)).toHaveTextContent('Masculine');
      expect(optionRow(2)).toHaveTextContent('Feminine');
      await user.click(screen.getByRole('button', { name: 'Save attribute' }));
      await waitFor(() =>
        expect(onComplete).toHaveBeenCalledWith(GENDER_ID, 'gender', [
          { value: 'man', choice: 'masculine' },
          { value: 'woman', choice: 'feminine' },
        ]),
      );
    });

    it('puts the choice back when editing the option is cancelled', async () => {
      const user = userEvent.setup();
      openWithChoice(submitting(), vi.fn());

      await user.click(screen.getByRole('button', { name: 'Edit option 2' }));
      await chooseSelectOption(
        user,
        screen.getByRole('combobox', { name: 'Words' }),
        'Neutral',
      );
      expect(
        screen.getByRole('button', { name: 'Save attribute' }),
      ).toBeEnabled();
      await user.click(
        screen.getByRole('button', { name: 'Cancel editing option' }),
      );

      expect(optionRow(2)).toHaveTextContent('Masculine');
      expect(
        screen.getByRole('button', { name: 'Save attribute' }),
      ).toBeDisabled();
    });

    it('hands back a changed choice with no codebook write when the options are unchanged', async () => {
      const user = userEvent.setup();
      const onSubmitDocument = submitting();
      const onComplete = vi.fn();
      openWithChoice(onSubmitDocument, onComplete);

      const save = screen.getByRole('button', { name: 'Save attribute' });
      expect(save).toBeDisabled();
      await user.click(screen.getByRole('button', { name: 'Edit option 2' }));
      await chooseSelectOption(
        user,
        screen.getByRole('combobox', { name: 'Words' }),
        'Neutral',
      );
      expect(save).toBeEnabled();
      await user.click(save);

      expect(onSubmitDocument).not.toHaveBeenCalled();
      expect(onComplete).toHaveBeenCalledWith(GENDER_ID, 'gender', [
        { value: 'woman', choice: 'feminine' },
        { value: 'man', choice: 'neutral' },
      ]);
    });

    it('starts an added row on the added value, drops a removed one, and writes none of it to the codebook', async () => {
      const user = userEvent.setup();
      const onSubmitDocument = submitting();
      const onComplete = vi.fn();
      openWithChoice(onSubmitDocument, onComplete);

      await user.click(screen.getByRole('button', { name: 'Remove option 1' }));
      await user.click(
        await screen.findByRole('button', { name: 'Delete option' }),
      );
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await user.click(
        screen.getByRole('button', { name: 'Create new option' }),
      );
      expect(screen.getByRole('combobox', { name: 'Words' })).toHaveTextContent(
        'Neutral',
      );
      await user.type(
        screen.getByRole('textbox', { name: 'Label' }),
        'Agender',
      );
      await user.type(
        screen.getByRole('textbox', { name: 'Value' }),
        'agender',
      );
      await user.click(screen.getByRole('button', { name: 'Save attribute' }));

      await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
      expect(submittedVariables(onSubmitDocument)[GENDER_ID]).toEqual({
        ...GENDER,
        options: [
          {
            id: testId('option/gender/man'),
            label: { en: 'Man' },
            value: 'man',
          },
          {
            // A row added in the editor is given a new id.
            id: MINTED_ID,
            label: { en: 'Agender' },
            value: 'agender',
          },
        ],
      });
      expect(onComplete).toHaveBeenCalledWith(GENDER_ID, 'gender', [
        { value: 'man', choice: 'masculine' },
        { value: 'agender', choice: 'neutral' },
      ]);
    });

    it('offers no choice on options a stage it was not opened from manages', () => {
      openWithChoice(submitting(), vi.fn(), ['Family Pedigree']);

      expect(screen.getByRole('cell', { name: 'Woman' })).toBeVisible();
      expect(screen.queryByText('Feminine')).toBeNull();
      expect(screen.queryByRole('button', { name: /^Edit option/ })).toBeNull();
    });
  });

  it('refuses a save with an option that is open and incomplete, and says why on the option and the list', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    render(
      <VariableEditor
        {...createProps({
          initialDraft: {
            name: 'preference',
            type: 'categorical',
            options: [
              {
                id: testId('option/preference/yes'),
                label: { en: 'Yes' },
                value: 'yes',
              },
            ],
          },
          onSubmitDocument,
        })}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Create new option' }));
    await user.type(screen.getByRole('textbox', { name: 'Label' }), 'No');
    expect(
      screen.queryByTestId('variable-options[1].value-field-error'),
    ).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    expect(
      await screen.findByTestId('variable-options[1].value-field-error'),
    ).toHaveTextContent('Required');
    expect(
      screen.getByRole('list', { name: 'Options' }),
    ).toHaveAccessibleDescription(
      'Every option needs both a label and a value.',
    );
    // To the field that has to be filled in, not to the top of the list.
    expect(screen.getByRole('textbox', { name: 'Value' })).toHaveFocus();
    expect(onSubmitDocument).not.toHaveBeenCalled();
  });

  it('disables and guards an unchanged update whose seed omits unowned fields', () => {
    const existing = {
      name: 'comment',
      type: 'text',
      component: 'TextArea',
      validation: { required: true, minLength: 2 },
    } as const;
    const partialSeed = { name: existing.name, type: existing.type } as const;
    const onSubmitDocument = submitting();
    const { container } = render(
      <VariableEditor
        openId="edit-unchanged"
        mode="update"
        codebook={{}}
        subject={SUBJECT}
        authoritativeDocument={personDocument({ [COMMENT_ID]: existing })}
        variableId={COMMENT_ID}
        initialDraft={partialSeed}
        onSubmitDocument={onSubmitDocument}
        onComplete={() => undefined}
      />,
    );

    const form = container.querySelector('form');
    if (form === null) throw new Error('expected variable editor form');
    fireEvent.submit(form);

    expect(onSubmitDocument).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'Save attribute' }),
    ).toBeDisabled();
  });

  it('migrates compatible validation and clears incompatible metadata on a type change', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const existing = {
      name: 'birthday',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'year', min: '1900' },
      validation: { required: true, lessThanVariable: 'retirement' },
    } as const;
    const onSubmitDocument = submitting();

    render(
      <VariableEditor
        openId="edit-type-change"
        mode="update"
        codebook={{}}
        subject={SUBJECT}
        authoritativeDocument={personDocument({ [BIRTHDAY_ID]: existing })}
        variableId={BIRTHDAY_ID}
        initialDraft={existing}
        onSubmitDocument={onSubmitDocument}
        onComplete={() => undefined}
      />,
    );

    await user.selectOptions(
      screen.getByRole('combobox', { name: /attribute type/i }),
      'text',
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(submittedVariables(onSubmitDocument)[BIRTHDAY_ID]).toEqual({
      name: 'birthday',
      type: 'text',
      validation: { required: true },
    });
  });

  it('clears text-only encryption when changing to a non-text type', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const existing = {
      name: 'secret',
      type: 'text',
      encrypted: true,
      component: 'TextArea',
      validation: { required: true, minLength: 3 },
    } as const;
    const onSubmitDocument = submitting();

    render(
      <VariableEditor
        openId="edit-encrypted-type-change"
        mode="update"
        codebook={{}}
        subject={SUBJECT}
        authoritativeDocument={personDocument({ [SECRET_ID]: existing })}
        variableId={SECRET_ID}
        initialDraft={existing}
        onSubmitDocument={onSubmitDocument}
        onComplete={() => undefined}
      />,
    );

    await user.selectOptions(
      screen.getByRole('combobox', { name: /attribute type/i }),
      'number',
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(submittedVariables(onSubmitDocument)[SECRET_ID]).toEqual({
      name: 'secret',
      type: 'number',
      validation: { required: true },
    });
  });

  it('applies owned fields onto the latest authoritative variable without clobbering remote properties', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const initialVariable = {
      name: 'comment',
      type: 'text',
      component: 'Text',
      validation: { required: true },
    } as const;
    const remoteVariable = {
      ...initialVariable,
      component: 'TextArea',
      validation: { required: true, minLength: 2 },
    } as const;
    const onSubmitDocument = submitting();
    const onComplete = vi.fn();
    const common = {
      openId: 'edit-live-remote',
      mode: 'update' as const,
      codebook: {},
      subject: SUBJECT,
      variableId: COMMENT_ID,
      onSubmitDocument,
      onComplete,
    };
    const { rerender } = render(
      <VariableEditor
        {...common}
        authoritativeDocument={personDocument({
          [COMMENT_ID]: initialVariable,
        })}
        initialDraft={initialVariable}
      />,
    );

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'localComment');
    const remoteDocument = personDocument({ [COMMENT_ID]: remoteVariable });
    rerender(
      <VariableEditor
        {...common}
        authoritativeDocument={remoteDocument}
        initialDraft={initialVariable}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(submittedVariables(onSubmitDocument)[COMMENT_ID]).toEqual({
      name: 'localComment',
      type: 'text',
      component: 'TextArea',
      validation: { required: true, minLength: 2 },
    });
    // The whole section, so a variable the researcher never opened travels
    // with it rather than being dropped by a save that only named one.
    expect(onSubmitDocument.mock.calls[0]?.[0]).toMatchObject({
      name: remoteDocument.name,
    });
    expect(onComplete).toHaveBeenCalledOnce();
  });

  it('shows and persists interface-owned options without editable controls', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const lockedOptions = [
      { label: { en: 'Woman' }, value: 'woman' },
      { label: { en: 'Man' }, value: 'man' },
    ] as const;
    const onSubmitDocument = submitting();

    render(
      <VariableEditor
        {...createProps({
          initialDraft: {
            name: 'sex',
            type: 'categorical',
          },
          lockedOptions,
          onSubmitDocument,
        })}
      />,
    );

    expect(
      screen.getByRole('table', {
        name: /set by the interface that uses this attribute/i,
      }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Create new option' }),
    ).toBeNull();
    expect(
      screen.getByRole('combobox', { name: /attribute type/i }),
    ).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(submittedVariables(onSubmitDocument)[NEW_VARIABLE_ID]).toEqual({
      name: 'sex',
      type: 'categorical',
      // Each option of the set is given a new id: the attribute's options are
      // its own.
      options: lockedOptions.map((option) => ({
        id: MINTED_OPTION_ID,
        ...option,
      })),
      readOnly: true,
    });
  });

  it('exposes a fully read-only surface without live-looking actions', () => {
    const onSubmitDocument = submitting();
    render(
      <VariableEditor
        {...createProps({
          initialDraft: {
            name: 'preference',
            type: 'categorical',
            options: [
              {
                id: testId('option/preference/yes'),
                label: { en: 'Yes' },
                value: 'yes',
              },
              {
                id: testId('option/preference/no'),
                label: { en: 'No' },
                value: 'no',
              },
            ],
          },
          readOnly: true,
          onSubmitDocument,
        })}
      />,
    );

    expect(
      screen.getByRole('textbox', { name: /attribute name/i }),
    ).toHaveAttribute('readonly');
    expect(
      screen.getByRole('combobox', { name: /attribute type/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Create new option' }),
    ).toBeDisabled();
    const create = screen.getByRole('button', { name: 'Create attribute' });
    expect(create).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(create);
    expect(onSubmitDocument).not.toHaveBeenCalled();
  });

  it('keeps a null options draft open when local validation rejects it', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const onComplete = vi.fn();

    render(
      <VariableEditor
        {...createProps({
          initialDraft: {
            name: 'choice',
            type: 'categorical',
            options: null,
          },
          onSubmitDocument,
          onComplete,
        })}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(TOO_FEW_OPTIONS);
    expect(alert).not.toHaveTextContent(REFUSED.threw);
    expect(alert).not.toHaveTextContent('the variable draft is invalid');
    const options = screen.getByRole('region', { name: 'Options' });
    expect(
      within(options).getByRole('list', { name: 'Options' }),
    ).toHaveAccessibleDescription(TOO_FEW_OPTIONS);
    // An empty list has nothing in it to go to but the way to add to it.
    expect(
      within(options).getByRole('button', { name: 'Create new option' }),
    ).toHaveFocus();
    expect(
      screen.getByRole('textbox', { name: /attribute name/i }),
    ).toHaveValue('choice');
    expect(onSubmitDocument).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
  });

  /**
   * The name that collided, said where the researcher can change it.
   *
   * `DuplicateVariableNameError` crosses a string-only contract as an
   * `Error.message`, which is why `editing.ts` encodes it with
   * `createMessageError` rather than writing a sentence — the promise being
   * that it is decoded where it is rendered. A reading that answered every
   * throw with the generic "wait a moment and try again" would send the
   * researcher to retry a save that cannot succeed until they rename the
   * attribute, and would never tell them which name they collided with.
   */
  it('names the attribute a duplicate name collides with, and says so at the field', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();

    render(
      <VariableEditor
        {...createProps({
          authoritativeDocument: personDocument({
            [AGE]: { name: 'Age', type: 'number' },
          }),
          initialDraft: { name: 'Age', type: 'text' },
          onSubmitDocument,
        })}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(DUPLICATE_NAME);
    expect(alert).not.toHaveTextContent(REFUSED.threw);
    // And again under the field holding the name that has to change, because
    // the alert is at the top of a form the researcher has to scroll.
    expect(screen.getByTestId('variable-name-field-error')).toHaveTextContent(
      DUPLICATE_NAME,
    );
    expect(onSubmitDocument).not.toHaveBeenCalled();
  });

  it('says at the field that a new attribute takes the name of a layout', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();

    render(
      <VariableEditor
        {...createProps({
          initialDraft: { name: 'seating', type: 'text' },
          protocolContext: {
            ...EMPTY_CONTEXT,
            codebook: {
              ...EMPTY_CONTEXT.codebook,
              layouts: {
                [testVariableId('seating layout')]: { name: 'seating' },
              },
            },
          },
          onSubmitDocument,
        })}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    const refusal = 'The codebook already has a layout called "seating"';
    expect(await screen.findByRole('alert')).toHaveTextContent(refusal);
    expect(screen.getByTestId('variable-name-field-error')).toHaveTextContent(
      refusal,
    );
    expect(onSubmitDocument).not.toHaveBeenCalled();
  });

  it('says at the field that a renamed attribute takes the name of a layout', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const existing = { name: 'age', type: 'number' } as const;

    render(
      <VariableEditor
        openId="rename-onto-layout"
        mode="update"
        codebook={{
          layouts: { [testVariableId('seating layout')]: { name: 'seating' } },
        }}
        subject={SUBJECT}
        authoritativeDocument={personDocument({ [AGE]: existing })}
        variableId={AGE}
        initialDraft={existing}
        onSubmitDocument={onSubmitDocument}
        onComplete={() => undefined}
      />,
    );

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'Seating');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    const refusal = 'The codebook already has a layout called "Seating"';
    expect(await screen.findByRole('alert')).toHaveTextContent(refusal);
    expect(screen.getByTestId('variable-name-field-error')).toHaveTextContent(
      refusal,
    );
    expect(onSubmitDocument).not.toHaveBeenCalled();
  });

  /**
   * A write that threw still has to read as a refusal.
   *
   * `useCodebookSectionWrite` promises to ANSWER, but a host is external code
   * and a call site is free to hand this editor a promise that rejects. A
   * rejection escaping the submit handler would lose the whole editor and the
   * unsaved draft it was holding rather than telling the researcher the save
   * was refused.
   */
  it('refuses rather than throwing when the write rejects', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());

    render(
      <VariableEditor
        {...createProps({
          initialDraft: { name: 'quota', type: 'text' },
          onSubmitDocument: () => Promise.reject(new Error(HOST_WORDS)),
        })}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(REFUSED.threw);
    expect(alert).not.toHaveTextContent(HOST_WORDS);
    expect(
      screen.getByRole('textbox', { name: /attribute name/i }),
    ).toHaveValue('quota');
  });

  /**
   * A refusal already written for the researcher, shown in the words it
   * arrived in.
   *
   * A contradiction — an attribute whose committed rules could not be
   * satisfied by the options it is being left with — names the rule and the
   * values that cannot both hold, which is more than the package's copy for a
   * save that did not happen could say about it. Replacing it would tell the
   * researcher to wait and try a save that cannot succeed until they change
   * something.
   */
  it('reports a refusal the write wrote for the researcher', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onComplete = vi.fn();

    render(
      <VariableEditor
        {...createProps({
          initialDraft: { name: '', type: 'text' },
          onSubmitDocument: async () => ({
            status: 'refused',
            message: CONTRADICTION,
            refusal: { kind: 'unexplained' },
          }),
          onComplete,
        })}
      />,
    );

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.type(name, 'preserved');
    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(CONTRADICTION);
    expect(alert).not.toHaveTextContent(REFUSED.threw);
    // Refused either way: the draft stays put and the editor stays open.
    expect(name).toHaveValue('preserved');
    expect(onComplete).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'Create attribute' }),
    ).toBeEnabled();
  });

  it('preserves the draft after a refused save', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting({
      status: 'refused',
      message: codebookRefusalMessage({
        kind: 'held',
        holders: ['Another researcher'],
      }),
      refusal: { kind: 'held', holders: ['Another researcher'] },
    });

    render(
      <VariableEditor
        {...createProps({
          initialDraft: { name: '', type: 'text' },
          onSubmitDocument,
        })}
      />,
    );

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.type(name, 'preserved');
    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    // A notice rather than an alert: a section somebody else is holding is not
    // a fault, and the change lands once they are finished.
    const report = await screen.findByRole('status');
    expect(report).toHaveTextContent(REFUSED.heldBy('Another researcher'));
    // Never the host's own words, never an internal section address, and never
    // the envelope the refusal travelled in: a researcher is told what happened
    // to their change, not where.
    expect(report).not.toHaveTextContent(HOST_WORDS);
    expect(report).not.toHaveTextContent(PERSON_SECTION);
    expect(report).not.toHaveTextContent('@codaco/app-i18n/error/v1');
    expect(name).toHaveValue('preserved');
    expect(report).toHaveFocus();
    expect(
      screen.getByRole('button', { name: 'Create attribute' }),
    ).toBeEnabled();
  });

  it('starts a fresh draft when a rapid reopen changes openId', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const { rerender } = render(
      <VariableEditor
        {...createProps({
          openId: 'first-open',
          initialDraft: {
            name: 'first',
            type: 'categorical',
            options: [
              {
                id: testId('option/first/old-1'),
                label: { en: 'Old one' },
                value: 'old-1',
              },
              {
                id: testId('option/first/old-2'),
                label: { en: 'Old two' },
                value: 'old-2',
              },
            ],
          },
        })}
      />,
    );
    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'parked value');

    rerender(
      <VariableEditor
        {...createProps({
          openId: 'second-open',
          variableId: SECOND_VARIABLE_ID,
          initialDraft: {
            name: 'fresh',
            type: 'boolean',
          },
        })}
      />,
    );

    expect(
      screen.getByRole('textbox', { name: /attribute name/i }),
    ).toHaveValue('fresh');
    expect(
      screen.getByRole('combobox', { name: /attribute type/i }),
    ).toHaveValue('boolean');
    expect(screen.queryByText('parked value')).toBeNull();
    expect(screen.queryByText('Old one')).toBeNull();
    expect(screen.queryByRole('group', { name: /allowed values/i })).toBeNull();
  });
});

/**
 * The settings an input control takes, which are the researcher's to author.
 *
 * A date field with no bounds asks the participant for any date in history; a
 * scale with no end labels is a line with nothing at either end of it. Both
 * belong to the codebook variable rather than to the field that renders it —
 * one attribute is collected the same way wherever it is asked for — and until
 * now nothing in this package could write them at all: `parameters` was
 * preserved through every save and rendered by nothing.
 */
describe('the settings the chosen input control takes', () => {
  /**
   * A date picker's earliest or latest date box, under its rule in the
   * Validation fieldset: switched on first when it holds no date, because the
   * box takes nothing while its rule is off.
   */
  const boundInput = async (
    user: ReturnType<typeof userEvent.setup>,
    label: 'Earliest date' | 'Latest date',
  ): Promise<HTMLInputElement> => {
    const rule = screen.getByRole('checkbox', { name: label });
    if (rule.getAttribute('aria-checked') !== 'true') await user.click(rule);
    const key = label === 'Earliest date' ? 'earliestDate' : 'latestDate';
    const box = document.querySelector<HTMLInputElement>(
      `input[name="validation-value-${key}"]`,
    );
    if (box === null) throw new Error(`no ${label} box`);
    return box;
  };

  const parameterProps = (
    variable: Readonly<Record<string, unknown>>,
    onSubmitDocument: VariableEditorProps['onSubmitDocument'],
  ): Extract<VariableEditorProps, { mode: 'update' }> => ({
    openId: 'parameters-open',
    mode: 'update',
    codebook: {},
    subject: SUBJECT,
    authoritativeDocument: personDocument({ [SUBJECT_ID]: variable }),
    variableId: SUBJECT_ID,
    initialDraft: variable,
    onSubmitDocument,
    onComplete: () => undefined,
  });

  const savedVariable = (
    onSubmitDocument: ReturnType<typeof vi.fn<SubmitDocument>>,
  ): Record<string, unknown> => {
    const variable = submittedVariables(onSubmitDocument)[SUBJECT_ID];
    if (!isRecord(variable)) throw new Error('the attribute was not submitted');
    return variable;
  };

  it('saves the resolution and the bounds a date attribute accepts', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const variable = {
      name: 'met',
      type: 'datetime',
      component: 'DatePicker',
    };
    render(<VariableEditor {...parameterProps(variable, onSubmitDocument)} />);

    // The resolution the interview assumes when the protocol declares none, so
    // the control opens showing what will happen rather than showing nothing.
    expect(
      screen.getByRole('combobox', { name: 'Date resolution' }),
    ).toHaveValue('full');
    fireEvent.change(await boundInput(user, 'Earliest date'), {
      target: { value: '2020-01-01' },
    });
    fireEvent.change(await boundInput(user, 'Latest date'), {
      target: { value: '2024-12-31' },
    });
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument)).toEqual({
      name: 'met',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'full', min: '2020-01-01', max: '2024-12-31' },
    });
  });

  /**
   * The bounds are rules to the participant ("Must be on or after …"), so they
   * are drawn as rules, in a Validation fieldset of their own; the control's
   * settings keep only the resolution.
   */
  it('draws the bounds as rules under Validation, not among the control settings', () => {
    const variable = {
      name: 'met',
      type: 'datetime',
      component: 'DatePicker',
    };
    render(<VariableEditor {...parameterProps(variable, submitting())} />);

    const settings = screen.getByRole('group', { name: 'Control settings' });
    expect(within(settings).queryByText('Earliest date')).toBeNull();
    const validation = screen.getByRole('group', { name: 'Validation' });
    expect(
      within(validation).getByRole('checkbox', { name: 'Earliest date' }),
    ).not.toBeChecked();
    expect(
      within(validation).getByRole('checkbox', { name: 'Latest date' }),
    ).toBeInTheDocument();
  });

  /**
   * A coarse bound is WRITTEN, past whatever years an interview would offer.
   *
   * The window a `DatePicker` shows a participant by default is 1920 to today.
   * Those are answers; these are the edges of the list the answers come from,
   * and a researcher who can only pick from the default list cannot author an
   * earliest year of 1900 or a latest of 2030 at all.
   */
  it('takes years a date bound can be authored at, past the window the interview offers by default', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const variable = {
      name: 'met',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'year' },
    };
    render(<VariableEditor {...parameterProps(variable, onSubmitDocument)} />);

    await user.type(await boundInput(user, 'Earliest date'), '1900');
    await user.type(await boundInput(user, 'Latest date'), '2030');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument).parameters).toEqual({
      type: 'year',
      min: '1900',
      max: '2030',
    });
  });

  /**
   * A bound the protocol already holds is on screen, whatever year it names.
   *
   * `datePickerParametersSchema` takes any four-digit year of 1000 or later at
   * the coarse resolutions, so a protocol written elsewhere can arrive holding
   * a latest year of 4500 — a study horizon, or a placeholder somebody used
   * for "no end". Offered as a closed list of years, that bound could only be
   * one the list happened to include: a native select shows its placeholder
   * when its value matches no option, so the field read as empty while the
   * protocol still carried the year, and every save wrote it back unseen.
   *
   * Both halves of that are pinned here — that it is shown, and that a save
   * touching only the name leaves it exactly as it was.
   */
  it('shows a year bound past any list of years, and keeps it through a rename', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'met',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'year', min: '1900', max: '4500' },
    };
    render(<VariableEditor {...parameterProps(committed, onSubmitDocument)} />);

    expect(await boundInput(user, 'Latest date')).toHaveValue('4500');

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'firstMet');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument)).toEqual({
      name: 'firstMet',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'year', min: '1900', max: '4500' },
    });
  });

  /**
   * And it can be written over, which is the half a visible-but-frozen field
   * would still have failed: the year is a field the researcher types into,
   * so correcting 4500 is the same gesture as writing it in the first place.
   */
  it('rewrites a year bound past any list of years', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'met',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'year', max: '4500' },
    };
    render(<VariableEditor {...parameterProps(committed, onSubmitDocument)} />);

    const latest = await boundInput(user, 'Latest date');
    await user.clear(latest);
    await user.type(latest, '9999');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument).parameters).toEqual({
      type: 'year',
      max: '9999',
    });
  });

  /**
   * The month half stays a list, because there are twelve of them and they are
   * named rather than numbered — and the year beside it is still written.
   */
  it('writes the year and picks the month of a bound at month resolution', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const variable = {
      name: 'met',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'month' },
    };
    render(<VariableEditor {...parameterProps(variable, onSubmitDocument)} />);

    await user.click(screen.getByRole('checkbox', { name: 'Earliest date' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Earliest date Year' }),
      '4500',
    );
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Earliest date Month' }),
      '06',
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument).parameters).toEqual({
      type: 'month',
      min: '4500-06',
    });
  });

  it('saves the window a relative date attribute offers around its anchor', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const variable = {
      name: 'met',
      type: 'datetime',
      component: 'RelativeDatePicker',
    };
    render(<VariableEditor {...parameterProps(variable, onSubmitDocument)} />);

    await user.type(screen.getByLabelText('Days before'), '30');
    await user.type(screen.getByLabelText('Days after'), '7');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    // Numbers, not the strings a number input reports: the schema takes
    // integers, and `"30"` would be refused after the dialog had closed.
    expect(savedVariable(onSubmitDocument).parameters).toEqual({
      before: 30,
      after: 7,
    });
  });

  /**
   * A day count that is not a whole number is a refusal, not a clearing.
   *
   * `1.5` is what a researcher reaches by pasting, or by writing a duration
   * the way a duration is written. Dropped on the way into the draft it became
   * an absent setting — a perfectly valid thing for this control to hold — so
   * nothing refused it, the save went through, and the window the attribute
   * HAD went with it: the interview fell back to its own default, and the
   * researcher was told nothing.
   */
  it('refuses a day count that is not whole rather than clearing the window', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'met',
      type: 'datetime',
      component: 'RelativeDatePicker',
      parameters: { before: 30 },
    };
    render(<VariableEditor {...parameterProps(committed, onSubmitDocument)} />);

    const before = screen.getByLabelText('Days before');
    // The whole value at once, which is what a paste delivers: a number input
    // cannot be driven to a fraction a keystroke at a time, because the
    // half-typed `1.` is not a number and the field reports it as empty.
    fireEvent.change(before, { target: { value: '1.5' } });

    // Still there to be corrected, rather than emptied by the field itself.
    expect(before).toHaveValue(1.5);
    expect(
      await screen.findByText('Write a whole number of days, zero or more.'),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    // And nothing was submitted, so the window the codebook holds is still
    // the one the interview will use — which is the whole difference between
    // a refusal and a silent clearing.
    expect(onSubmitDocument).not.toHaveBeenCalled();
  });

  it('saves a day count corrected after that refusal', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'met',
      type: 'datetime',
      component: 'RelativeDatePicker',
      parameters: { before: 30 },
    };
    render(<VariableEditor {...parameterProps(committed, onSubmitDocument)} />);

    const before = screen.getByLabelText('Days before');
    fireEvent.change(before, { target: { value: '1.5' } });
    await screen.findByText('Write a whole number of days, zero or more.');

    await user.clear(before);
    await user.type(before, '2');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    // A number, not the text the field reported: the draft carries the text
    // only while it holds something the schema would refuse.
    expect(savedVariable(onSubmitDocument).parameters).toEqual({ before: 2 });
  });

  it('saves the labels a scale shows at each end', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const variable = {
      name: 'closeness',
      type: 'scalar',
      component: 'VisualAnalogScale',
    };
    render(<VariableEditor {...parameterProps(variable, onSubmitDocument)} />);

    await user.type(
      screen.getByRole('textbox', { name: 'Minimum label' }),
      'Not at all close',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Maximum label' }),
      'Extremely close',
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument).parameters).toEqual({
      minLabel: { en: 'Not at all close' },
      maxLabel: { en: 'Extremely close' },
    });
  });

  it('keeps the other translations of a scale’s end labels when one is rewritten', async () => {
    const user = userEvent.setup();
    const onSubmitDocument = submitting();
    const committed = {
      name: 'closeness',
      type: 'scalar',
      component: 'VisualAnalogScale',
      parameters: {
        minLabel: { en: 'Not at all close', es: 'Nada cercano' },
        maxLabel: { en: 'Extremely close', es: 'Muy cercano' },
      },
    };
    renderUnwrapped(
      <ProtocolLocalizationProvider
        localization={{ defaultLocale: 'en', locales: ['en', 'es'] }}
      >
        <VariableEditor {...parameterProps(committed, onSubmitDocument)} />
      </ProtocolLocalizationProvider>,
    );

    const minimum = screen.getByRole('textbox', { name: 'Minimum label' });
    await user.clear(minimum);
    await user.type(minimum, 'Distant');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument).parameters).toEqual({
      minLabel: { en: 'Distant', es: 'Nada cercano' },
      maxLabel: { en: 'Extremely close', es: 'Muy cercano' },
    });
  });

  /**
   * A label of nothing but spaces is the case the control's own `required`
   * calls answered and a participant would not: the scale is shown with an
   * empty end, and nothing is read out at it.
   */
  it('refuses a scale whose ends are named with nothing but spaces', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const variable = {
      name: 'closeness',
      type: 'scalar',
      component: 'VisualAnalogScale',
    };
    render(<VariableEditor {...parameterProps(variable, onSubmitDocument)} />);

    await user.type(
      screen.getByRole('textbox', { name: 'Minimum label' }),
      'Not at all close',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Maximum label' }),
      '   ',
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    expect(
      await screen.findByText('Write what the high end of the scale means.'),
    ).toBeVisible();
    expect(onSubmitDocument).not.toHaveBeenCalled();
  });

  /**
   * The schema's own refusal, reached before a document is built.
   *
   * The document builder catches this too, but by throwing — which is reported
   * as a generic "attribute not saved" alert telling the researcher to wait a
   * moment and try again. Nothing about a reversed range gets better by
   * waiting. So the same schema runs here first, and the only thing said is
   * the thing they can act on.
   */
  it('refuses a date range that ends before it starts, against the date that ends it', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const variable = {
      name: 'met',
      type: 'datetime',
      component: 'DatePicker',
    };
    render(<VariableEditor {...parameterProps(variable, onSubmitDocument)} />);

    fireEvent.change(await boundInput(user, 'Earliest date'), {
      target: { value: '2024-01-01' },
    });
    fireEvent.change(await boundInput(user, 'Latest date'), {
      target: { value: '2020-01-01' },
    });
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    expect(
      await screen.findByText(
        'The latest date cannot be earlier than the earliest date.',
      ),
    ).toBeVisible();
    // In this package's own words, not the protocol schema's. The schema's
    // sentence is hard-coded English, so a Spanish researcher would read it as
    // it stands.
    expect(
      screen.queryByText(
        'The earliest date must not be after the latest date.',
      ),
    ).toBeNull();
    expect(onSubmitDocument).not.toHaveBeenCalled();
    expect(screen.queryByText('Attribute not saved')).toBeNull();
  });

  /**
   * A refusal that belongs to no one control still has somewhere to be read,
   * and the fieldset says where.
   *
   * The authored refusals above cover what this editor knows to ask about; the
   * protocol's own parameter schema is asked afterwards, and anything it still
   * refuses — a year the interview's own date control could never select, say
   * — is reported against the block rather than in the schema's words. A
   * screen reader landing on the controls hears it only if the fieldset points
   * at it, which is what the options fieldset thirty lines above already does.
   */
  it('associates a refusal about the whole settings block with the fieldset', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();

    render(
      <VariableEditor
        {...createProps({
          variableId: MET_ID,
          initialDraft: {
            name: 'met',
            type: 'datetime',
            component: 'DatePicker',
            // A real month at a resolution the interview renders unpadded, so
            // the schema refuses it and the editor's own checks do not.
            parameters: { type: 'month', min: '0099-01' },
          },
          onSubmitDocument,
        })}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    const fieldset = await screen.findByRole('group', {
      name: 'Control settings',
    });
    expect(fieldset).toHaveAttribute('aria-invalid', 'true');
    const describedBy = fieldset.getAttribute('aria-describedby') ?? '';
    const described = document.getElementById(describedBy);
    expect(described).not.toBeNull();
    expect(described).toHaveTextContent(
      'These settings cannot be saved as they are written.',
    );
    // Never the schema's own account of the path it refused.
    expect(fieldset).not.toHaveTextContent('DatePicker "min"');
    expect(onSubmitDocument).not.toHaveBeenCalled();
  });

  /**
   * A control change makes the old control's settings meaningless rather than
   * portable — the schema splits datetime into two strict variable schemas
   * keyed on `component`, so a `min` written beside `RelativeDatePicker` is a
   * variable it refuses outright.
   *
   * The host opens this editor on the control the researcher has just chosen,
   * which is not yet the one the codebook records. So the pair has to be
   * written together, and the settings of the control being left behind have
   * to go.
   */
  it('swaps the fields and drops the old settings when the control changes', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'met',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'full', min: '2020-01-01' },
    };
    render(
      <VariableEditor
        {...parameterProps(committed, onSubmitDocument)}
        initialDraft={{ ...committed, component: 'RelativeDatePicker' }}
      />,
    );

    expect(
      screen.queryByRole('combobox', { name: 'Date resolution' }),
    ).toBeNull();
    expect(screen.queryByLabelText('Earliest date')).toBeNull();
    await user.type(screen.getByLabelText('Days before'), '30');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument)).toEqual({
      name: 'met',
      type: 'datetime',
      component: 'RelativeDatePicker',
      parameters: { before: 30 },
    });
  });

  it('clears the bounds when the resolution they were chosen under changes', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'met',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'full', min: '2020-01-01', max: '2024-12-31' },
    };
    render(<VariableEditor {...parameterProps(committed, onSubmitDocument)} />);

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Date resolution' }),
      'year',
    );

    // A full date is not a year, and re-deriving one would quietly widen a
    // window the researcher chose. So they go — and are said to have gone.
    const notice = await screen.findByText(
      'The earliest and latest dates under Validation were cleared, because they were set at the previous resolution. Set them again if you still need them.',
    );
    expect(notice).toBeVisible();
    // Said ONCE. The region is mounted before the notice arrives, because a
    // screen reader only announces changes to a region it was already
    // watching — and a live region inside that one is the double (or, on some
    // assistive technology, dropped) announcement the wrapper exists to avoid.
    expect(liveRegionsAround(notice)).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument).parameters).toEqual({
      type: 'year',
    });
  });

  /**
   * Clearing every setting is an answer: the attribute accepts whatever its
   * control accepts by default.
   *
   * The document builder lays the draft OVER the variable the codebook holds,
   * so a `parameters` key the draft no longer carries survives unless this
   * editor says it is replacing the block — and the researcher who emptied
   * the field would find the old window still there.
   */
  it('removes the settings block when every setting is cleared', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'met',
      type: 'datetime',
      component: 'RelativeDatePicker',
      parameters: { before: 30 },
    };
    render(<VariableEditor {...parameterProps(committed, onSubmitDocument)} />);

    await user.clear(screen.getByLabelText('Days before'));
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    const saved = savedVariable(onSubmitDocument);
    expect(Object.hasOwn(saved, 'parameters')).toBe(false);
    expect(saved).toEqual({
      name: 'met',
      type: 'datetime',
      component: 'RelativeDatePicker',
    });
  });

  it('creates an attribute together with the settings its control takes', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    render(
      <VariableEditor
        {...createProps({
          variableId: CLOSENESS_ID,
          initialDraft: {
            name: '',
            type: 'scalar',
            component: 'VisualAnalogScale',
          },
          onSubmitDocument,
        })}
      />,
    );

    await user.type(
      screen.getByRole('textbox', { name: /attribute name/i }),
      'closeness',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Minimum label' }),
      'Not at all close',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Maximum label' }),
      'Extremely close',
    );
    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(submittedVariables(onSubmitDocument)[CLOSENESS_ID]).toEqual({
      name: 'closeness',
      type: 'scalar',
      component: 'VisualAnalogScale',
      parameters: {
        minLabel: { en: 'Not at all close' },
        maxLabel: { en: 'Extremely close' },
      },
    });
  });

  it('leaves an attribute whose control takes no settings alone', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const variable = {
      name: 'comment',
      type: 'text',
      component: 'Text',
      validation: { required: true },
    };
    render(<VariableEditor {...parameterProps(variable, onSubmitDocument)} />);

    expect(screen.queryByText('Control settings')).toBeNull();
    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'note');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    // The control and the rules are still preserved rather than replaced: this
    // editor writes `component` only where it writes the settings that depend
    // on it.
    expect(savedVariable(onSubmitDocument)).toEqual({
      name: 'note',
      type: 'text',
      component: 'Text',
      validation: { required: true },
    });
  });
});

/**
 * The two answers a boolean puts in front of a participant.
 *
 * A boolean records true or false, and the `Boolean` control is the one that
 * makes the participant choose between them by name — so the words on those
 * two answers are the researcher's, and the schema holds them under `options`
 * in a shape of their own (`booleanOptionsSchema`: a label, the boolean it
 * records, and whether it is shown as the negative choice). Architect has
 * authored them since it had a form editor at all; until now this package's
 * options editor was reached by type alone, so a boolean's labels could not be
 * written here.
 *
 * The other control a boolean can be collected with, `Toggle`, is a switch
 * that is on or off: its variable schema is strict and has no `options` key at
 * all, so a pair written beside it is a variable the codebook refuses outright.
 */
describe('the two answers a boolean offers', () => {
  const booleanProps = (
    variable: Readonly<Record<string, unknown>>,
    onSubmitDocument: VariableEditorProps['onSubmitDocument'],
  ): Extract<VariableEditorProps, { mode: 'update' }> => ({
    openId: 'boolean-open',
    mode: 'update',
    codebook: {},
    subject: SUBJECT,
    authoritativeDocument: personDocument({ [FLAGGED_ID]: variable }),
    variableId: FLAGGED_ID,
    initialDraft: variable,
    onSubmitDocument,
    onComplete: () => undefined,
  });

  const savedVariable = (
    onSubmitDocument: ReturnType<typeof vi.fn<SubmitDocument>>,
  ): Record<string, unknown> => {
    const variable = submittedVariables(onSubmitDocument)[FLAGGED_ID];
    if (!isRecord(variable)) throw new Error('the attribute was not submitted');
    return variable;
  };

  it('names the two answers a boolean choice shows, and marks one as negative', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const variable = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
    };
    render(<VariableEditor {...booleanProps(variable, onSubmitDocument)} />);

    await user.type(
      screen.getByRole('textbox', { name: 'Label for “true”' }),
      'Yes, always',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Label for “false”' }),
      'No, never',
    );
    await user.click(
      screen.getByRole('switch', { name: 'Style “false” as negative' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    // The schema's own shape for a boolean's answers: the label is authored,
    // the value is the boolean it records, and `negative` is carried only
    // where it was switched on.
    expect(savedVariable(onSubmitDocument)).toEqual({
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Yes, always' }, value: true },
        { label: { en: 'No, never' }, value: false, negative: true },
      ],
    });
  });

  it('keeps the answers of a boolean that holds more than two, through an edit that only renames it', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Yes' }, value: true },
        { label: { en: 'No' }, value: false },
        { label: { en: 'Prefer not to say' }, value: false, negative: true },
      ],
    };
    render(<VariableEditor {...booleanProps(committed, onSubmitDocument)} />);

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'starred');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument)).toEqual({
      ...committed,
      name: 'starred',
    });
  });

  it('shows the answers of a boolean it cannot edit rather than two of them', () => {
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Yes' }, value: true },
        { label: { en: 'No' }, value: false },
        { label: { en: 'Prefer not to say' }, value: false, negative: true },
      ],
    };
    render(<VariableEditor {...booleanProps(committed, vi.fn())} />);

    // The fieldset writes two answers. Shown as the pair, this attribute would
    // lose the third the moment it was saved.
    expect(
      screen.queryByRole('textbox', { name: 'Label for “true”' }),
    ).toBeNull();
    expect(
      screen.getByText(
        'A boolean attribute is written here as two answers, and this one offers a different number of them. They are shown as they are, and saving leaves them unchanged.',
      ),
    ).toBeVisible();
    // All three, with the boolean each one records — which is what the
    // researcher needs to see, since it is what the participant meets.
    const answers = within(screen.getByRole('table'));
    expect(answers.getByRole('cell', { name: 'Yes' })).toBeVisible();
    expect(answers.getByRole('cell', { name: 'No' })).toBeVisible();
    expect(
      answers.getByRole('cell', { name: 'Prefer not to say' }),
    ).toBeVisible();
    expect(answers.getAllByRole('cell', { name: 'false' })).toHaveLength(2);
  });

  /**
   * The other end of the same rule. A single answer is valid — the schema
   * takes an `options` array exposing only one of the two booleans — and
   * showing it as the pair would put a second, blank answer beside it: one the
   * researcher never wrote, and one the pair's own rule then refuses to save
   * until they name it. An attribute they can no longer rename.
   */
  it('keeps a boolean that offers a single answer, and asks for no second one', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [{ label: { en: 'Agreed' }, value: true }],
    };
    render(<VariableEditor {...booleanProps(committed, onSubmitDocument)} />);

    expect(
      screen.queryByRole('textbox', { name: 'Label for “false”' }),
    ).toBeNull();

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'starred');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument)).toEqual({
      ...committed,
      name: 'starred',
    });
  });

  /**
   * The same rule reached by the other route. A pair recording the SAME
   * boolean twice is one `booleanOptionsSchema` takes — it constrains neither
   * value against the other — and one this fieldset cannot show: its two
   * fields are keyed and labelled by the boolean each answer records, so a
   * pair recording one of them twice arrives as two answers it cannot tell
   * apart.
   *
   * Read as the pair, `true` and `false` were imposed on it to tell them
   * apart, and the save that followed wrote that back. An attribute renamed
   * and nothing else came out recording a boolean it had never recorded, and
   * every answer a participant had already given to its second button changed
   * what it meant.
   */
  it('keeps both stored booleans of a pair that records one of them twice, through an edit that only renames it', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Agreed' }, value: true },
        { label: { en: 'Agreed, with conditions' }, value: true },
      ],
    };
    render(<VariableEditor {...booleanProps(committed, onSubmitDocument)} />);

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'starred');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument)).toEqual({
      ...committed,
      name: 'starred',
    });
  });

  it('shows a pair that does not record both booleans as answers it holds', () => {
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Agreed' }, value: true },
        { label: { en: 'Agreed, with conditions' }, value: true },
      ],
    };
    render(<VariableEditor {...booleanProps(committed, vi.fn())} />);

    expect(
      screen.queryByRole('textbox', { name: 'Label for “true”' }),
    ).toBeNull();
    // Its own reason: this pair is two answers, so the count is not what puts
    // it here, and a researcher told it offers "a different number of them"
    // would be looking for an answer that is not on the screen.
    expect(
      screen.getByText(
        'A boolean attribute is written here as two answers, one recording “true” and the other “false”. This one’s answers record something else, so they are shown as they are, and saving leaves them unchanged.',
      ),
    ).toBeVisible();
    const answers = within(screen.getByRole('table'));
    expect(answers.getByRole('cell', { name: 'Agreed' })).toBeVisible();
    expect(
      answers.getByRole('cell', { name: 'Agreed, with conditions' }),
    ).toBeVisible();
    // What the participant meets, which is the pair's whole problem: two
    // buttons recording the same thing.
    expect(answers.getAllByRole('cell', { name: 'true' })).toHaveLength(2);
  });

  /**
   * The other side of the same question: a pair that DOES record one of each
   * is the fieldset's own, and stays editable answer by answer.
   */
  it('writes an answer edited on a pair that records both booleans', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Yes' }, value: true },
        { label: { en: 'No' }, value: false },
      ],
    };
    render(<VariableEditor {...booleanProps(committed, onSubmitDocument)} />);

    const negative = screen.getByRole('textbox', {
      name: 'Label for “false”',
    });
    await user.clear(negative);
    await user.type(negative, 'Never');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument).options).toEqual([
      { label: { en: 'Yes' }, value: true },
      { label: { en: 'Never' }, value: false },
    ]);
  });

  it('offers no answers to name for a boolean collected with a toggle', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const variable = {
      name: 'flagged',
      type: 'boolean',
      component: 'Toggle',
    };
    render(<VariableEditor {...booleanProps(variable, onSubmitDocument)} />);

    expect(screen.queryByText('Boolean values')).toBeNull();
    expect(
      screen.queryByRole('textbox', { name: 'Label for “true”' }),
    ).toBeNull();

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'starred');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument)).toEqual({
      name: 'starred',
      type: 'boolean',
      component: 'Toggle',
    });
  });

  /**
   * The host opens this editor on the control the researcher has just chosen,
   * which may not be the one the codebook still records — so a boolean whose
   * field has moved to a toggle arrives here with answers the control it is
   * moving to cannot show, and a variable carrying both is one the schema will
   * not take.
   */
  it('drops the answers and records the control that cannot show them', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Yes' }, value: true },
        { label: { en: 'No' }, value: false, negative: true },
      ],
    };
    render(
      <VariableEditor
        {...booleanProps(committed, onSubmitDocument)}
        initialDraft={{ ...committed, component: 'Toggle' }}
      />,
    );

    expect(
      screen.queryByRole('textbox', { name: 'Label for “true”' }),
    ).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    const saved = savedVariable(onSubmitDocument);
    expect(Object.hasOwn(saved, 'options')).toBe(false);
    // Both, or neither. The words the researcher wrote are removed because the
    // control they were written for is being left behind, so that control has
    // to be left behind in the same save — a variable still recording
    // `Boolean` with its two answers deleted is one the participant meets as
    // an unlabelled Yes/No question.
    expect(saved).toEqual({
      name: 'flagged',
      type: 'boolean',
      component: 'Toggle',
    });
  });

  /**
   * The control the answers were authored FOR is written with them.
   *
   * A field moved from a toggle to a choice reaches this editor naming the
   * control the row has just chosen, which the codebook does not record yet —
   * and a pair written beside the toggle the codebook still holds is a
   * variable the schema refuses outright, so the two have to land together.
   */
  it('writes the control the answers were authored for, not the one the codebook holds', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Toggle',
    };
    render(
      <VariableEditor
        {...booleanProps(committed, onSubmitDocument)}
        initialDraft={{ ...committed, component: 'Boolean' }}
      />,
    );

    await user.type(
      screen.getByRole('textbox', { name: 'Label for “true”' }),
      'Yes',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Label for “false”' }),
      'No',
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument)).toEqual({
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Yes' }, value: true },
        { label: { en: 'No' }, value: false },
      ],
    });
  });

  it('shows a spectator both answers without letting them be rewritten', () => {
    render(
      <VariableEditor
        {...booleanProps(
          {
            name: 'flagged',
            type: 'boolean',
            component: 'Boolean',
            options: [
              { label: { en: 'Yes' }, value: true },
              { label: { en: 'No' }, value: false },
            ],
          },
          async () => APPLIED,
        )}
        readOnly
      />,
    );

    expect(
      screen.getByRole('textbox', { name: 'Label for “false”' }),
    ).toHaveAttribute('aria-readonly', 'true');
  });

  it('leaves a pair of answers nobody touched exactly as it was', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Yes' }, value: true },
        { label: { en: 'No' }, value: false, negative: true },
      ],
    };
    render(<VariableEditor {...booleanProps(committed, onSubmitDocument)} />);

    expect(
      richTextOf(screen.getByRole('textbox', { name: 'Label for “true”' })),
    ).toBe('Yes');
    expect(
      screen.getByRole('switch', { name: 'Style “false” as negative' }),
    ).toBeChecked();
    // Nothing was changed, so there is nothing to save.
    expect(
      screen.getByRole('button', { name: 'Save attribute' }),
    ).toBeDisabled();

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'starred');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument).options).toEqual(committed.options);
  });

  /**
   * Which answer records which boolean is the protocol's, not this editor's.
   *
   * The schema constrains neither the order of the two answers nor which
   * boolean each carries, and answers already collected mean whatever the pair
   * said when they were given — so a protocol that stores the false answer
   * first keeps storing it first, and each field says which value it is
   * labelling rather than assuming.
   */
  it('keeps which answer records which value when a protocol stores false first', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Never' }, value: false, negative: true },
        { label: { en: 'Always' }, value: true },
      ],
    };
    render(<VariableEditor {...booleanProps(committed, onSubmitDocument)} />);

    expect(
      richTextOf(screen.getByRole('textbox', { name: 'Label for “false”' })),
    ).toBe('Never');
    expect(
      richTextOf(screen.getByRole('textbox', { name: 'Label for “true”' })),
    ).toBe('Always');

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'starred');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument).options).toEqual(committed.options);
  });

  /**
   * One answer named and the other blank is a control with a button nobody can
   * read — the case the schema accepts (`label` is any string) and a
   * participant cannot answer.
   */
  it('refuses a pair with only one of its answers named', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const variable = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
    };
    render(<VariableEditor {...booleanProps(variable, onSubmitDocument)} />);

    await user.type(
      screen.getByRole('textbox', { name: 'Label for “true”' }),
      'Yes, always',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Label for “false”' }),
      '   ',
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    expect(
      await screen.findByText(
        'Write what this answer says, or clear both to offer Yes and No.',
      ),
    ).toBeVisible();
    expect(onSubmitDocument).not.toHaveBeenCalled();
  });

  /**
   * Both answers named the same words is the same failure by the other route.
   * Two buttons a participant cannot tell apart is not an answerable question,
   * and the protocol schema refuses it as it refuses any two options of an
   * attribute that read the same (`findDuplicateOptionLabels`).
   */
  it('refuses a pair whose two answers say the same thing', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'agrees',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Yes' }, value: true },
        { label: { en: 'No' }, value: false },
      ],
    };
    render(<VariableEditor {...booleanProps(committed, onSubmitDocument)} />);

    const negative = screen.getByRole('textbox', { name: 'Label for “false”' });
    await user.clear(negative);
    // Trailing space and all: what is on the button is what was typed minus
    // the whitespace either side of it, so this IS the same button twice.
    await user.type(negative, 'Yes ');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    expect(
      await screen.findByText(
        'Give this answer different words: two buttons saying the same thing cannot be told apart.',
      ),
    ).toBeVisible();
    expect(onSubmitDocument).not.toHaveBeenCalled();
  });

  /**
   * Compared as every option label is, and as the schema compares them:
   * regardless of case, which a participant does not read as a different
   * answer.
   */
  it('refuses two answers that differ only in case', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'agrees',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'YES' }, value: true },
        { label: { en: 'No' }, value: false },
      ],
    };
    render(<VariableEditor {...booleanProps(committed, onSubmitDocument)} />);

    const negative = screen.getByRole('textbox', { name: 'Label for “false”' });
    await user.clear(negative);
    await user.type(negative, 'yes');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    expect(
      await screen.findByText(
        'Give this answer different words: two buttons saying the same thing cannot be told apart.',
      ),
    ).toBeVisible();
    expect(onSubmitDocument).not.toHaveBeenCalled();
  });

  /**
   * Clearing both answers is an answer of its own: the interview offers Yes
   * and No when the protocol names no options at all, and offers nothing at
   * all when it names an empty list — which is why the key goes rather than
   * being written empty.
   */
  it('takes the answers away again when both are cleared', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Yes' }, value: true },
        { label: { en: 'No' }, value: false },
      ],
    };
    render(<VariableEditor {...booleanProps(committed, onSubmitDocument)} />);

    await user.clear(screen.getByRole('textbox', { name: 'Label for “true”' }));
    await user.clear(
      screen.getByRole('textbox', { name: 'Label for “false”' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    const saved = savedVariable(onSubmitDocument);
    expect(Object.hasOwn(saved, 'options')).toBe(false);
    expect(saved).toEqual({
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
    });
  });

  /**
   * A stored pair whose two answers are blank cannot be saved as it is,
   * because schema 9 no longer accepts blank answer text: an edit that only
   * renames the attribute is refused, and nothing is written.
   */
  it('refuses to save a stored pair whose two answers are blank, through an edit that only renames it', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: '' }, value: true },
        { label: { en: ' ' }, value: false },
      ],
    };
    render(<VariableEditor {...booleanProps(committed, onSubmitDocument)} />);

    const name = screen.getByRole('textbox', { name: /attribute name/i });
    await user.clear(name);
    await user.type(name, 'starred');
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    expect(await screen.findByText(/attribute not saved/i)).toBeInTheDocument();
    expect(onSubmitDocument).not.toHaveBeenCalled();
  });

  /**
   * The other side of it: those two blank fields are still the editor for that
   * pair, and naming both of them writes what was named.
   */
  it('writes the answers a researcher names onto a stored pair that was blank', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    const committed = {
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: '' }, value: true },
        { label: { en: '' }, value: false },
      ],
    };
    render(<VariableEditor {...booleanProps(committed, onSubmitDocument)} />);

    await user.type(
      screen.getByRole('textbox', { name: 'Label for “true”' }),
      'Always',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Label for “false”' }),
      'Never',
    );
    await user.click(screen.getByRole('button', { name: 'Save attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(savedVariable(onSubmitDocument).options).toEqual([
      { label: { en: 'Always' }, value: true },
      { label: { en: 'Never' }, value: false },
    ]);
  });

  it('creates a boolean together with the answers it offers', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    render(
      <VariableEditor
        {...createProps({
          variableId: FLAGGED_ID,
          initialDraft: { name: '', type: 'boolean', component: 'Boolean' },
          onSubmitDocument,
        })}
      />,
    );

    await user.type(
      screen.getByRole('textbox', { name: /attribute name/i }),
      'flagged',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Label for “true”' }),
      'Yes',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Label for “false”' }),
      'No',
    );
    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(submittedVariables(onSubmitDocument)[FLAGGED_ID]).toEqual({
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Yes' }, value: true },
        { label: { en: 'No' }, value: false },
      ],
    });
  });

  /**
   * The same drop the update path makes, on the way in.
   *
   * A create draft reaches this editor from the row that authored it, so a
   * researcher who names two answers beside `Boolean` and then moves the
   * control to `Toggle` arrives here carrying a pair the toggle's strict
   * schema has no key for. The toggle renders no answer fields, so there is
   * nothing to clear them with — a draft that submitted them as authored
   * would be refused with no way out of the refusal, and the attribute could
   * never be created at all.
   */
  it('drops the answers a create draft carried to a toggle', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    render(
      <VariableEditor
        {...createProps({
          variableId: FLAGGED_ID,
          initialDraft: {
            name: 'flagged',
            type: 'boolean',
            component: 'Toggle',
            options: [
              { label: { en: 'Yes' }, value: true },
              { label: { en: 'No' }, value: false, negative: true },
            ],
          },
          onSubmitDocument,
        })}
      />,
    );

    expect(
      screen.queryByRole('textbox', { name: 'Label for “true”' }),
    ).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    const created = submittedVariables(onSubmitDocument)[FLAGGED_ID];
    if (!isRecord(created)) throw new Error('the attribute was not submitted');
    expect(Object.hasOwn(created, 'options')).toBe(false);
    expect(created).toEqual({
      name: 'flagged',
      type: 'boolean',
      component: 'Toggle',
    });
  });

  /**
   * And only where the control cannot show them: a create draft that reaches
   * this editor already holding the pair `Boolean` renders keeps it, whether
   * or not the researcher touches the fields.
   */
  it('creates a boolean with the answers its draft already carried', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onSubmitDocument = submitting();
    render(
      <VariableEditor
        {...createProps({
          variableId: FLAGGED_ID,
          initialDraft: {
            name: 'flagged',
            type: 'boolean',
            component: 'Boolean',
            options: [
              { label: { en: 'Yes' }, value: true },
              { label: { en: 'No' }, value: false, negative: true },
            ],
          },
          onSubmitDocument,
        })}
      />,
    );

    expect(
      richTextOf(screen.getByRole('textbox', { name: 'Label for “true”' })),
    ).toBe('Yes');
    await user.click(screen.getByRole('button', { name: 'Create attribute' }));

    await waitFor(() => expect(onSubmitDocument).toHaveBeenCalledTimes(1));
    expect(submittedVariables(onSubmitDocument)[FLAGGED_ID]).toEqual({
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { en: 'Yes' }, value: true },
        { label: { en: 'No' }, value: false, negative: true },
      ],
    });
  });
});
