import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  type CurrentProtocol,
  dynamicValueNameFor,
  fieldBlockMarkdown,
  printContentDocument,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import { getProtocol } from '~/selectors/protocol';

import { cellValue, translationFieldName } from '../cellNames';
import {
  chooseFromInsertMenu,
  historyButton,
  isMarkedUnsaved,
  openCell,
  type RenderedTable,
  renderTranslationTable,
} from './renderTranslationTable';

const NAME_FIELD = 'field-name';
const AGE_FIELD = 'field-age';

/**
 * An Ego Form in English and Spanish whose Spanish document leaves out the
 * age field: its question is not used in Spanish.
 */
const protocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'es'] },
  assetManifest: {},
  codebook: {
    node: {},
    edge: {},
    ego: {
      variables: {
        name: { name: 'name', type: 'text', component: 'Text' },
        age: { name: 'age', type: 'number', component: 'Number' },
      },
    },
  },
  stages: [
    {
      id: 'about',
      type: 'EgoForm',
      label: 'About you',
      form: {
        content: {
          en: [
            '# Your details',
            fieldBlockMarkdown(NAME_FIELD),
            fieldBlockMarkdown(AGE_FIELD),
          ].join('\n\n'),
          es: ['# Sus datos', fieldBlockMarkdown(NAME_FIELD)].join('\n\n'),
        },
        fields: [
          {
            id: NAME_FIELD,
            variable: 'name',
            prompt: { en: 'What is your name?', es: '¿Cómo se llama?' },
          },
          {
            id: AGE_FIELD,
            variable: 'age',
            prompt: { en: 'How old are you?' },
          },
        ],
      },
    },
  ],
} as unknown as CurrentProtocol;

const SMOKES = testVariableId('smokes');
const SMOKES_NAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: SMOKES,
});
const INITIALS = testId('initials');
const INITIALS_NAME = dynamicValueNameFor({ kind: 'function', id: INITIALS });

/**
 * The form above, whose English text also has a conditional section on an attribute
 * that an earlier stage asked for, and shows the initials of the
 * participant's name.
 */
const protocolWithLogic = (() => {
  const [stage] = protocol.stages;
  if (stage?.type !== 'EgoForm') throw new Error('The stage is a form.');
  return {
    ...protocol,
    codebook: {
      ...protocol.codebook,
      ego: {
        variables: {
          ...protocol.codebook.ego?.variables,
          [SMOKES]: { name: 'smokes', type: 'boolean', component: 'Boolean' },
        },
      },
    },
    stages: [
      {
        ...stage,
        functions: {
          [INITIALS]: {
            function: 'initials',
            from: {
              value: dynamicValueNameFor({
                kind: 'attribute',
                role: 'ego',
                variableId: 'name',
              }),
            },
          },
        },
        form: {
          ...stage.form,
          content: {
            ...stage.form.content,
            en: [
              `# Your details, {${INITIALS_NAME}}`,
              fieldBlockMarkdown(NAME_FIELD),
              printContentDocument([
                {
                  kind: 'logic',
                  logic: {
                    kind: 'answers',
                    value: SMOKES_NAME,
                    missing: [],
                    versions: [
                      {
                        caseKey: 'true',
                        content: [{ kind: 'field', fieldId: AGE_FIELD }],
                      },
                    ],
                    other: [],
                  },
                },
              ]),
            ].join('\n\n'),
          },
        },
      },
    ],
  } as unknown as CurrentProtocol;
})();

/**
 * The form with a conditional section above, in a protocol that also has French,
 * into which nothing is translated yet.
 */
const protocolWithFrench = {
  ...protocolWithLogic,
  localization: { defaultLocale: 'en', locales: ['en', 'es', 'fr'] },
} as unknown as CurrentProtocol;

const renderTable = (initial: CurrentProtocol = protocol) =>
  renderTranslationTable(initial);

type Rendered = RenderedTable;

/** The form as the protocol has it now. */
const formOf = (store: Rendered['store']) => {
  const stage = getProtocol(store.getState())?.stages[0];
  return stage?.type === 'EgoForm' ? stage.form : undefined;
};

/** The cell of the form's text in `language`, opened for editing. */
const openFormText = async (user: Rendered['user'], language: string) => {
  const name = new RegExp(`Form Configuration ${language}$`);
  await user.click(screen.getByRole('button', { name }));
  const editor = await screen.findByRole('textbox', { name });
  await waitFor(() => expect(editor).toHaveFocus());
  return editor;
};

/** The block of the field `fieldId` in the editor. */
const blockIn = (editor: HTMLElement, fieldId: string): HTMLElement => {
  const frame = editor.querySelector<HTMLElement>(
    `[data-field-id="${fieldId}"]`,
  );
  if (frame === null) throw new Error(`The text has no field "${fieldId}".`);
  return frame;
};

/** The cell of the form's text in `locale`, open or not. */
const formCell = (locale: string) => {
  const cell = document.querySelector<HTMLElement>(
    `td[data-form-text][lang="${locale}"]`,
  );
  if (cell === null) throw new Error(`No cell has the form in ${locale}.`);
  return cell;
};

/** Leaves the cell for the English cell of the Back button's wording. */
const leaveCell = async (user: Rendered['user']) => {
  await openCell(user, /Back button English$/);
};

/**
 * Presses Save and waits for it to finish: Save checks the protocol it would
 * write before writing it, which takes a moment.
 */
const save = async (user: Rendered['user']) => {
  const button = screen.getByRole('button', { name: 'Save' });
  await user.click(button);
  await waitFor(() => expect(button).toBeEnabled());
};

/** The table row that `text` is in. */
const rowOf = (text: HTMLElement) => {
  const row = text.closest('tr');
  if (row === null) throw new Error('The text is not in a table row.');
  return row;
};

/** The column heading's count of translated strings, as read aloud. */
const progressOf = (language: string) => {
  const heading = screen.getByRole('columnheader', { name: language });
  const count = within(heading).getByText(/^\d+ of \d+ translated$/);
  const [translated, total] = (count.textContent ?? '')
    .split(' ')
    .filter((word) => /^\d+$/.test(word))
    .map(Number);
  return { translated, total };
};

describe('the translation table for a form whose languages place different fields', () => {
  it('says that a question is not used in a language whose form leaves its field out', () => {
    renderTable();

    const notUsed = screen.getAllByText('Not used in Spanish');
    expect(notUsed).toHaveLength(1);
    const [cell] = notUsed;
    if (cell === undefined) throw new Error('No cell is marked as not used.');
    // The age question's row, whose Spanish cell cannot be opened.
    const row = rowOf(cell);
    expect(within(row).getByText('How old are you?')).toBeInTheDocument();
    expect(within(row).queryAllByRole('button', { name: /Spanish$/ })).toEqual(
      [],
    );
  });

  it('counts only the strings that each language uses', () => {
    renderTable();

    const english = progressOf('English');
    const spanish = progressOf('Spanish');
    // Spanish has everything it uses: the age question is not counted.
    expect(spanish.translated).toBe(spanish.total);
    expect(spanish.total).toBe((english.total ?? 0) - 1);
    expect(english.translated).toBe(english.total);
  });

  it("shows the text of each language's form with its fields' questions, and says where those are translated", () => {
    renderTable();

    const spanishHeading = screen.getByText('Sus datos');
    const row = rowOf(spanishHeading);
    const fieldSummaries = Array.from(
      row.querySelectorAll<HTMLElement>(`[data-field-summary="${NAME_FIELD}"]`),
    );
    // The name field in both languages' text, each in that language.
    expect(fieldSummaries.map((summary) => summary.textContent)).toEqual([
      'What is your name?',
      '¿Cómo se llama?',
    ]);
    expect(row.querySelector(`[data-field-summary="${AGE_FIELD}"]`)).toEqual(
      expect.objectContaining({ textContent: 'How old are you?' }),
    );
    expect(
      within(row).getAllByText(
        'The question and hint of each field are translated in their own rows.',
      ),
    ).toHaveLength(2);
    // Each language's text opens for editing.
    expect(
      within(row).getAllByRole('button', { name: /(English|Spanish)$/ }),
    ).toHaveLength(2);
  });
});

describe('moving between the cells of the translation table', () => {
  it('passes over a row whose shown cells are all not used, with the default language hidden', async () => {
    const { user } = renderTable({
      ...protocol,
      stages: [
        ...protocol.stages,
        {
          id: 'thanks',
          type: 'Information',
          label: 'Thanks',
          content: { en: 'Goodbye', es: 'Adiós' },
        },
      ],
    } as unknown as CurrentProtocol);
    await user.click(screen.getByRole('button', { name: /^Languages/ }));
    await user.click(
      await screen.findByRole('menuitemcheckbox', { name: 'English' }),
    );
    await user.keyboard('{Escape}');
    // The age question, which Spanish does not use, is the row above the
    // next stage's content.
    expect(screen.getByText('Not used in Spanish')).toBeVisible();

    const content = await openCell(
      user,
      /Stage 2 .*Configure content Spanish$/,
    );
    // Emptied, so that the caret is at the start of the content.
    await user.clear(content);
    await user.keyboard('{ArrowUp}');

    await waitFor(() =>
      expect(
        screen.getByRole('textbox', { name: /name › Question Spanish$/ }),
      ).toHaveFocus(),
    );
  });
});

describe('editing the text of a form in the translation table', () => {
  it('shows each field with its question in the language, which is not typed there, and no settings', async () => {
    const { user } = renderTable();

    const editor = await openFormText(user, 'Spanish');

    const name = blockIn(editor, NAME_FIELD);
    expect(name.querySelector('[data-field-question]')?.textContent).toBe(
      '¿Cómo se llama?',
    );
    // The question is translated in its own row.
    expect(
      name.querySelector('[data-field-question] [contenteditable="true"]'),
    ).toBeNull();
    expect(
      within(name).queryByRole('button', { name: 'Field settings' }),
    ).not.toBeInTheDocument();
  });

  it('takes back a change with Undo in its toolbar, also once the cell is opened again', async () => {
    const { store, user } = renderTable();
    const before = getProtocol(store.getState());

    const editor = await openFormText(user, 'Spanish');
    await user.keyboard('x');
    expect(isMarkedUnsaved(editor)).toBe(true);
    await leaveCell(user);
    expect(
      isMarkedUnsaved(
        screen.getByRole('button', { name: /Form Configuration Spanish$/ }),
      ),
    ).toBe(true);

    const reopened = await openFormText(user, 'Spanish');
    await user.click(historyButton(reopened, 'Undo'));
    expect(isMarkedUnsaved(reopened)).toBe(false);
    await user.click(historyButton(reopened, 'Redo'));
    expect(isMarkedUnsaved(reopened)).toBe(true);
    await user.click(historyButton(reopened, 'Undo'));

    await save(user);
    expect(getProtocol(store.getState())).toBe(before);
  });

  it('selects the block that the caret is in with Escape, and leaves the cell with the next Escape, keeping the change', async () => {
    const { store, user } = renderTable();
    const before = getProtocol(store.getState());
    const editor = await openFormText(user, 'Spanish');
    await user.keyboard('!');
    expect(editor.querySelector('.ProseMirror-selectednode')).toBeNull();

    await user.keyboard('{Escape}');
    // The editor's own Escape: the heading's block is selected, and the
    // cell is still being edited.
    await waitFor(() =>
      expect(editor.querySelector('.ProseMirror-selectednode')).not.toBeNull(),
    );
    expect(editor).toBeInTheDocument();
    expect(formCell('es')).toContainElement(
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null,
    );

    await user.keyboard('{Escape}');
    await waitFor(() => expect(editor).not.toBeInTheDocument());
    expect(formCell('es')).not.toContainElement(
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null,
    );
    expect(formCell('es')).toHaveTextContent('!');
    expect(getProtocol(store.getState())).toBe(before);
  });

  it("puts in only the form's own fields, dimming those that this language's text already contains", async () => {
    const { store, user } = renderTable();
    const editor = await openFormText(user, 'Spanish');

    await chooseFromInsertMenu(user, editor, /^Form field/);

    // The settings of the new field open under it, with the list open.
    const settings = await screen.findByRole('group', {
      name: 'Field settings',
    });
    const picker = await waitFor(() => {
      const list = document.querySelector<HTMLElement>(
        '[data-attribute-picker-popup][data-open]',
      );
      if (list === null) throw new Error('No attribute list');
      return list;
    });
    const rows = within(picker).getAllByRole('option');
    // Listed by name, as the stage editor lists them.
    expect(rows.map((row) => row.dataset.attributeId)).toEqual(['age', 'name']);
    const [age, name] = rows;
    if (age === undefined || name === undefined) {
      throw new Error('The list does not offer age and name.');
    }
    // Disabled in its place, saying why once it is chosen.
    const reason = 'This field is already in the form in this language.';
    expect(name).toHaveAttribute('aria-disabled', 'true');
    expect(name).not.toHaveTextContent(reason);
    await user.click(name);
    await waitFor(() => expect(name).toHaveTextContent(reason));
    expect(age).not.toHaveAttribute('aria-disabled', 'true');
    // New attributes are made in the stage editor.
    expect(
      within(picker).queryByRole('button', { name: /Create/ }),
    ).not.toBeInTheDocument();

    await user.click(age);
    await waitFor(() => expect(settings).not.toBeInTheDocument());
    // The same field as in English, selected: its question is not typed
    // here, and is now used in Spanish.
    await waitFor(() =>
      expect(blockIn(editor, AGE_FIELD)).toHaveAttribute('data-selected'),
    );
    await leaveCell(user);
    expect(screen.queryByText('Not used in Spanish')).not.toBeInTheDocument();

    await save(user);
    const form = formOf(store);
    expect(form?.content.es).toContain(fieldBlockMarkdown(AGE_FIELD));
    expect(form?.fields.map(({ id }) => id)).toEqual([NAME_FIELD, AGE_FIELD]);
  });

  it("takes a field's question out of a language whose text no longer contains the field", async () => {
    const { store, user } = renderTable();
    const editor = await openFormText(user, 'Spanish');

    const question = blockIn(editor, NAME_FIELD).querySelector<HTMLElement>(
      '[data-field-question]',
    );
    if (question === null) throw new Error('The field shows no question.');
    await user.click(question);
    await waitFor(() =>
      expect(blockIn(editor, NAME_FIELD)).toHaveAttribute('data-selected'),
    );
    await user.keyboard('{Backspace}');
    await waitFor(() =>
      expect(
        editor.querySelector(`[data-field-id="${NAME_FIELD}"]`),
      ).toBeNull(),
    );
    await leaveCell(user);
    await save(user);

    const form = formOf(store);
    expect(form?.content.es).toBe('# Sus datos');
    // Still in the English text, with its English question.
    expect(form?.fields.find(({ id }) => id === NAME_FIELD)?.prompt).toEqual({
      en: 'What is your name?',
    });
  });

  // French has no text of its own, so its participants are shown the
  // English text: a field that the English text no longer contains is not
  // asked in French either.
  it('says that a question is not used in a language shown the text that no longer contains its field', async () => {
    const { user } = renderTable({
      ...protocol,
      localization: { defaultLocale: 'en', locales: ['en', 'es', 'fr'] },
    });
    // The name question's own row, not the rows of the form's text.
    const nameQuestionRow = () => {
      const row = screen
        .getAllByText('What is your name?')
        .map(rowOf)
        .find((each) => each.querySelector('[data-form-text]') === null);
      if (row === undefined) throw new Error('The question has no row.');
      return row;
    };
    expect(
      within(nameQuestionRow()).queryByText('Not used in French'),
    ).not.toBeInTheDocument();

    const editor = await openFormText(user, 'English');
    const question = blockIn(editor, NAME_FIELD).querySelector<HTMLElement>(
      '[data-field-question]',
    );
    if (question === null) throw new Error('The field shows no question.');
    await user.click(question);
    await waitFor(() =>
      expect(blockIn(editor, NAME_FIELD)).toHaveAttribute('data-selected'),
    );
    await user.keyboard('{Backspace}');
    await waitFor(() =>
      expect(
        editor.querySelector(`[data-field-id="${NAME_FIELD}"]`),
      ).toBeNull(),
    );
    await leaveCell(user);

    await waitFor(() =>
      expect(
        within(nameQuestionRow()).getByText('Not used in French'),
      ).toBeInTheDocument(),
    );
  });

  // Emptied, the Spanish text is no translation: Spanish participants are
  // shown the English text, which asks the age question.
  it('says that a question is used in a language once that language falls back to a text that contains its field', async () => {
    const { user } = renderTable();
    // The age question's own row, not the rows of the form's text.
    const ageRow = () => {
      const row = screen
        .getAllByText('How old are you?')
        .map(rowOf)
        .find((each) => each.querySelector('[data-form-text]') === null);
      if (row === undefined) throw new Error('The question has no row.');
      return row;
    };
    expect(within(ageRow()).getByText('Not used in Spanish')).toBeVisible();

    await openFormText(user, 'Spanish');
    await user.keyboard('{Control>}a{/Control}{Delete}');
    await leaveCell(user);

    await waitFor(() =>
      expect(
        within(ageRow()).queryByText('Not used in Spanish'),
      ).not.toBeInTheDocument(),
    );
    // Its Spanish cell opens for editing.
    expect(
      within(ageRow()).getByRole('button', { name: /Spanish$/ }),
    ).toBeInTheDocument();
  });

  it('refuses text that leaves a field out of every language', async () => {
    const { store, user } = renderTable();
    const before = formOf(store);
    const editor = await openFormText(user, 'English');

    // Only the English text contains the age field.
    // A click on the field's question selects the field, which is not
    // typed here.
    const question = blockIn(editor, AGE_FIELD).querySelector<HTMLElement>(
      '[data-field-question]',
    );
    if (question === null) throw new Error('The field shows no question.');
    await user.click(question);
    await waitFor(() =>
      expect(blockIn(editor, AGE_FIELD)).toHaveAttribute('data-selected'),
    );
    await user.keyboard('{Backspace}');
    await waitFor(() =>
      expect(editor.querySelector(`[data-field-id="${AGE_FIELD}"]`)).toBeNull(),
    );
    await leaveCell(user);

    const cell = screen
      .getByRole('button', { name: /Form Configuration English$/ })
      .closest('td');
    if (cell === null) throw new Error('The text is not in a cell.');
    expect(
      within(cell).getByText(
        'The field that collects “age” is no longer in the form in any language. Put the field back, or remove it in the stage editor.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    // The refusal brings the cell that it refused back into use.
    await waitFor(() =>
      expect(
        screen.getByRole('textbox', { name: /Form Configuration English$/ }),
      ).toHaveFocus(),
    );
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    expect(formOf(store)).toEqual(before);
  });

  it('refuses an emptied text that was the only one to contain a field, saying so in its cell', async () => {
    const { store, user } = renderTable();
    const before = formOf(store);
    await openFormText(user, 'English');

    // Only the English text contains the age field.
    await user.keyboard('{Control>}a{/Control}{Delete}');
    await leaveCell(user);

    const message =
      'The field that collects “age” is no longer in the form in any language. Put the field back, or remove it in the stage editor.';
    expect(await within(formCell('en')).findByText(message)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(
        screen.getByRole('textbox', { name: /Form Configuration English$/ }),
      ).toHaveFocus(),
    );
    expect(formOf(store)).toEqual(before);
  });

  it('copies the text of one language into another with its fields, conditional sections and functions', async () => {
    const { store, user } = renderTable(protocolWithLogic);

    await openFormText(user, 'English');
    await user.keyboard('{Control>}a{/Control}');
    // What the editor puts on the clipboard, as a browser would keep it.
    const copied = await user.copy();
    if (copied === undefined) throw new Error('Nothing was copied.');
    await leaveCell(user);
    const spanish = await openFormText(user, 'Spanish');
    await user.keyboard('{Control>}a{/Control}');
    await user.paste(copied);
    await waitFor(() =>
      expect(blockIn(spanish, NAME_FIELD)).toBeInTheDocument(),
    );
    await leaveCell(user);

    await save(user);
    const form = formOf(store);
    expect(form?.content.es).toBe(form?.content.en);
    expect(form?.content.es).toContain(fieldBlockMarkdown(NAME_FIELD));
    expect(form?.content.es).toContain(fieldBlockMarkdown(AGE_FIELD));
    expect(form?.content.es).toContain(`{${SMOKES_NAME}, select,`);
    expect(form?.content.es).toContain(`{${INITIALS_NAME}}`);
  });
});

describe('a form translated from its English text’s logic', () => {
  it('starts the French text from the English conditional sections and fields', () => {
    renderTable(protocolWithFrench);

    const starting = formCell('fr').querySelector(
      '[data-starting-translation]',
    );
    expect(starting).not.toBeNull();
  });

  it('is empty again after Undo in the toolbar, once the cell is opened again', async () => {
    const { user, form } = renderTable(protocolWithFrench);
    const field = translationFieldName(['stages', 0, 'form', 'content'], 'fr');

    await openFormText(user, 'French');
    await user.keyboard('x');
    await leaveCell(user);
    const reopened = await openFormText(user, 'French');
    await user.click(historyButton(reopened, 'Undo'));

    // The translation as the protocol has it: none, rather than the English
    // logic that the cell starts from with every version empty.
    const held = form().getState().getFieldState(field);
    expect(held?.value).toEqual(held?.initialValue);
    expect(isMarkedUnsaved(reopened)).toBe(false);
  });

  it('saves nothing for a French text that keeps the English logic and fields but has no words', async () => {
    const { store, user, form } = renderTable(protocolWithFrench);

    await openFormText(user, 'French');
    await user.keyboard('X');
    const field = translationFieldName(['stages', 0, 'form', 'content'], 'fr');
    await waitFor(() =>
      expect(form().getState().getFieldState(field)).toBeDefined(),
    );
    // The text that the cell started from, as the editor writes it once a
    // word is typed and taken out again: the fields and the conditional section, with
    // no words.
    act(() =>
      form()
        .getState()
        .setFieldValue(
          field,
          cellValue(
            [
              fieldBlockMarkdown(NAME_FIELD),
              printContentDocument([
                {
                  kind: 'logic',
                  logic: {
                    kind: 'answers',
                    value: SMOKES_NAME,
                    missing: [],
                    versions: [
                      {
                        caseKey: 'true',
                        content: [{ kind: 'field', fieldId: AGE_FIELD }],
                      },
                    ],
                    other: [],
                  },
                },
              ]),
            ].join('\n\n'),
          ),
        ),
    );
    await leaveCell(user);
    await save(user);

    expect(formCell('fr')).not.toHaveAttribute('aria-invalid', 'true');
    expect(formOf(store)?.content).not.toHaveProperty('fr');
  });
});

/**
 * The form above as a Name Generator's, which is shown in a dialog under its
 * title.
 */
const nameGeneratorProtocol = (() => {
  const [stage] = protocol.stages;
  if (stage?.type !== 'EgoForm') throw new Error('The stage is a form.');
  return {
    ...protocol,
    codebook: {
      ...protocol.codebook,
      node: {
        person: {
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          ...defaultNodeLabel(englishNodeLabelWording()),
          variables: protocol.codebook.ego?.variables,
        },
      },
    },
    stages: [
      {
        id: 'people',
        type: 'NameGenerator',
        label: 'People',
        subject: { entity: 'node', types: ['person'] },
        prompts: [{ id: 'prompt', text: { en: 'Who?', es: '¿Quién?' } }],
        form: {
          ...stage.form,
          title: { en: 'Add a person', es: 'Añadir a una persona' },
        },
      },
    ],
  } as unknown as CurrentProtocol;
})();

/** The styles that the open cell's Text style menu offers. */
const offeredStyles = async (user: Rendered['user'], editor: HTMLElement) => {
  await user.click(within(editor).getByText(/^Sus datos$/));
  const cell = editor.closest('td');
  if (cell === null) throw new Error('The editor is not in a cell.');
  await user.click(within(cell).getByRole('button', { name: /^Text style: / }));
  const styles = await screen.findAllByRole('menuitemradio');
  return styles.map((style) => style.textContent);
};

describe('the headings that the text of a form offers in the translation table', () => {
  it('are every level in a form shown as a page', async () => {
    const { user } = renderTable();
    const editor = await openFormText(user, 'Spanish');

    expect(await offeredStyles(user, editor)).toEqual([
      'Paragraph',
      'Heading 1',
      'Heading 2',
      'Heading 3',
      'Heading 4',
    ]);
  });

  it('are Heading 3 and Heading 4 in a form shown under a title', async () => {
    const { user } = renderTable(nameGeneratorProtocol);
    const editor = await openFormText(user, 'Spanish');

    expect(await offeredStyles(user, editor)).toEqual([
      'Paragraph',
      'Heading 3',
      'Heading 4',
    ]);
  });
});

describe('a form whose attribute is named in Arabic, in an English interface', () => {
  const FSI = '\u2068';
  const PDI = '\u2069';
  // Its full stop belongs at the end of the Arabic name, on its left.
  const ARABIC_AGE = 'العمر.';
  const arabicAge = (() => {
    const copy = structuredClone(protocol);
    const age = copy.codebook.ego?.variables?.age;
    if (age === undefined) throw new Error('The form asks for an age.');
    age.name = ARABIC_AGE;
    return copy;
  })();

  const rowNames = () =>
    screen.getAllByRole('rowheader').map((header) => header.textContent);

  it('isolates the name in the name of its row, which the search finds without the isolates', async () => {
    const { user } = renderTable(arabicAge);

    // Each step keeps its own direction, so the full stop is drawn at the
    // end of the Arabic name rather than at its start.
    expect(rowNames()).toContain(
      `Form Configuration › ${FSI}${ARABIC_AGE}${PDI} › Question`,
    );
    // What is typed does not contain the isolates, even across steps.
    await user.type(
      screen.getByRole('searchbox', { name: 'Search translations' }),
      `form configuration › ${ARABIC_AGE} › question`,
    );
    await waitFor(() =>
      expect(rowNames()).toEqual([
        'Stage 1 · About you · Ego Form',
        `Form Configuration › ${FSI}${ARABIC_AGE}${PDI} › Question`,
      ]),
    );
  });

  it('isolates the name inside its quotation marks where a cell says that its field is left out', async () => {
    const { user } = renderTable(arabicAge);
    await openFormText(user, 'English');

    // Only the English text contains the age field.
    await user.keyboard('{Control>}a{/Control}{Delete}');
    await leaveCell(user);

    expect(
      await within(formCell('en')).findByText(
        (text) =>
          text.startsWith('The field that collects') &&
          text.includes(`“${FSI}${ARABIC_AGE}${PDI}”`),
      ),
    ).toBeVisible();
  });
});
