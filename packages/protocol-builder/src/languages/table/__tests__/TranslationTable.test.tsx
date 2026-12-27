import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isEqual } from 'es-toolkit';
import { describe, expect, it } from 'vitest';

import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import { categoricalDynamicAttribute } from '@codaco/protocol-builder-core/testing/categoricalDynamicAttribute';
import {
  testId,
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { createProtocolObjectId } from '@codaco/protocol-validation';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import {
  cellToolbar,
  closedCell,
  closedCellOnceLeft,
  editorWithFocus,
  historyButton,
  isMarkedUnsaved,
  openCell,
  pressRedo,
  pressUndo,
  type RenderedTable,
  renderTranslationTable,
  tableCellOf,
} from './renderTranslationTable.tsx';

// French is missing both pages' content, the person type's label, its one
// answer option and both sentences of its text pattern; Spanish is missing only
// the thanks page's content, the label and the pattern's error message, which
// exist only in English.
const PERSON = testTypeId('person');
const KNOWS = testTypeId('knows');

const trilingual: CurrentProtocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'fr', 'es'] },
  assetManifest: {},
  codebook: {
    node: {
      [PERSON]: nodeTypeFixture({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          [testVariableId('closeness')]: {
            name: 'closeness',
            type: 'categorical',
            component: 'CheckboxGroup',
            options: [
              {
                id: testOptionId(testVariableId('closeness'), 'close'),
                value: 'close',
                label: { en: 'Close', es: 'Cercano' },
              },
            ],
          },
          // Two plain one-line strings.
          [testVariableId('nickname')]: {
            name: 'nickname',
            type: 'text',
            component: 'Text',
            validation: {
              pattern: {
                regex: '^\\p{L}+$',
                hint: { en: 'Letters', es: 'Letras' },
                errorMessage: { en: 'Use letters' },
              },
            },
          },
        },
      }),
    },
    edge: {},
    ego: {},
  },
  stages: [
    {
      id: createProtocolObjectId(),
      type: 'Information',
      label: 'Welcome',
      content: { en: 'Read **this** first', es: 'Lea esto primero' },
    },
    {
      id: createProtocolObjectId(),
      type: 'Information',
      label: 'Thanks',
      content: { en: 'See you **soon**' },
    },
  ],
};

const renderTable = (
  protocol: CurrentProtocol = trilingual,
  options?: Parameters<typeof renderTranslationTable>[1],
) => renderTranslationTable(protocol, options);

type Rendered = RenderedTable;

/** The sentences of the pattern, by the name of the row of each. */
const SENTENCE_ROWS = { hint: 'Hint', errorMessage: 'Error message' } as const;
type Sentence = keyof typeof SENTENCE_ROWS;

const cellName = (stage: string, row: string, language: string) =>
  new RegExp(`^Stage · ${stage} · .*\\b${row} ${language}$`);

/** The name of the cell of one of the pattern's sentences in `language`. */
const sentenceName = (sentence: Sentence, language: string) =>
  new RegExp(
    `nickname › Must match a regular expression › ${SENTENCE_ROWS[sentence]} ${language}$`,
  );

/**
 * The plain-text cell of `sentence`, in `language`'s column, as it is before
 * it has focus.
 */
const plainCell = (sentence: Sentence, language: string) =>
  closedCell(sentenceName(sentence, language));

/** Opens the same cell, and gives back its editor once it has focus. */
const openPlainCell = (
  user: RenderedTable['user'],
  sentence: Sentence,
  language: string,
) => openCell(user, sentenceName(sentence, language));

/**
 * The formatted-text cell of the first item under `stage`, in `language`'s
 * column, as it is before it has focus.
 */
const formattedCell = (stage: string, language: string) =>
  screen.getByRole('button', {
    name: cellName(stage, 'Configure content', language),
  });

/** The same cell's editor, which focus opens in it. */
const formattedEditor = async (stage: string, language: string) => {
  const editor = await screen.findByRole('textbox', {
    name: cellName(stage, 'Configure content', language),
  });
  await waitFor(() => expect(editor).toHaveFocus());
  return editor;
};

/** Every button in the cell that `inCell` is in, by its name. */
const buttonsIn = (inCell: HTMLElement) =>
  within(tableCellOf(inCell))
    .queryAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent);

const pageContent = (host: Rendered['host'], stageIndex: number): unknown => {
  const stage = host.protocol.getSnapshot().protocol.stages[stageIndex];
  return stage && 'content' in stage ? stage.content : undefined;
};

// Each group's heading is a row header too, of its group of rows.
const rowHeaders = () =>
  screen
    .getAllByRole('rowheader')
    .filter((header) => header.getAttribute('scope') === 'row');

/**
 * The name of a row: its header's text without the tag that says the row
 * needs translating.
 */
const rowName = (header: HTMLElement) =>
  header.firstElementChild?.textContent ?? '';

/** What the protocol has for `sentence`, in each language. */
const savedSentence = (host: Rendered['host'], sentence: Sentence) => {
  const nickname =
    host.protocol.getSnapshot().protocol.codebook.node?.[PERSON]?.variables?.[
      testVariableId('nickname')
    ];
  return nickname?.type === 'text'
    ? nickname.validation?.pattern?.[sentence]
    : undefined;
};

const shownCount = () => screen.getByText(/^Showing /);

/**
 * Presses Save and waits for it to finish: Save checks the protocol it would
 * write before writing it, which takes a moment.
 */
const save = async (user: Rendered['user']) => {
  const button = screen.getByRole('button', { name: 'Save' });
  await user.click(button);
  await waitFor(() => expect(button).toBeEnabled());
};

const ONLY_ENGLISH =
  'This is the only translation, and it is in English. Add a translation in another language before clearing it.';

const filterMenu = () =>
  screen.getByRole('combobox', { name: 'Translations to show' });

/**
 * English stops being one of the protocol's languages, so its column goes
 * while one of its cells still has focus, without that cell ever being left.
 */
const dropEnglish = (host: RenderedTable['host']) =>
  act(async () => {
    await host.edit({
      type: 'replaceProtocol',
      base: host.protocol.getSnapshot().revision,
      protocol: {
        ...trilingual,
        localization: { defaultLocale: 'fr', locales: ['fr', 'es'] },
      },
    });
  });

describe('TranslationTable', () => {
  it('lists a node type’s custom label, and each option of a dynamic attribute, as one row each', () => {
    const NICKNAME = testId('dynamic/nickname');
    const AGE_GROUP = testId('dynamic/age-group');
    const CHILD = testId('option/child');
    const ADULT = testId('option/adult');
    const protocol = structuredClone(trilingual);
    const person = protocol.codebook.node?.[PERSON];
    if (person === undefined) throw new Error('expected the person type');
    person.label = { en: '*Someone*', es: '*Alguien*' };
    const ageGroup = categoricalDynamicAttribute({
      id: AGE_GROUP,
      name: 'Age group',
      options: [
        { id: CHILD, label: { en: 'Child' }, value: 'child' },
        { id: ADULT, label: { en: 'Adult' }, value: 'adult' },
      ],
      rule: {
        id: testId('rule/age-group'),
        type: 'node',
        options: { type: PERSON, operator: 'EXISTS' },
      },
      about: 'node',
    });
    person.conditions = ageGroup.conditions;
    person.dynamicAttributes = {
      ...ageGroup.dynamicAttributes,
      // Of a type without options, so it has no text to translate.
      [NICKNAME]: {
        name: 'Nickname',
        type: 'number',
        value: { number: 3 },
      },
    };
    renderTable(protocol);

    const headers = rowHeaders().map(rowName);
    expect(headers.filter((header) => header === 'Label')).toHaveLength(1);
    expect(
      headers.filter((header) => header?.startsWith('Dynamic attribute ›')),
    ).toEqual([
      'Dynamic attribute › Age group › Option 1 label',
      'Dynamic attribute › Age group › Option 2 label',
    ]);
  });

  it('draws the starting label of a node type as conditional text, with the functions that it uses', () => {
    renderTable();

    const row = rowHeaders()
      .find((header) => rowName(header) === 'Label')
      ?.closest('tr');
    if (!row) throw new Error('expected the label row');
    const english = within(row).getAllByRole('cell')[0];
    if (!english) throw new Error('expected the English cell');
    for (const placeholder of [
      'Find attribute (name)',
      'Find attribute (label)',
      'Node number',
      // Conditional text, as any text with conditional text is drawn: each version
      // headed by the rule that chooses it, the second as Else if.
      'Conditional text',
      'If Find attribute (name) has an answer',
      'Else if Find attribute (label) has an answer',
      'Otherwise',
    ]) {
      expect(english).toHaveTextContent(placeholder);
    }
    // Not a nested version for each case of each answer.
    expect(within(english).queryByText(/has no answer/)).toBeNull();
    // Not the names that validation messages give the same arguments.
    expect(within(row).queryByText('Question label')).toBeNull();
    expect(within(row).queryByText(/other question/)).toBeNull();
  });

  it('underlines the name in a group heading as other links are underlined', () => {
    render(<NativeLink href="/">Another link</NativeLink>);
    const label = screen.getByRole('link', {
      name: 'Another link',
    }).firstElementChild;
    renderTable();

    for (const name of ['Person', 'Welcome']) {
      expect(
        screen.getByRole('link', { name }).firstElementChild,
      ).toHaveAttribute('class', label?.className);
    }
  });

  it('lists a row per text under its stage, and a column per language in alphabetical order', () => {
    renderTable();

    expect(
      screen.getAllByRole('columnheader').map((header) => header.textContent),
    ).toEqual([
      'Location',
      expect.stringMatching(/^EnglishDefault/),
      expect.stringMatching(/^French/),
      expect.stringMatching(/^Spanish/),
    ]);

    expect(rowHeaders().map(rowName)).toEqual([
      // The content of each page. A stage's name is not translated.
      'Configure content',
      'Configure content',
      // The person type's label, which it starts with, its one answer option
      // and the two sentences of its text pattern.
      'Label',
      'closeness › Option 1 label',
      'nickname › Must match a regular expression › Hint',
      'nickname › Must match a regular expression › Error message',
      // The words the interview itself shows, which Network Canvas supplies
      // in all three languages.
      'Interview navigation › Exit interview button',
      'Interview navigation › Exit interview explanation',
      'Interview navigation › Back button',
      'Interview navigation › Continue button',
      'Interview navigation › Exit failed message',
      'Interview navigation › Text size field',
      'Interview navigation › Language field',
      // Words only an interviewer sees, held by every protocol.
      'Interviewer controls › Exit review button',
      'Interviewer controls › Exit review question',
      'Interviewer controls › Exit review explanation',
      'Interviewer controls › Show screen question',
      'Interviewer controls › Hidden screen explanation',
      'Interviewer controls › Screen outside the interview path explanation',
      'Interviewer controls › Show screen button',
      'Buttons › Cancel button',
      'Buttons › Copy button',
      'Buttons › Copied message',
      'Messages › Screen could not be displayed message',
      'Messages › Error message',
      'Search › Search field',
      'Search › No results message',
    ]);
    expect(
      screen.getByRole('rowheader', { name: 'Interview wording' }),
    ).toBeInTheDocument();
    // Each group is headed by its stage's name or its type's name, linking to
    // where it is edited.
    expect(
      screen.getByRole('rowheader', {
        name: 'Stage · Welcome · Information',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Person' })).toHaveAttribute(
      'href',
      expect.stringContaining('codebook'),
    );

    // An empty cell shows what participants see instead.
    const frenchTitle = plainCell('hint', 'French');
    expect(frenchTitle).toHaveAccessibleDescription(
      'Letters Not translated yet. Participants see it in English, unless their browser also lists a language that has a translation.',
    );
    expect(
      screen.getByText(/^\* Unless the participant’s browser/),
    ).toBeInTheDocument();
  });

  // Every cell is edited in the rich text editor. Only the toolbar of a text
  // of several lines has Undo and Redo: a text of one line is taken back with
  // the keys. Text that cannot be formatted is offered nothing that formats
  // it, and a plain one-line string has no toolbar at all.
  it.each([
    {
      row: sentenceName('hint', 'Spanish'),
      kind: 'a plain one-line string',
      controls: [],
    },
    {
      row: /closeness › Option 1 label English$/,
      kind: 'a one-line string that can be bold or italic',
      controls: ['Bold', 'Italic', 'Insert'],
    },
    {
      row: /^Interview wording Interview navigation › Back button English$/,
      kind: 'plain wording of the interview, which can show values',
      controls: ['Insert'],
      offered: ['Attribute', 'Conditional text'],
    },
    {
      row: /^Stage · Welcome .*Configure content Spanish$/,
      kind: 'formatted text of several lines',
      controls: [
        'Bold',
        'Italic',
        'List',
        'Add link',
        'Insert',
        'Undo',
        'Redo',
      ],
      multiline: true,
    },
    {
      row: /node type Label English$/,
      kind: 'the starting label, a line with conditional text',
      controls: ['Bold', 'Italic', 'Insert'],
    },
  ])(
    'edits $kind with the controls that it can use, and takes its changes back',
    async ({ row, controls, offered, multiline = false }) => {
      const { user } = renderTable();

      const editor = await openCell(user, row);
      const toolbar = within(tableCellOf(editor)).queryByRole('toolbar');
      const names =
        toolbar === null
          ? []
          : within(toolbar)
              .getAllByRole('button')
              .map(
                (button) =>
                  button.getAttribute('aria-label') ?? button.textContent,
              );
      // The text style control is named for the style of the line.
      expect(names.filter((name) => !name?.startsWith('Text style'))).toEqual(
        controls,
      );
      if (multiline) {
        // Nothing to undo or redo yet.
        for (const name of ['Undo', 'Redo'] as const) {
          expect(historyButton(editor, name)).toHaveAttribute(
            'aria-disabled',
            'true',
          );
        }
      }
      if (offered !== undefined) {
        // Nothing but values and wording chosen by one can be put in.
        await user.click(
          within(cellToolbar(editor)).getByRole('button', { name: 'Insert' }),
        );
        const items = await screen.findAllByRole('menuitem');
        expect(items).toHaveLength(offered.length);
        for (const [index, name] of offered.entries()) {
          expect(items[index]).toHaveTextContent(new RegExp(`^${name}`));
        }
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        act(() => editor.focus());
      }
      if (controls.length === 0 || offered !== undefined) {
        // Typing suggests no emoji.
        await user.keyboard(' :smil');
        await expect(
          screen.findByRole('listbox', {}, { timeout: 500 }),
        ).rejects.toThrow();
      }

      // Undo takes back a change made before the cell was left, once the
      // cell is opened again.
      await user.keyboard('x');
      expect(isMarkedUnsaved(editor)).toBe(true);
      await openCell(user, sentenceName('hint', 'English'));
      expect(isMarkedUnsaved(closedCell(row))).toBe(true);
      const reopened = await openCell(user, row);
      if (multiline) await user.click(historyButton(reopened, 'Undo'));
      else await pressUndo(user, reopened);
      expect(isMarkedUnsaved(reopened)).toBe(false);
    },
  );

  it('puts back with Undo the formatted string as the protocol spells it, though the editor spells it differently', async () => {
    // Italics spelled with asterisks, which the editor writes with
    // underscores.
    const spelled = structuredClone(trilingual);
    const closeness =
      spelled.codebook.node?.[PERSON]?.variables?.[testVariableId('closeness')];
    const option =
      closeness !== undefined && 'options' in closeness
        ? closeness.options?.[0]
        : undefined;
    if (typeof option !== 'object' || option === null) {
      throw new Error('The variable has no option.');
    }
    option.label = { en: 'Close', es: '*Cercano*' };
    const { form, user } = renderTable(spelled);
    const row = /closeness › Option 1 label Spanish$/;

    await openCell(user, row);
    await user.keyboard('x');
    await openCell(user, sentenceName('hint', 'English'));
    const reopened = await openCell(user, row);
    await pressUndo(user, reopened);

    expect(isMarkedUnsaved(reopened)).toBe(false);
    const field = [...form().getState().fields.values()].find(
      (held) => !isEqual(held.value, held.initialValue),
    );
    expect(field).toBeUndefined();
  });

  it('marks every cell as typed in its column’s language, so nothing typed there is laid out by guesswork', () => {
    renderTable();
    const cells = [...document.querySelectorAll('td[lang]')];
    expect(cells.length).toBeGreaterThan(0);
    for (const element of cells) {
      expect(element).toHaveAttribute('data-typed-language');
    }
  });

  it('keeps a translation in the table until the table is saved', async () => {
    const { host, onSaved, user } = renderTable();
    const before = host.protocol.getSnapshot().protocol;

    await user.type(await openPlainCell(user, 'hint', 'French'), 'Lettres');
    await user.keyboard('{Escape}');
    expect(host.protocol.getSnapshot().protocol).toBe(before);
    expect(
      await closedCellOnceLeft(sentenceName('hint', 'French')),
    ).toHaveAccessibleDescription('Lettres');

    await save(user);
    expect(savedSentence(host, 'hint')).toEqual({
      en: 'Letters',
      es: 'Letras',
      fr: 'Lettres',
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('saves every change at once, which one undo takes back', async () => {
    const { host, user } = renderTable();
    const before = host.protocol.getSnapshot().protocol;

    await user.type(await openPlainCell(user, 'hint', 'French'), 'Lettres');
    await user.type(
      await openPlainCell(user, 'errorMessage', 'French'),
      'Utilisez',
    );
    await save(user);
    expect(savedSentence(host, 'hint')).toEqual({
      en: 'Letters',
      es: 'Letras',
      fr: 'Lettres',
    });
    expect(savedSentence(host, 'errorMessage')).toEqual({
      en: 'Use letters',
      fr: 'Utilisez',
    });

    await act(() => host.history.undo());
    expect(host.protocol.getSnapshot().protocol).toEqual(before);
  });

  it('saves nothing, and closes, when nothing was changed', async () => {
    const { host, onSaved, user } = renderTable();
    const before = host.protocol.getSnapshot().protocol;

    await openPlainCell(user, 'hint', 'Spanish');
    await user.keyboard('{Escape}');
    await save(user);

    expect(host.protocol.getSnapshot().protocol).toBe(before);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('leaves the cell on Escape, keeping the change', async () => {
    const { host, user } = renderTable();
    const before = host.protocol.getSnapshot().protocol;

    const spanish = await openPlainCell(user, 'hint', 'Spanish');
    await user.type(spanish, ' y espacios');
    await user.keyboard('{Escape}');
    const closed = await closedCellOnceLeft(sentenceName('hint', 'Spanish'));
    expect(tableCellOf(closed)).not.toContainElement(
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null,
    );
    expect(closed).toHaveAccessibleDescription('Letras y espacios');
    // Marked as not saved yet, with no button of its own besides the one
    // that opens it.
    expect(isMarkedUnsaved(closed)).toBe(true);
    expect(buttonsIn(closed)).toHaveLength(1);
    expect(host.protocol.getSnapshot().protocol).toBe(before);

    await save(user);
    expect(savedSentence(host, 'hint')).toEqual({
      en: 'Letters',
      es: 'Letras y espacios',
    });
  });

  it('moves to the next row with Enter from a one-line string', async () => {
    const { user } = renderTable();

    await openPlainCell(user, 'hint', 'French');
    await user.keyboard('{Enter}');

    await editorWithFocus(sentenceName('errorMessage', 'French'));
  });

  it('leaves Enter to the list at the caret of a one-line string while one is open', async () => {
    const { user } = renderTable();
    const editor = await openCell(user, /closeness › Option 1 label English$/);

    await user.type(editor, ' /emo');
    const list = await screen.findByRole('listbox', { name: 'Insert' });
    expect(
      within(list).getByRole('option', { name: /^Emoji/ }),
    ).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Enter}');

    // Enter picks Emoji, which opens its menu, and the cell is still edited.
    const emoji = await screen.findByRole('dialog', { name: 'Insert emoji' });
    await within(emoji).findAllByRole('option');
    expect(editor).toBeInTheDocument();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(editor).toHaveFocus());
    expect(editor).toHaveTextContent(/^Close \S+$/);
    expect(editor).not.toHaveTextContent('/emo');
    // Putting the emoji in focuses the editor again in the next frame, which
    // would take the focus back from the row that Enter moves to.
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));

    // With no list open, Enter moves to the next row.
    await user.keyboard('{Enter}');
    await waitFor(() => expect(editor).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveFocus());
  });

  it('undoes and redoes the changes to a one-line cell with the keys', async () => {
    const { host, user } = renderTable();
    const before = host.protocol.getSnapshot().protocol;

    const spanish = await openPlainCell(user, 'hint', 'Spanish');
    // Nothing to undo yet.
    await pressUndo(user, spanish);
    expect(spanish).toHaveTextContent(/^Letras$/);
    expect(isMarkedUnsaved(spanish)).toBe(false);
    await user.type(spanish, ' y espacios');
    expect(isMarkedUnsaved(spanish)).toBe(true);

    await pressUndo(user, spanish);
    expect(spanish).toHaveTextContent(/^Letras$/);
    expect(isMarkedUnsaved(spanish)).toBe(false);
    await pressRedo(user, spanish);
    expect(spanish).toHaveTextContent(/^Letras y espacios$/);
    expect(isMarkedUnsaved(spanish)).toBe(true);
    await pressUndo(user, spanish);

    await save(user);
    expect(host.protocol.getSnapshot().protocol).toBe(before);
  });

  it('undoes the changes to a cell that was left, once the cell is opened again', async () => {
    const { host, user } = renderTable();

    await user.type(
      await openPlainCell(user, 'hint', 'Spanish'),
      ' y espacios',
    );
    await user.type(
      await openPlainCell(user, 'errorMessage', 'French'),
      'Utilisez',
    );
    const spanish = await openPlainCell(user, 'hint', 'Spanish');
    expect(spanish).toHaveTextContent(/^Letras y espacios$/);

    // Back to what the protocol has, in one step, and forward again.
    await pressUndo(user, spanish);
    expect(spanish).toHaveTextContent(/^Letras$/);
    expect(isMarkedUnsaved(spanish)).toBe(false);
    // There is nothing left to undo.
    await pressUndo(user, spanish);
    expect(spanish).toHaveTextContent(/^Letras$/);
    await pressRedo(user, spanish);
    expect(spanish).toHaveTextContent(/^Letras y espacios$/);
    await pressUndo(user, spanish);

    // The other cell keeps its change: each cell undoes only its own.
    await save(user);
    expect(savedSentence(host, 'hint')).toEqual({
      en: 'Letters',
      es: 'Letras',
    });
    expect(savedSentence(host, 'errorMessage')).toEqual({
      en: 'Use letters',
      fr: 'Utilisez',
    });
  });

  it('removes a translation that is cleared, rather than storing it empty', async () => {
    const { host, user } = renderTable();

    await user.clear(await openPlainCell(user, 'hint', 'Spanish'));
    await save(user);

    expect(savedSentence(host, 'hint')).toEqual({ en: 'Letters' });
  });

  it('says why the only translation a text has cannot be cleared, once its cell is left', async () => {
    const { user } = renderTable();

    await user.clear(await openPlainCell(user, 'errorMessage', 'English'));
    expect(screen.queryByText(ONLY_ENGLISH)).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(await screen.findByText(ONLY_ENGLISH)).toBeInTheDocument();
    const english = plainCell('errorMessage', 'English');
    expect(english).toHaveAttribute('aria-invalid', 'true');
    expect(english).toHaveAccessibleDescription(
      `Not translated into any language. ${ONLY_ENGLISH}`,
    );
  });

  it('says that a string is not translated in Architect’s language and direction, in a column of another', async () => {
    // The name of the stage is kept apart from the English words around it.
    const label = '\u2068مرحبا\u2069';
    const { user } = renderTable({
      ...trilingual,
      localization: { defaultLocale: 'ar', locales: ['ar', 'en'] },
      stages: [
        {
          id: createProtocolObjectId(),
          type: 'Information',
          label: 'مرحبا',
          content: { ar: 'اقرأ هذا أولا' },
        },
      ],
    });

    await user.clear(
      await openCell(user, cellName(label, 'Configure content', 'Arabic')),
    );
    await user.keyboard('{Escape}{Escape}');
    const arabic = await closedCellOnceLeft(
      cellName(label, 'Configure content', 'Arabic'),
    );
    const cell = tableCellOf(arabic);
    expect(cell).toHaveAttribute('dir', 'rtl');
    // English, left to right, so that its full stop stays at its end.
    const note = within(cell).getByText('Not translated into any language.');
    expect(note.closest('[lang]')).toHaveAttribute('lang', 'en');
    expect(note.closest('[dir]')).toHaveAttribute('dir', 'ltr');
  });

  it('describes an empty cell to a screen reader in English, whatever Architect’s language is', async () => {
    renderTable(trilingual, { interfaceLocale: 'ar' });
    // Named in Arabic, Architect's language, which sets the stage's name
    // and each step of the row's name apart from the words around them.
    const frenchTitle = await closedCellOnceLeft(
      /Welcome.*⁨Configure content⁩ الفرنسية$/,
    );
    const description = within(tableCellOf(frenchTitle)).getByText(
      /^Not translated yet\./,
    );
    expect(description).toHaveTextContent(
      'Not translated yet. Participants see it in English, unless their browser also lists a language that has a translation.',
    );
    expect(description).toHaveAttribute('lang', 'en');
  });

  it('refuses to save while a cell cannot be saved, and takes focus to it', async () => {
    const { host, onSaved, user } = renderTable();
    const before = host.protocol.getSnapshot().protocol;

    await user.type(await openPlainCell(user, 'hint', 'French'), 'Lettres');
    await user.clear(await openPlainCell(user, 'errorMessage', 'English'));
    await save(user);

    expect(host.protocol.getSnapshot().protocol).toBe(before);
    expect(onSaved).not.toHaveBeenCalled();
    await editorWithFocus(sentenceName('errorMessage', 'English'));
    expect(screen.getByText(ONLY_ENGLISH)).toBeInTheDocument();
  });

  it('lets the only translation be cleared once another is written', async () => {
    const { host, user } = renderTable();

    await user.clear(await openPlainCell(user, 'errorMessage', 'English'));
    await user.keyboard('{Escape}');
    expect(await screen.findByText(ONLY_ENGLISH)).toBeInTheDocument();

    await user.type(
      await openPlainCell(user, 'errorMessage', 'French'),
      'Utilisez',
    );
    await waitFor(() =>
      expect(screen.queryByText(ONLY_ENGLISH)).not.toBeInTheDocument(),
    );

    await save(user);
    expect(savedSentence(host, 'errorMessage')).toEqual({ fr: 'Utilisez' });
  });

  it('treats text participants would not see as no translation', async () => {
    const { host, onSaved, user } = renderTable();

    // Saved as no translation, as the protocol would read it.
    await openPlainCell(user, 'hint', 'French');
    await user.paste('\u200B');
    await save(user);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(savedSentence(host, 'hint')).toEqual({
      en: 'Letters',
      es: 'Letras',
    });
  });

  it('keeps a one-line text on one line, whatever is typed or pasted into it', async () => {
    const { host, user } = renderTable();

    const french = await openPlainCell(user, 'errorMessage', 'French');
    // A line break typed is nothing, and lines pasted are joined by a
    // space.
    await user.keyboard('Utilisez{Shift>}{Enter}{/Shift}');
    await user.paste(' des\nlettres');
    expect(french).toHaveAttribute('aria-multiline', 'false');
    await save(user);
    expect(savedSentence(host, 'errorMessage')).toEqual({
      en: 'Use letters',
      fr: 'Utilisez des lettres',
    });
  });

  it('does not count text participants would not see as another translation', async () => {
    const { user } = renderTable();

    await openPlainCell(user, 'errorMessage', 'French');
    await user.paste('\u200B');
    await user.clear(await openPlainCell(user, 'errorMessage', 'English'));
    await user.keyboard('{Escape}');

    expect(await screen.findByText(ONLY_ENGLISH)).toBeInTheDocument();
  });

  it('saves a change in a row the search has since hidden', async () => {
    const { host, user } = renderTable();

    await user.type(
      await openPlainCell(user, 'errorMessage', 'French'),
      'Utilisez',
    );
    await user.type(
      screen.getByRole('searchbox', { name: 'Search translations' }),
      'letras',
    );
    expect(rowHeaders()).toHaveLength(1);

    await save(user);
    expect(savedSentence(host, 'errorMessage')).toEqual({
      en: 'Use letters',
      fr: 'Utilisez',
    });
  });

  it('shows a refused cell the search and the hidden languages had taken away', async () => {
    const { user } = renderTable();

    await user.clear(await openPlainCell(user, 'errorMessage', 'English'));
    await user.type(
      screen.getByRole('searchbox', { name: 'Search translations' }),
      'letras',
    );
    await user.click(screen.getByRole('button', { name: /^Languages/ }));
    await user.click(
      await screen.findByRole('menuitemcheckbox', { name: 'English' }),
    );
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('button', {
        name: sentenceName('errorMessage', 'English'),
      }),
    ).not.toBeInTheDocument();

    await save(user);
    await editorWithFocus(sentenceName('errorMessage', 'English'));
  });

  it('says above the table when a change can no longer be saved', async () => {
    const { host, onSaved, user } = renderTable();

    await user.type(await openPlainCell(user, 'hint', 'English'), '!');
    await dropEnglish(host);
    const before = host.protocol.getSnapshot().protocol;
    await save(user);

    expect(
      await screen.findByText(
        'This translation cannot be saved, because the wording it belongs to, or its language, has been removed from the protocol.',
      ),
    ).toBeInTheDocument();
    expect(host.protocol.getSnapshot().protocol).toBe(before);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('finds texts by a translation shown, or by the stage or type they belong to', async () => {
    const { user } = renderTable();
    const search = screen.getByRole('searchbox', {
      name: 'Search translations',
    });

    await user.type(search, 'letras');
    expect(shownCount()).toHaveTextContent('Showing 1 of 27 strings');
    expect(rowHeaders().map(rowName)).toEqual([
      'nickname › Must match a regular expression › Hint',
    ]);

    await user.clear(search);
    await user.type(search, 'thanks');
    expect(shownCount()).toHaveTextContent('Showing 1 of 27 strings');

    await user.clear(search);
    await user.type(search, 'nothing like this');
    expect(
      screen.getByText('Nothing matches your search.'),
    ).toBeInTheDocument();
  });

  it('shows only the texts missing a translation into any language shown', async () => {
    const { host, user } = renderTable();

    expect(filterMenu()).toHaveDisplayValue('All translations');
    expect(shownCount()).toHaveTextContent('Showing 27 of 27 strings');
    await user.selectOptions(filterMenu(), 'Missing in any shown language');

    // Neither page's content is translated into every language.
    expect(shownCount()).toHaveTextContent('Showing 6 of 27 strings');
    expect(rowHeaders().map(rowName)).toEqual([
      'Configure content',
      'Configure content',
      'Label',
      'closeness › Option 1 label',
      'nickname › Must match a regular expression › Hint',
      'nickname › Must match a regular expression › Error message',
    ]);
    const thanks = screen
      .getByRole('link', { name: 'Thanks' })
      .closest('tbody');
    expect(thanks).not.toBeNull();
    if (thanks) {
      expect(
        within(thanks)
          .getAllByRole('rowheader')
          .filter((header) => header.getAttribute('scope') === 'row'),
      ).toHaveLength(1);
    }
    // Kept in the address, which a link to the table can carry.
    expect(host.places.at(-1)).toEqual({
      page: 'translations',
      missing: { kind: 'any' },
    });

    await user.selectOptions(filterMenu(), 'All translations');
    expect(shownCount()).toHaveTextContent('Showing 27 of 27 strings');
    expect(host.places.at(-1)).toEqual({
      page: 'translations',
      missing: { kind: 'all' },
    });
  });

  it('shows only the texts missing a translation into one language', async () => {
    const { host, user } = renderTable();

    await user.selectOptions(filterMenu(), 'Missing Spanish');

    // The second stage's content, the label and the pattern's error message.
    expect(shownCount()).toHaveTextContent('Showing 3 of 27 strings');
    expect(screen.getByRole('link', { name: 'Thanks' })).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Welcome' }),
    ).not.toBeInTheDocument();
    expect(host.places.at(-1)).toEqual({
      page: 'translations',
      missing: { kind: 'language', locale: 'es' },
    });

    await user.selectOptions(filterMenu(), 'Missing English');
    expect(
      screen.getByText('Everything is translated into English.'),
    ).toBeInTheDocument();
  });

  it('opens on the texts a link asks for', () => {
    renderTable(trilingual, {
      place: { missing: { kind: 'language', locale: 'es' } },
    });

    expect(filterMenu()).toHaveDisplayValue('Missing Spanish');
    expect(shownCount()).toHaveTextContent('Showing 3 of 27 strings');
  });

  it('opens on one language beside the default language when a link asks for it', () => {
    renderTable(trilingual, {
      place: { missing: { kind: 'all' }, focusedLocale: 'es' },
    });

    expect(
      screen.getAllByRole('columnheader').map((header) => header.textContent),
    ).toEqual([
      'Location',
      expect.stringMatching(/^EnglishDefault/),
      expect.stringMatching(/^Spanish/),
    ]);
    expect(filterMenu()).toHaveDisplayValue('All translations');
  });

  it('keeps the column of the language whose gaps a link lists beside the one it opens on', () => {
    renderTable(trilingual, {
      place: {
        missing: { kind: 'language', locale: 'fr' },
        focusedLocale: 'es',
      },
    });

    expect(
      screen.getAllByRole('columnheader').map((header) => header.textContent),
    ).toEqual([
      'Location',
      expect.stringMatching(/^EnglishDefault/),
      expect.stringMatching(/^French/),
      expect.stringMatching(/^Spanish/),
    ]);
  });

  it('shows every language when a link asks for one the protocol does not have', () => {
    renderTable(trilingual, {
      place: { missing: { kind: 'all' }, focusedLocale: 'de' },
    });

    expect(screen.getAllByRole('columnheader')).toHaveLength(4);
  });

  it('opens on every text when a link asks for a language the protocol does not have', () => {
    renderTable(trilingual, {
      place: { missing: { kind: 'language', locale: 'de' } },
    });

    expect(filterMenu()).toHaveDisplayValue('All translations');
    expect(shownCount()).toHaveTextContent('Showing 27 of 27 strings');
  });

  it('shows the column of the language whose gaps it lists', async () => {
    const { user } = renderTable();
    const languageNames = () =>
      screen
        .getAllByRole('columnheader')
        .slice(1)
        .map((header) => header.textContent);

    await user.click(screen.getByRole('button', { name: /^Languages/ }));
    await user.click(
      await screen.findByRole('menuitemcheckbox', { name: 'Spanish' }),
    );
    await user.keyboard('{Escape}');
    expect(languageNames()).toEqual([
      expect.stringMatching(/^English/),
      expect.stringMatching(/^French/),
    ]);

    await user.selectOptions(filterMenu(), 'Missing Spanish');
    expect(languageNames()).toEqual([
      expect.stringMatching(/^English/),
      expect.stringMatching(/^French/),
      expect.stringMatching(/^Spanish/),
    ]);

    // Hiding it again lists the gaps in the languages still shown.
    await user.click(screen.getByRole('button', { name: /^Languages/ }));
    await user.click(
      await screen.findByRole('menuitemcheckbox', { name: 'Spanish' }),
    );
    expect(filterMenu()).toHaveDisplayValue('Missing in any shown language');
  });

  describe('formatted text', () => {
    it('shows the text as participants see it until the cell has focus', () => {
      renderTable();

      const spanish = formattedCell('Welcome', 'Spanish');
      expect(spanish).toHaveAccessibleDescription('Lea esto primero');
      const english = formattedCell('Welcome', 'English').closest('td');
      expect(english?.querySelector('strong')).toHaveTextContent('this');
      expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
    });

    it('is edited in its cell, with its toolbar, and kept until the table is saved', async () => {
      const { host, user } = renderTable();
      const before = host.protocol.getSnapshot().protocol;

      await user.click(formattedCell('Welcome', 'French'));
      const editor = await formattedEditor('Welcome', 'French');
      const cellElement = editor.closest('td');
      expect(cellElement).toHaveAttribute('lang', 'fr');
      expect(
        cellElement && within(cellElement).getByRole('toolbar'),
      ).toBeInTheDocument();

      await user.type(editor, 'Lisez');
      await openPlainCell(user, 'hint', 'Spanish');
      expect(
        await closedCellOnceLeft(
          cellName('Welcome', 'Configure content', 'French'),
        ),
      ).toHaveAccessibleDescription('Lisez');
      expect(host.protocol.getSnapshot().protocol).toBe(before);

      await save(user);
      expect(pageContent(host, 0)).toEqual({
        en: 'Read **this** first',
        es: 'Lea esto primero',
        fr: 'Lisez',
      });
    });

    it('leaves the cell on Escape, keeping the change', async () => {
      const { host, user } = renderTable();
      const before = host.protocol.getSnapshot().protocol;

      await user.click(formattedCell('Welcome', 'Spanish'));
      const editor = await formattedEditor('Welcome', 'Spanish');
      await user.type(editor, ' ahora');
      // The first Escape selects the block that the caret is in, as it does
      // in the stage editor's text; the next leaves the cell.
      await user.keyboard('{Escape}');
      expect(editor).toBeInTheDocument();
      await user.keyboard('{Escape}');

      await waitFor(() =>
        expect(screen.queryByRole('toolbar')).not.toBeInTheDocument(),
      );
      const closed = formattedCell('Welcome', 'Spanish');
      expect(closed).toHaveAccessibleDescription('Lea esto primero ahora');
      expect(closed.closest('td')).not.toContainElement(
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
      );
      expect(isMarkedUnsaved(closed)).toBe(true);
      expect(buttonsIn(closed)).toHaveLength(1);
      expect(host.protocol.getSnapshot().protocol).toBe(before);

      await save(user);
      expect(pageContent(host, 0)).toEqual({
        en: 'Read **this** first',
        es: 'Lea esto primero ahora',
      });
    });

    it('puts away its own list with Escape before Escape leaves the cell', async () => {
      const { user } = renderTable();

      await user.click(formattedCell('Welcome', 'French'));
      const editor = await formattedEditor('Welcome', 'French');
      await user.type(editor, 'Merci :smi');
      await screen.findByRole('listbox', { name: 'Emoji suggestions' });
      await user.keyboard('{Escape}');

      await waitFor(() =>
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument(),
      );
      expect(editor).toHaveFocus();
      // Then the block that the caret is in, and then the cell is left.
      await user.keyboard('{Escape}');
      expect(editor).toHaveFocus();
      await user.keyboard('{Escape}');
      await waitFor(() =>
        expect(screen.queryByRole('toolbar')).not.toBeInTheDocument(),
      );
      expect(formattedCell('Welcome', 'French')).toHaveAccessibleDescription(
        'Merci :smi',
      );
    });

    it('undoes and redoes its changes with the Undo and Redo buttons of its toolbar', async () => {
      const { host, user } = renderTable();
      const before = host.protocol.getSnapshot().protocol;

      await user.click(formattedCell('Welcome', 'Spanish'));
      const editor = await formattedEditor('Welcome', 'Spanish');
      await user.type(editor, ' ahora');
      expect(isMarkedUnsaved(editor)).toBe(true);
      await user.click(historyButton(editor, 'Undo'));
      expect(editor).toHaveTextContent(/^Lea esto primero$/);
      expect(isMarkedUnsaved(editor)).toBe(false);
      await user.click(historyButton(editor, 'Redo'));
      expect(editor).toHaveTextContent(/^Lea esto primero ahora$/);
      await user.click(historyButton(editor, 'Undo'));

      await save(user);
      expect(host.protocol.getSnapshot().protocol).toBe(before);
    });

    it('undoes the changes to a cell that was left, once the cell is opened again', async () => {
      const { host, user } = renderTable();
      const before = host.protocol.getSnapshot().protocol;

      await user.click(formattedCell('Welcome', 'Spanish'));
      await user.type(await formattedEditor('Welcome', 'Spanish'), ' ahora');
      await openPlainCell(user, 'errorMessage', 'English');
      await user.click(
        await closedCellOnceLeft(
          cellName('Welcome', 'Configure content', 'Spanish'),
        ),
      );
      const editor = await formattedEditor('Welcome', 'Spanish');
      expect(editor).toHaveTextContent(/^Lea esto primero ahora$/);

      await user.click(historyButton(editor, 'Undo'));
      expect(editor).toHaveTextContent(/^Lea esto primero$/);
      expect(isMarkedUnsaved(editor)).toBe(false);

      await save(user);
      expect(host.protocol.getSnapshot().protocol).toBe(before);
    });

    it('moves to the next row on Ctrl+Enter', async () => {
      const { host, user } = renderTable();

      await user.click(formattedCell('Welcome', 'French'));
      const editor = await formattedEditor('Welcome', 'French');
      await user.type(editor, 'Lisez');
      await user.keyboard('{Control>}{Enter}{/Control}');

      // The next row is the next stage's content.
      await editorWithFocus(cellName('Thanks', 'Configure content', 'French'));
      await save(user);
      expect(pageContent(host, 0)).toEqual({
        en: 'Read **this** first',
        es: 'Lea esto primero',
        fr: 'Lisez',
      });
    });

    it('leaves by Tab through its toolbar to the next cell', async () => {
      const { user } = renderTable();

      await user.click(formattedCell('Welcome', 'French'));
      const editor = await formattedEditor('Welcome', 'French');
      await user.type(editor, 'Lisez');
      // The toolbar comes before the text.
      await user.tab({ shift: true });
      expect(cellToolbar(editor)).toContainElement(
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
      );
      // Still being edited while focus is in its toolbar.
      expect(editor).toBeInTheDocument();
      await user.tab();
      expect(editor).toHaveFocus();
      await user.tab();

      // The next cell is formatted text too, so focus opens its editor.
      await formattedEditor('Welcome', 'Spanish');
      expect(formattedCell('Welcome', 'French')).toHaveAccessibleDescription(
        'Lisez',
      );
    });

    it('edits a text with the editor its field declares, whatever its translations hold', async () => {
      const { user } = renderTable();

      // An Information screen's text is declared several lines, so a text
      // that is one line for now still gets links, headings and lists.
      await user.click(formattedCell('Welcome', 'French'));
      const stageEditor = await formattedEditor('Welcome', 'French');
      const stageCell = stageEditor.closest('td');
      expect(stageCell).not.toBeNull();
      const stageToolbar = within(stageCell as HTMLElement).getByRole(
        'toolbar',
      );
      expect(
        within(stageToolbar).getByRole('button', { name: 'Add link' }),
      ).toBeInTheDocument();
      expect(
        within(stageToolbar).getByRole('button', { name: 'List' }),
      ).toBeInTheDocument();

      const name =
        /^Interview wording Messages › Screen could not be displayed message English$/;
      await user.click(screen.getByRole('button', { name }));
      const editor = await screen.findByRole('textbox', { name });
      const errorCell = editor.closest('td');
      expect(errorCell).not.toBeNull();
      const toolbar = within(errorCell as HTMLElement).getByRole('toolbar');
      expect(
        within(toolbar).getByRole('button', { name: 'Add link' }),
      ).toBeInTheDocument();
      expect(
        within(toolbar).getByRole('button', { name: 'List' }),
      ).toBeInTheDocument();
    });

    it('keeps the heading of an Information text that is only a heading through an edit', async () => {
      const welcome = structuredClone(trilingual);
      const [first] = welcome.stages;
      if (first?.type !== 'Information')
        throw new Error('No Information stage');
      first.content = { en: '## Welcome', fr: '## Bienvenue' };
      const { host, user } = renderTable(welcome);

      await user.click(formattedCell('Welcome', 'English'));
      const editor = await formattedEditor('Welcome', 'English');
      expect(editor.querySelector('h2')).toHaveTextContent('Welcome');
      await user.type(editor, '!');
      await openPlainCell(user, 'hint', 'Spanish');
      await save(user);

      expect(pageContent(host, 0)).toEqual({
        en: '## Welcome!',
        fr: '## Bienvenue',
      });
    });

    it('draws a one-line text in a paragraph, as each paragraph of several lines', () => {
      const census = {
        ...structuredClone(trilingual),
        codebook: {
          ...structuredClone(trilingual.codebook),
          edge: { knows: { name: 'Knows', color: 'edge-color-seq-1' } },
        },
        stages: [
          ...structuredClone(trilingual.stages),
          {
            id: 'census',
            type: 'DyadCensus',
            label: 'Census',
            prompts: [
              {
                id: 'knows',
                text: { en: 'Do they *know* each other?' },
                createEdge: 'knows',
                nodeTypes: ['person'],
              },
            ],
          },
        ],
      } as unknown as CurrentProtocol;
      renderTable(census);

      // The welcome page's text, which its field holds as several lines.
      const [bold] = screen.getAllByText('this');
      const page = bold?.closest('p');
      expect(page).not.toBeNull();
      // The prompt's own cell, and the French cell that shows it in English.
      const prompts = screen.getAllByText('Do they', { exact: false });
      expect(prompts.length).toBeGreaterThan(0);
      for (const prompt of prompts) {
        expect(prompt.closest('p')?.className).toBe(page?.className);
      }
    });

    it('edits a prompt as one line, even where a translation holds a line break', async () => {
      const census = {
        ...structuredClone(trilingual),
        codebook: {
          ...structuredClone(trilingual.codebook),
          edge: { [KNOWS]: { name: 'Knows', color: 'edge-color-seq-1' } },
        },
        stages: [
          {
            id: createProtocolObjectId(),
            type: 'DyadCensus',
            label: 'Census',
            prompts: [
              {
                id: createProtocolObjectId(),
                text: { en: 'Who knows\neach other?' },
                createEdge: KNOWS,
                nodeTypes: [PERSON],
              },
            ],
          },
        ],
      } as unknown as CurrentProtocol;
      renderTable(census);

      const promptCell = screen.getByRole('button', {
        name: /^Stage · Census .* English$/,
      });
      const promptTd = promptCell.closest('td');
      expect(promptTd).not.toBeNull();
      await userEvent.setup().click(promptCell);
      const editor = await within(promptTd as HTMLElement).findByRole(
        'textbox',
      );
      expect(editor).toHaveAttribute('aria-multiline', 'false');
      const toolbar = within(promptTd as HTMLElement).getByRole('toolbar');
      expect(
        within(toolbar).queryByRole('button', { name: 'List' }),
      ).toBeNull();
      expect(
        within(toolbar).queryByRole('button', { name: 'Add link' }),
      ).toBeNull();
    });

    it('says why the only translation cannot be cleared, and Save opens it again', async () => {
      const { host, user } = renderTable();
      const before = host.protocol.getSnapshot().protocol;

      await user.click(formattedCell('Thanks', 'English'));
      const editor = await formattedEditor('Thanks', 'English');
      await user.clear(editor);
      await openPlainCell(user, 'errorMessage', 'English');
      expect(await screen.findByText(ONLY_ENGLISH)).toBeInTheDocument();
      expect(formattedCell('Thanks', 'English')).toHaveAttribute(
        'aria-invalid',
        'true',
      );

      await save(user);
      expect(host.protocol.getSnapshot().protocol).toBe(before);
      await formattedEditor('Thanks', 'English');
    });
  });
});
