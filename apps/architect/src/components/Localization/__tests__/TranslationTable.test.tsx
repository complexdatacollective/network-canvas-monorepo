import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isEqual } from 'es-toolkit';
import { afterEach, describe, expect, it } from 'vitest';

import {
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import { createProtocolObjectId } from '@codaco/protocol-validation';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';
import { timelineActions } from '~/ducks/middleware/timeline';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { getProtocol } from '~/selectors/protocol';

import {
  cellToolbar,
  closedCell,
  closedCellOnceLeft,
  editorWithFocus,
  historyButton,
  isMarkedUnsaved,
  openCell,
  type RenderedTable,
  renderTranslationTable,
  tableCellOf,
} from './renderTranslationTable';

// French is missing the welcome name and content, both thanks texts and the
// person type's one answer option; Spanish is missing only the thanks texts,
// which exist only in English.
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
      label: { en: 'Welcome', es: 'Bienvenida' },
      content: { en: 'Read **this** first', es: 'Lea esto primero' },
    },
    {
      id: createProtocolObjectId(),
      type: 'Information',
      label: { en: 'Thanks' },
      content: { en: 'See you **soon**' },
    },
  ],
};

const renderTable = (
  protocol: CurrentProtocol = trilingual,
  options?: Parameters<typeof renderTranslationTable>[1],
) => renderTranslationTable(protocol, options);

type Rendered = RenderedTable;

const cellName = (stage: string, row: string, language: string) =>
  new RegExp(`^Stage ${stage} .*\\b${row} ${language}$`);

/**
 * The plain-text cell of `row` under `stage`, in `language`'s column, as it
 * is before it has focus.
 */
const plainCell = (stage: string, row: string, language: string) =>
  closedCell(cellName(stage, row, language));

/** Opens the same cell, and gives back its editor once it has focus. */
const openPlainCell = (
  user: RenderedTable['user'],
  stage: string,
  row: string,
  language: string,
) => openCell(user, cellName(stage, row, language));

/**
 * The formatted-text cell of the first item under `stage`, in `language`'s
 * column, as it is before it has focus.
 */
const formattedCell = (stage: string, language: string) =>
  screen.getByRole('button', {
    name: cellName(stage, 'Content', language),
  });

/** The same cell's editor, which focus opens in it. */
const formattedEditor = async (stage: string, language: string) => {
  const editor = await screen.findByRole('textbox', {
    name: cellName(stage, 'Content', language),
  });
  await waitFor(() => expect(editor).toHaveFocus());
  return editor;
};

/** Every button in the cell that `inCell` is in, by its name. */
const buttonsIn = (inCell: HTMLElement) =>
  within(tableCellOf(inCell))
    .queryAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent);

const pageContent = (store: Rendered['store'], stageIndex: number): unknown => {
  const stage = getProtocol(store.getState())?.stages[stageIndex];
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

const stageName = (store: Rendered['store'], index: number) =>
  getProtocol(store.getState())?.stages[index]?.label;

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
const dropEnglish = (store: RenderedTable['store']) =>
  act(() => {
    store.dispatch(
      setActiveProtocol({
        ...structuredClone(trilingual),
        localization: { defaultLocale: 'fr', locales: ['fr', 'es'] },
      }),
    );
  });

describe('TranslationTable', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('lists a node type’s custom Label and each dynamic attribute as one row of text each', () => {
    const NICKNAME = testTypeId('nickname');
    const protocol = structuredClone(trilingual);
    const person = protocol.codebook.node?.[PERSON];
    if (person === undefined) throw new Error('expected the person type');
    person.label = { en: '*Someone*', es: '*Alguien*' };
    person.dynamicAttributes = {
      [NICKNAME]: { name: 'Nickname', text: { en: 'Pal' } },
    };
    renderTable(protocol);

    const headers = rowHeaders().map(rowName);
    expect(headers).toContain('Label');
    expect(headers).toContain('Dynamic attribute › Nickname');
    // One row each: neither has versions of its own.
    expect(headers.filter((header) => header === 'Label')).toHaveLength(1);
    expect(
      headers.filter((header) => header?.startsWith('Dynamic attribute ›')),
    ).toHaveLength(1);
  });

  it('draws the default label of a node as text with inline logic: one If … else, with the functions that it uses', () => {
    renderTable();

    const row = rowHeaders()
      .find((header) => rowName(header) === 'Messages › Default node label')
      ?.closest('tr');
    if (!row) throw new Error('expected the default node label row');
    const english = within(row).getAllByRole('cell')[0];
    if (!english) throw new Error('expected the English cell');
    for (const placeholder of [
      'Find attribute (name)',
      'Find attribute (label)',
      'Node number',
      // One If … else, as any text with inline logic is drawn: each version
      // headed by the rule that chooses it, the second as Else if.
      'If … else',
      'If: Find attribute (name) has an answer',
      'Else if: Find attribute (label) has an answer',
      'Otherwise',
    ]) {
      expect(within(english).getAllByText(placeholder).length).toBeGreaterThan(
        0,
      );
    }
    // Not a nested version for each case of each answer.
    expect(within(english).queryByText(/has no answer/)).toBeNull();
    // Not the names that validation messages give the same arguments.
    expect(within(row).queryByText('Question label')).toBeNull();
    expect(within(row).queryByText(/other question/)).toBeNull();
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
      // Welcome: label and the page's content.
      'Stage name',
      'Content',
      // Thanks: label and the page's content.
      'Stage name',
      'Content',
      // The person type's one answer option.
      'closeness › Option 1 label',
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
      'Messages › Default node label',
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
        name: 'Stage 1 · Welcome · Information',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Person' })).toHaveAttribute(
      'href',
      expect.stringContaining('codebook'),
    );

    // An empty cell shows what participants see instead.
    const frenchTitle = plainCell('1', 'Stage name', 'French');
    expect(frenchTitle).toHaveAccessibleDescription(
      'Welcome Not translated yet. Participants see it in English, unless their browser also lists a language that has a translation.',
    );
    expect(
      screen.getByText(/^\* Unless the participant’s browser/),
    ).toBeInTheDocument();
  });

  // Every cell is edited in the rich text editor, whose toolbar has Undo and
  // Redo. Text that cannot be formatted is offered nothing that formats it.
  it.each([
    {
      row: /^Stage 1 .*Stage name Spanish$/,
      kind: 'a plain one-line string',
      formats: false,
    },
    {
      row: /closeness › Option 1 label English$/,
      kind: 'a one-line string that can be bold or italic',
      formats: true,
    },
    {
      row: /^Interview wording Interview navigation › Back button English$/,
      kind: 'plain wording of the interview, which can show values',
      formats: false,
      values: true,
    },
    {
      row: /^Stage 1 .*Content Spanish$/,
      kind: 'formatted text of several lines',
      formats: true,
    },
    {
      row: /^Interview wording Messages › Default node label English$/,
      kind: 'the default Label, a line with inline logic',
      formats: true,
    },
  ])(
    'edits $kind with Undo and Redo in its toolbar',
    async ({ row, formats, values = false }) => {
      const { user } = renderTable();

      const editor = await openCell(user, row);
      const toolbar = cellToolbar(editor);
      const names = within(toolbar)
        .getAllByRole('button')
        .map(
          (button) => button.getAttribute('aria-label') ?? button.textContent,
        );
      expect(names.slice(0, 2)).toEqual(['Undo', 'Redo']);
      for (const name of ['Undo', 'Redo']) {
        // Nothing to undo or redo yet.
        expect(within(toolbar).getByRole('button', { name })).toHaveAttribute(
          'aria-disabled',
          'true',
        );
      }
      const formatting = within(toolbar).queryAllByRole('button', {
        name: /^(Bold|Italic|Add link|Bullet list|Numbered list)$/,
      });
      if (formats) expect(formatting.length).toBeGreaterThan(0);
      else {
        expect(formatting).toEqual([]);
        // Besides Undo and Redo, only what puts in a value that the string
        // can show, or wording chosen by one: nothing else puts anything in,
        // typed or from the toolbar.
        expect(names).not.toContain('Insert emoji');
        expect(names).toEqual(
          values ? ['Undo', 'Redo', 'Attribute', 'Logic'] : ['Undo', 'Redo'],
        );
        await user.keyboard(' :smil');
        await expect(
          screen.findByRole('listbox', {}, { timeout: 500 }),
        ).rejects.toThrow();
      }

      // Its Undo takes back a change made before the cell was left, once
      // the cell is opened again.
      await user.keyboard('x');
      expect(isMarkedUnsaved(editor)).toBe(true);
      await openCell(user, /^Stage 1 .*Stage name English$/);
      expect(isMarkedUnsaved(closedCell(row))).toBe(true);
      const reopened = await openCell(user, row);
      await user.click(historyButton(reopened, 'Undo'));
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
    await openCell(user, /^Stage 1 .*Stage name English$/);
    const reopened = await openCell(user, row);
    await user.click(historyButton(reopened, 'Undo'));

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
    const { store, onSaved, user } = renderTable();
    const before = getProtocol(store.getState());

    await user.type(
      await openPlainCell(user, '1', 'Stage name', 'French'),
      'Bonjour',
    );
    await user.keyboard('{Escape}');
    expect(getProtocol(store.getState())).toBe(before);
    expect(
      await closedCellOnceLeft(cellName('1', 'Stage name', 'French')),
    ).toHaveAccessibleDescription('Bonjour');

    await save(user);
    expect(stageName(store, 0)).toEqual({
      en: 'Welcome',
      es: 'Bienvenida',
      fr: 'Bonjour',
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('saves every change at once, which one undo takes back', async () => {
    const { store, user } = renderTable();
    const before = getProtocol(store.getState());

    await user.type(
      await openPlainCell(user, '1', 'Stage name', 'French'),
      'Bonjour',
    );
    await user.type(
      await openPlainCell(user, '2', 'Stage name', 'French'),
      'Merci',
    );
    await save(user);
    expect(stageName(store, 0)).toEqual({
      en: 'Welcome',
      es: 'Bienvenida',
      fr: 'Bonjour',
    });
    expect(stageName(store, 1)).toEqual({ en: 'Thanks', fr: 'Merci' });

    act(() => {
      store.dispatch(timelineActions.undo());
    });
    expect(getProtocol(store.getState())).toEqual(before);
  });

  it('saves nothing, and closes, when nothing was changed', async () => {
    const { store, onSaved, user } = renderTable();
    const before = getProtocol(store.getState());

    await openPlainCell(user, '1', 'Stage name', 'Spanish');
    await user.keyboard('{Escape}');
    await save(user);

    expect(getProtocol(store.getState())).toBe(before);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('leaves the cell on Escape, keeping the change', async () => {
    const { store, user } = renderTable();
    const before = getProtocol(store.getState());

    const spanish = await openPlainCell(user, '1', 'Stage name', 'Spanish');
    await user.type(spanish, ' amigos');
    await user.keyboard('{Escape}');
    const closed = await closedCellOnceLeft(
      cellName('1', 'Stage name', 'Spanish'),
    );
    expect(tableCellOf(closed)).not.toContainElement(
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null,
    );
    expect(closed).toHaveAccessibleDescription('Bienvenida amigos');
    // Marked as not saved yet, with no button of its own besides the one
    // that opens it.
    expect(isMarkedUnsaved(closed)).toBe(true);
    expect(buttonsIn(closed)).toHaveLength(1);
    expect(getProtocol(store.getState())).toBe(before);

    await save(user);
    expect(stageName(store, 0)).toEqual({
      en: 'Welcome',
      es: 'Bienvenida amigos',
    });
  });

  it('undoes and redoes the changes to a cell with the Undo and Redo buttons of its toolbar', async () => {
    const { store, user } = renderTable();
    const before = getProtocol(store.getState());

    const spanish = await openPlainCell(user, '1', 'Stage name', 'Spanish');
    expect(historyButton(spanish, 'Undo')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(isMarkedUnsaved(spanish)).toBe(false);
    await user.type(spanish, ' amigos');
    expect(isMarkedUnsaved(spanish)).toBe(true);

    await user.click(historyButton(spanish, 'Undo'));
    expect(spanish).toHaveTextContent(/^Bienvenida$/);
    expect(isMarkedUnsaved(spanish)).toBe(false);
    await user.click(historyButton(spanish, 'Redo'));
    expect(spanish).toHaveTextContent(/^Bienvenida amigos$/);
    expect(isMarkedUnsaved(spanish)).toBe(true);
    await user.click(historyButton(spanish, 'Undo'));

    await save(user);
    expect(getProtocol(store.getState())).toBe(before);
  });

  it('undoes the changes to a cell that was left, once the cell is opened again', async () => {
    const { store, user } = renderTable();

    await user.type(
      await openPlainCell(user, '1', 'Stage name', 'Spanish'),
      ' amigos',
    );
    await user.type(
      await openPlainCell(user, '2', 'Stage name', 'French'),
      'Merci',
    );
    const spanish = await openPlainCell(user, '1', 'Stage name', 'Spanish');
    expect(spanish).toHaveTextContent(/^Bienvenida amigos$/);

    // Back to what the protocol has, in one step, and forward again.
    await user.click(historyButton(spanish, 'Undo'));
    expect(spanish).toHaveTextContent(/^Bienvenida$/);
    expect(isMarkedUnsaved(spanish)).toBe(false);
    expect(historyButton(spanish, 'Undo')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(historyButton(spanish, 'Redo'));
    expect(spanish).toHaveTextContent(/^Bienvenida amigos$/);
    await user.click(historyButton(spanish, 'Undo'));

    // The other cell keeps its change: each cell undoes only its own.
    await save(user);
    expect(stageName(store, 0)).toEqual({ en: 'Welcome', es: 'Bienvenida' });
    expect(stageName(store, 1)).toEqual({ en: 'Thanks', fr: 'Merci' });
  });

  it('removes a translation that is cleared, rather than storing it empty', async () => {
    const { store, user } = renderTable();

    await user.clear(await openPlainCell(user, '1', 'Stage name', 'Spanish'));
    await save(user);

    expect(stageName(store, 0)).toEqual({ en: 'Welcome' });
  });

  it('says why the only translation a text has cannot be cleared, once its cell is left', async () => {
    const { user } = renderTable();

    await user.clear(await openPlainCell(user, '2', 'Stage name', 'English'));
    expect(screen.queryByText(ONLY_ENGLISH)).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(await screen.findByText(ONLY_ENGLISH)).toBeInTheDocument();
    const english = plainCell('2', 'Stage name', 'English');
    expect(english).toHaveAttribute('aria-invalid', 'true');
    expect(english).toHaveAccessibleDescription(
      `Not translated into any language. ${ONLY_ENGLISH}`,
    );
  });

  it('says that a string is not translated in Architect’s language and direction, in a column of another', async () => {
    const { user } = renderTable({
      ...trilingual,
      localization: { defaultLocale: 'ar', locales: ['ar', 'en'] },
      stages: [
        {
          id: createProtocolObjectId(),
          type: 'Information',
          label: { ar: 'مرحبا' },
          content: { ar: 'اقرأ هذا أولا' },
        },
      ],
    });

    await user.clear(await openPlainCell(user, '1', 'Stage name', 'Arabic'));
    await user.keyboard('{Escape}');
    const arabic = await closedCellOnceLeft(
      cellName('1', 'Stage name', 'Arabic'),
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
    // Named in Arabic, Architect's language, which sets the stage's number
    // and name, and each step of the row's name, apart from the words around
    // them.
    const frenchTitle = await closedCellOnceLeft(
      /Stage 1.*⁨Stage name⁩ الفرنسية$/,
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
    const { store, onSaved, user } = renderTable();
    const before = getProtocol(store.getState());

    await user.type(
      await openPlainCell(user, '1', 'Stage name', 'French'),
      'Bonjour',
    );
    await user.clear(await openPlainCell(user, '2', 'Stage name', 'English'));
    await save(user);

    expect(getProtocol(store.getState())).toBe(before);
    expect(onSaved).not.toHaveBeenCalled();
    await editorWithFocus(cellName('2', 'Stage name', 'English'));
    expect(screen.getByText(ONLY_ENGLISH)).toBeInTheDocument();
  });

  it('lets the only translation be cleared once another is written', async () => {
    const { store, user } = renderTable();

    await user.clear(await openPlainCell(user, '2', 'Stage name', 'English'));
    await user.keyboard('{Escape}');
    expect(await screen.findByText(ONLY_ENGLISH)).toBeInTheDocument();

    await user.type(
      await openPlainCell(user, '2', 'Stage name', 'French'),
      'Merci',
    );
    await waitFor(() =>
      expect(screen.queryByText(ONLY_ENGLISH)).not.toBeInTheDocument(),
    );

    await save(user);
    expect(stageName(store, 1)).toEqual({ fr: 'Merci' });
  });

  it('treats text participants would not see as no translation', async () => {
    const { store, onSaved, user } = renderTable();

    // Saved as no translation, as the protocol would read it.
    await openPlainCell(user, '1', 'Stage name', 'French');
    await user.paste('\u200B');
    await save(user);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(stageName(store, 0)).toEqual({ en: 'Welcome', es: 'Bienvenida' });
  });

  it('keeps a one-line text on one line, whatever is typed or pasted into it', async () => {
    const { store, user } = renderTable();

    const french = await openPlainCell(user, '2', 'Stage name', 'French');
    // A line break typed is nothing, and lines pasted are joined by a
    // space.
    await user.keyboard('Merci{Shift>}{Enter}{/Shift}');
    await user.paste(' beaucoup\nde fois');
    expect(french).toHaveAttribute('aria-multiline', 'false');
    await save(user);
    expect(stageName(store, 1)).toEqual({
      en: 'Thanks',
      fr: 'Merci beaucoup de fois',
    });
  });

  it('does not count text participants would not see as another translation', async () => {
    const { user } = renderTable();

    await openPlainCell(user, '2', 'Stage name', 'French');
    await user.paste('\u200B');
    await user.clear(await openPlainCell(user, '2', 'Stage name', 'English'));
    await user.keyboard('{Escape}');

    expect(await screen.findByText(ONLY_ENGLISH)).toBeInTheDocument();
  });

  it('saves a change in a row the search has since hidden', async () => {
    const { store, user } = renderTable();

    await user.type(
      await openPlainCell(user, '2', 'Stage name', 'French'),
      'Merci',
    );
    await user.type(
      screen.getByRole('searchbox', { name: 'Search translations' }),
      'bienvenida',
    );
    expect(rowHeaders()).toHaveLength(1);

    await save(user);
    expect(stageName(store, 1)).toEqual({ en: 'Thanks', fr: 'Merci' });
  });

  it('shows a refused cell the search and the hidden languages had taken away', async () => {
    const { user } = renderTable();

    await user.clear(await openPlainCell(user, '2', 'Stage name', 'English'));
    await user.type(
      screen.getByRole('searchbox', { name: 'Search translations' }),
      'bienvenida',
    );
    await user.click(screen.getByRole('button', { name: /^Languages/ }));
    await user.click(
      await screen.findByRole('menuitemcheckbox', { name: 'English' }),
    );
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('button', {
        name: cellName('2', 'Stage name', 'English'),
      }),
    ).not.toBeInTheDocument();

    await save(user);
    await editorWithFocus(cellName('2', 'Stage name', 'English'));
  });

  it('says above the table when a change can no longer be saved', async () => {
    const { store, onSaved, user } = renderTable();

    await user.type(
      await openPlainCell(user, '1', 'Stage name', 'English'),
      '!',
    );
    dropEnglish(store);
    const before = getProtocol(store.getState());
    await save(user);

    expect(
      await screen.findByText(
        'This translation cannot be saved, because the wording it belongs to, or its language, has been removed from the protocol.',
      ),
    ).toBeInTheDocument();
    expect(getProtocol(store.getState())).toBe(before);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('finds texts by a translation shown, or by the stage or type they belong to', async () => {
    const { user } = renderTable();
    const search = screen.getByRole('searchbox', {
      name: 'Search translations',
    });

    await user.type(search, 'bienvenida');
    expect(shownCount()).toHaveTextContent('Showing 1 of 27 strings');
    expect(rowHeaders().map(rowName)).toEqual(['Stage name']);

    await user.clear(search);
    await user.type(search, 'thanks');
    expect(shownCount()).toHaveTextContent('Showing 2 of 27 strings');

    await user.clear(search);
    await user.type(search, 'nothing like this');
    expect(
      screen.getByText('Nothing matches your search.'),
    ).toBeInTheDocument();
  });

  it('shows only the texts missing a translation into any language shown', async () => {
    const { user } = renderTable();

    expect(filterMenu()).toHaveDisplayValue('All translations');
    expect(shownCount()).toHaveTextContent('Showing 27 of 27 strings');
    await user.selectOptions(filterMenu(), 'Missing in any shown language');

    // Neither stage's name or content is translated into every language.
    expect(shownCount()).toHaveTextContent('Showing 5 of 27 strings');
    expect(rowHeaders().map(rowName)).toEqual([
      'Stage name',
      'Content',
      'Stage name',
      'Content',
      'closeness › Option 1 label',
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
      ).toHaveLength(2);
    }
    // Kept in the address, which a link to the table can carry.
    expect(window.location.search).toBe('?missing=any');

    await user.selectOptions(filterMenu(), 'All translations');
    expect(shownCount()).toHaveTextContent('Showing 27 of 27 strings');
    expect(window.location.search).toBe('');
  });

  it('shows only the texts missing a translation into one language', async () => {
    const { user } = renderTable();

    await user.selectOptions(filterMenu(), 'Missing Spanish');

    // The two of the second stage.
    expect(shownCount()).toHaveTextContent('Showing 2 of 27 strings');
    expect(screen.getByRole('link', { name: 'Thanks' })).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Welcome' }),
    ).not.toBeInTheDocument();
    expect(window.location.search).toBe('?missing=es');

    await user.selectOptions(filterMenu(), 'Missing English');
    expect(
      screen.getByText('Everything is translated into English.'),
    ).toBeInTheDocument();
  });

  it('opens on the texts a link asks for', () => {
    window.history.replaceState(
      null,
      '',
      '/protocol/localization?table=open&missing=es',
    );
    renderTable();

    expect(filterMenu()).toHaveDisplayValue('Missing Spanish');
    expect(shownCount()).toHaveTextContent('Showing 2 of 27 strings');
  });

  it('opens on one language beside the default language when a link asks for it', () => {
    window.history.replaceState(
      null,
      '',
      '/protocol/localization?table=open&language=es',
    );
    renderTable();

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
    window.history.replaceState(
      null,
      '',
      '/protocol/localization?table=open&missing=fr&language=es',
    );
    renderTable();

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
    window.history.replaceState(
      null,
      '',
      '/protocol/localization?table=open&language=de',
    );
    renderTable();

    expect(screen.getAllByRole('columnheader')).toHaveLength(4);
  });

  it('opens on every text when a link asks for a language the protocol does not have', () => {
    window.history.replaceState(
      null,
      '',
      '/protocol/localization?table=open&missing=de',
    );
    renderTable();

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

      const spanish = formattedCell('1', 'Spanish');
      expect(spanish).toHaveAccessibleDescription('Lea esto primero');
      const english = formattedCell('1', 'English').closest('td');
      expect(english?.querySelector('strong')).toHaveTextContent('this');
      expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
    });

    it('is edited in its cell, with its toolbar, and kept until the table is saved', async () => {
      const { store, user } = renderTable();
      const before = getProtocol(store.getState());

      await user.click(formattedCell('1', 'French'));
      const editor = await formattedEditor('1', 'French');
      const cellElement = editor.closest('td');
      expect(cellElement).toHaveAttribute('lang', 'fr');
      expect(
        cellElement && within(cellElement).getByRole('toolbar'),
      ).toBeInTheDocument();

      await user.type(editor, 'Lisez');
      await openPlainCell(user, '1', 'Stage name', 'Spanish');
      expect(
        await closedCellOnceLeft(cellName('1', 'Content', 'French')),
      ).toHaveAccessibleDescription('Lisez');
      expect(getProtocol(store.getState())).toBe(before);

      await save(user);
      expect(pageContent(store, 0)).toEqual({
        en: 'Read **this** first',
        es: 'Lea esto primero',
        fr: 'Lisez',
      });
    });

    it('leaves the cell on Escape, keeping the change', async () => {
      const { store, user } = renderTable();
      const before = getProtocol(store.getState());

      await user.click(formattedCell('1', 'Spanish'));
      const editor = await formattedEditor('1', 'Spanish');
      await user.type(editor, ' ahora');
      // The first Escape selects the block that the caret is in, as it does
      // in the stage editor's text; the next leaves the cell.
      await user.keyboard('{Escape}');
      expect(editor).toBeInTheDocument();
      await user.keyboard('{Escape}');

      await waitFor(() =>
        expect(screen.queryByRole('toolbar')).not.toBeInTheDocument(),
      );
      const closed = formattedCell('1', 'Spanish');
      expect(closed).toHaveAccessibleDescription('Lea esto primero ahora');
      expect(closed.closest('td')).not.toContainElement(
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
      );
      expect(isMarkedUnsaved(closed)).toBe(true);
      expect(buttonsIn(closed)).toHaveLength(1);
      expect(getProtocol(store.getState())).toBe(before);

      await save(user);
      expect(pageContent(store, 0)).toEqual({
        en: 'Read **this** first',
        es: 'Lea esto primero ahora',
      });
    });

    it('puts away its own list with Escape before Escape leaves the cell', async () => {
      const { user } = renderTable();

      await user.click(formattedCell('1', 'French'));
      const editor = await formattedEditor('1', 'French');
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
      expect(formattedCell('1', 'French')).toHaveAccessibleDescription(
        'Merci :smi',
      );
    });

    it('undoes and redoes its changes with the Undo and Redo buttons of its toolbar', async () => {
      const { store, user } = renderTable();
      const before = getProtocol(store.getState());

      await user.click(formattedCell('1', 'Spanish'));
      const editor = await formattedEditor('1', 'Spanish');
      await user.type(editor, ' ahora');
      expect(isMarkedUnsaved(editor)).toBe(true);
      await user.click(historyButton(editor, 'Undo'));
      expect(editor).toHaveTextContent(/^Lea esto primero$/);
      expect(isMarkedUnsaved(editor)).toBe(false);
      await user.click(historyButton(editor, 'Redo'));
      expect(editor).toHaveTextContent(/^Lea esto primero ahora$/);
      await user.click(historyButton(editor, 'Undo'));

      await save(user);
      expect(getProtocol(store.getState())).toBe(before);
    });

    it('undoes the changes to a cell that was left, once the cell is opened again', async () => {
      const { store, user } = renderTable();
      const before = getProtocol(store.getState());

      await user.click(formattedCell('1', 'Spanish'));
      await user.type(await formattedEditor('1', 'Spanish'), ' ahora');
      await openPlainCell(user, '2', 'Stage name', 'English');
      await user.click(
        await closedCellOnceLeft(cellName('1', 'Content', 'Spanish')),
      );
      const editor = await formattedEditor('1', 'Spanish');
      expect(editor).toHaveTextContent(/^Lea esto primero ahora$/);

      await user.click(historyButton(editor, 'Undo'));
      expect(editor).toHaveTextContent(/^Lea esto primero$/);
      expect(isMarkedUnsaved(editor)).toBe(false);

      await save(user);
      expect(getProtocol(store.getState())).toBe(before);
    });

    it('moves to the next row on Ctrl+Enter', async () => {
      const { store, user } = renderTable();

      await user.click(formattedCell('1', 'French'));
      const editor = await formattedEditor('1', 'French');
      await user.type(editor, 'Lisez');
      await user.keyboard('{Control>}{Enter}{/Control}');

      // The next row is the next stage's name.
      await editorWithFocus(cellName('2', 'Stage name', 'French'));
      await save(user);
      expect(pageContent(store, 0)).toEqual({
        en: 'Read **this** first',
        es: 'Lea esto primero',
        fr: 'Lisez',
      });
    });

    it('leaves by Tab through its toolbar to the next cell', async () => {
      const { user } = renderTable();

      await user.click(formattedCell('1', 'French'));
      const editor = await formattedEditor('1', 'French');
      await user.type(editor, 'Lisez');
      await user.tab();
      expect(editor.closest('td')).toContainElement(
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
      );
      // Still being edited while focus is in its toolbar.
      expect(editor).toBeInTheDocument();
      await user.tab();

      // The next cell is formatted text too, so focus opens its editor.
      await formattedEditor('1', 'Spanish');
      expect(formattedCell('1', 'French')).toHaveAccessibleDescription('Lisez');
    });

    it('edits a text with the editor its field declares, whatever its translations hold', async () => {
      const { user } = renderTable();

      // An Information screen's text is declared several lines, so a text
      // that is one line for now still gets links, headings and lists.
      await user.click(formattedCell('1', 'French'));
      const stageEditor = await formattedEditor('1', 'French');
      const stageCell = stageEditor.closest('td');
      expect(stageCell).not.toBeNull();
      const stageToolbar = within(stageCell as HTMLElement).getByRole(
        'toolbar',
      );
      expect(
        within(stageToolbar).getByRole('button', { name: 'Add link' }),
      ).toBeInTheDocument();
      expect(
        within(stageToolbar).getByRole('button', { name: 'Bullet list' }),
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
        within(toolbar).getByRole('button', { name: 'Bullet list' }),
      ).toBeInTheDocument();
    });

    it('keeps the heading of an Information text that is only a heading through an edit', async () => {
      const welcome = structuredClone(trilingual);
      const [first] = welcome.stages;
      if (first?.type !== 'Information')
        throw new Error('No Information stage');
      first.content = { en: '## Welcome', fr: '## Bienvenue' };
      const { store, user } = renderTable(welcome);

      await user.click(formattedCell('1', 'English'));
      const editor = await formattedEditor('1', 'English');
      expect(editor.querySelector('h2')).toHaveTextContent('Welcome');
      await user.type(editor, '!');
      await openPlainCell(user, '1', 'Stage name', 'Spanish');
      await save(user);

      expect(pageContent(store, 0)).toEqual({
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
            label: { en: 'Census' },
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
            label: { en: 'Census' },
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
        name: /^Stage 1 (?!.*Stage name).* English$/,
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
        within(toolbar).queryByRole('button', { name: 'Bullet list' }),
      ).toBeNull();
      expect(
        within(toolbar).queryByRole('button', { name: 'Add link' }),
      ).toBeNull();
    });

    it('says why the only translation cannot be cleared, and Save opens it again', async () => {
      const { store, user } = renderTable();
      const before = getProtocol(store.getState());

      await user.click(formattedCell('2', 'English'));
      const editor = await formattedEditor('2', 'English');
      await user.clear(editor);
      await openPlainCell(user, '2', 'Stage name', 'English');
      expect(await screen.findByText(ONLY_ENGLISH)).toBeInTheDocument();
      expect(formattedCell('2', 'English')).toHaveAttribute(
        'aria-invalid',
        'true',
      );

      await save(user);
      expect(getProtocol(store.getState())).toBe(before);
      await formattedEditor('2', 'English');
    });
  });
});
