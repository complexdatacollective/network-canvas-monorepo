import { act, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import {
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import type { renderStageEditor } from '../../../testing/renderStageEditor.tsx';

type Harness = ReturnType<typeof renderStageEditor>;

/**
 * The form's editor, found by its label: 'Form content' in English, or the
 * label in the interface language that the editor was rendered in.
 */
export const formEditor = (label = 'Form content') =>
  screen.findByRole('textbox', { name: label });

/** The frame of the block for `fieldId`. */
export const blockFor = (editor: HTMLElement, fieldId: string): HTMLElement => {
  const frame = editor.querySelector<HTMLElement>(
    `[data-field-id="${fieldId}"]`,
  );
  if (frame === null) throw new Error(`The form has no field "${fieldId}".`);
  return frame;
};

/**
 * Puts the caret in a field's question, as a click there does in a browser.
 * jsdom has no layout, so the editor cannot find a clicked position: the
 * caret is placed through the document's selection, which the editor reads.
 */
export const caretInQuestion = async (
  harness: Harness,
  editor: HTMLElement,
  fieldId: string,
  offset = 0,
) => {
  const label = blockFor(editor, fieldId).querySelector<HTMLElement>(
    '[data-field-label]',
  );
  if (label === null) throw new Error(`Field "${fieldId}" has no question.`);
  await harness.user.click(label);
  const node = label.firstChild ?? label;
  act(() => {
    const selection = document.getSelection();
    selection?.removeAllRanges();
    const range = document.createRange();
    range.setStart(node, Math.min(offset, node.textContent?.length ?? 0));
    range.collapse(true);
    selection?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await waitFor(() => {
    if (!label.contains(document.getSelection()?.anchorNode ?? null)) {
      throw new Error('The caret did not reach the question.');
    }
  });
};

/**
 * Puts the caret at the end of the first paragraph of the form's text, as a
 * click there does in a browser (see `caretInQuestion`).
 */
export const caretAtEndOfFirstParagraph = async (
  harness: Harness,
  editor: HTMLElement,
) => {
  const paragraph = editor.querySelector<HTMLElement>(':scope > p');
  const text = paragraph?.firstChild;
  if (paragraph === null || text === null || text === undefined) {
    throw new Error('The form has no paragraph of text.');
  }
  await harness.user.click(paragraph);
  act(() => {
    const selection = document.getSelection();
    selection?.removeAllRanges();
    const range = document.createRange();
    range.setStart(text, text.textContent?.length ?? 0);
    range.collapse(true);
    selection?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await waitFor(() => {
    if (!paragraph.contains(document.getSelection()?.anchorNode ?? null)) {
      throw new Error('The caret did not reach the paragraph.');
    }
  });
};

/** Selects a field the way the keyboard does: Escape from its question. */
export const selectField = async (
  harness: Harness,
  editor: HTMLElement,
  fieldId: string,
) => {
  await caretInQuestion(harness, editor, fieldId);
  await harness.user.keyboard('{Escape}');
  await waitFor(() =>
    expect(blockFor(editor, fieldId)).toHaveAttribute('data-selected'),
  );
};

/**
 * The shelf of a field, open on `name`: 'Field settings', 'Input control' or
 * 'Choose an attribute'. A field's settings, its input control and the
 * attribute list of a new field are shown in its shelf, the last row of its
 * box.
 */
const fieldShelf = (name: string) => screen.findByRole('group', { name });

/** The settings of the selected field, in its shelf. */
export const fieldSettings = async () =>
  within(await fieldShelf('Field settings'));

/** The settings button in the tab of the field `fieldId`. */
export const settingsButtonOf = (editor: HTMLElement, fieldId: string) =>
  within(blockFor(editor, fieldId)).findByRole('button', {
    name: 'Field settings',
  });

/** The delete button in the tab of the field `fieldId`. */
export const deleteButtonOf = (editor: HTMLElement, fieldId: string) =>
  within(blockFor(editor, fieldId)).findByRole('button', {
    name: 'Delete field',
  });

/**
 * Opens a field's settings the way the keyboard does: Escape from its
 * question selects the field, and Enter on it presses the settings button in
 * its tab. Selecting a field opens nothing on its own.
 */
export const openFieldSettings = async (
  harness: Harness,
  editor: HTMLElement,
  fieldId: string,
) => {
  await selectField(harness, editor, fieldId);
  await settingsButtonOf(editor, fieldId);
  await harness.user.keyboard('{Enter}');
  return fieldSettings();
};

/**
 * The attribute list of a new field (or of a field whose attribute is
 * missing), in the field's shelf: the element that names the field it is
 * for (`data-field-insert-picker`).
 */
export const insertPicker = async (): Promise<HTMLElement> => {
  const shelf = await fieldShelf('Choose an attribute');
  return waitFor(() => {
    const list = shelf.querySelector<HTMLElement>('[data-field-insert-picker]');
    if (list === null) throw new Error('The shelf shows no attribute list.');
    return list;
  });
};

/** Whether no field's shelf shows an attribute list. */
export const noInsertPicker = () =>
  expect(
    screen.queryByRole('group', { name: 'Choose an attribute' }),
  ).toBeNull();

/** The row of the attribute list for the attribute named `name`. */
export const attributeRow = async (name: string) => {
  const picker = within(await insertPicker());
  const row = picker
    .getAllByRole('option')
    .find((option) => option.textContent?.startsWith(name));
  if (row === undefined) throw new Error(`The list does not offer "${name}".`);
  return row;
};

/** Switches the editing language through the menu above the form. */
export const editIn = async (harness: Harness, language: RegExp) => {
  const [trigger] = screen.getAllByRole('button', {
    name: /Editing language/,
  });
  if (trigger === undefined) throw new Error('There is no language menu.');
  await harness.user.click(trigger);
  await harness.user.click(
    await screen.findByRole('menuitemradio', { name: language }),
  );
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
};

/** Puts in a new field from the Field button, and answers with its list. */
export const newFieldPicker = async (harness: Harness) => {
  const editor = await formEditor();
  await harness.user.click(editor);
  await harness.user.click(screen.getByRole('button', { name: 'Field' }));
  return insertPicker();
};

const pickerRows = (picker: HTMLElement) => [
  ...picker.querySelectorAll<HTMLElement>('[role="option"][data-attribute-id]'),
];

/** The attributes the list offers, by id. */
export const offeredIn = (picker: HTMLElement): string[] =>
  pickerRows(picker)
    .filter((row) => row.dataset.unavailable === undefined)
    .flatMap((row) => row.dataset.attributeId ?? []);

/**
 * Why the list will not let `attributeId` be chosen. A field picker shows the
 * reason once the attribute is chosen (`FIELD_PICKER_UNAVAILABLE_DISPLAY`),
 * so it is chosen first.
 */
export const reasonIn = async (
  harness: Harness,
  picker: HTMLElement,
  attributeId: string,
): Promise<string> => {
  const row = pickerRows(picker).find(
    (candidate) => candidate.dataset.attributeId === attributeId,
  );
  if (row?.dataset.unavailable === undefined) {
    throw new Error(`The list does not refuse "${attributeId}".`);
  }
  await harness.user.click(row);
  const reason = await waitFor(() => {
    const shown = row.querySelector('[id$="-reason"]');
    if (shown === null) throw new Error('The list shows no reason.');
    return shown;
  });
  return reason.textContent ?? '';
};

/**
 * Chooses `attributeId` in a new field's list, and answers with the field's
 * id once the list has gone and the caret is in the field's question.
 */
export const chooseIn = async (
  harness: Harness,
  picker: HTMLElement,
  attributeId: string,
): Promise<string> => {
  const fieldId = picker.getAttribute('data-field-insert-picker') ?? '';
  const row = picker.querySelector<HTMLElement>(
    `[role="option"][data-attribute-id="${attributeId}"]:not([data-unavailable])`,
  );
  if (row === null)
    throw new Error(`The list does not offer "${attributeId}".`);
  await harness.user.click(row);
  const editor = await formEditor();
  await waitFor(() => {
    noInsertPicker();
    expect(editor).toHaveFocus();
    const anchor = document.getSelection()?.anchorNode ?? null;
    const label = blockFor(editor, fieldId).querySelector('[data-field-label]');
    expect(label?.contains(anchor)).toBe(true);
  });
  return fieldId;
};

/**
 * The button over the input control of the field `fieldId`, which opens its
 * list of input controls.
 */
export const controlTriggerOf = (
  editor: HTMLElement,
  fieldId: string,
): HTMLElement => {
  const trigger = blockFor(editor, fieldId).querySelector<HTMLElement>(
    '[data-field-control-trigger]',
  );
  if (trigger === null) {
    throw new Error(`The field "${fieldId}" has no input control to choose.`);
  }
  return trigger;
};

/** A field's shelf, open on its input control. */
export const controlPopup = async () =>
  within(await fieldShelf('Input control'));

/** Opens the shelf of `fieldId` on its input control by clicking its control. */
export const openControlPopup = async (
  harness: Harness,
  editor: HTMLElement,
  fieldId: string,
) => {
  await harness.user.click(controlTriggerOf(editor, fieldId));
  return controlPopup();
};

/**
 * The select of the input control popup `popup`, found by its label:
 * 'Input control' in English, or the label in the interface language that
 * the editor was rendered in.
 */
export const controlSelectIn = (
  popup: ReturnType<typeof within>,
  label = 'Input control',
) => popup.getByRole('combobox', { name: label });

/** Opens the list of input controls of the popup `popup`. */
export const openControlList = async (
  harness: Harness,
  popup: ReturnType<typeof within>,
  label?: string,
) => {
  await harness.user.click(controlSelectIn(popup, label));
  return within(await screen.findByRole('listbox'));
};

/** Chooses the input control `name` in the popup `popup`. */
export const chooseControl = async (
  harness: Harness,
  popup: ReturnType<typeof within>,
  name: string,
) => {
  const list = await openControlList(harness, popup);
  await harness.user.click(list.getByRole('option', { name }));
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Gives the fixture's `age` attribute the input control a form needs.
 *
 * The fixture collects `age` on no form, so it has no control, and the
 * protocol refuses a form field whose attribute has none. A test whose form
 * already contains an `age` field calls this first, as a collaborator's
 * revision would arrive: read what it changed with `waitFor`/`findBy`. A test
 * that puts `age` on the form through the editor needs none: a field that
 * takes an attribute with no control gives it its type's first.
 */
export const giveAgeAControl = (harness: Harness): void => {
  const person = fixtureTypeId('node', 'person');
  const age = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');
  const section =
    harness.protocolSections()[
      sectionId({ kind: 'codebookNode', typeId: person })
    ];
  const variables = isRecord(section?.variables) ? section.variables : {};
  const held = variables[age];
  harness.receiveCodebookUpdate({
    node: {
      [person]: {
        ...section,
        variables: {
          ...variables,
          [age]: { ...(isRecord(held) ? held : {}), component: 'Number' },
        },
      },
    },
  });
};
