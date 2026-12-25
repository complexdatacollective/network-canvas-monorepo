import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  type CurrentProtocol,
  dynamicValueNameFor,
  fieldBlockMarkdown,
} from '@codaco/protocol-validation';
import { getProtocol } from '~/selectors/protocol';

import { readCellValue, translationFieldName } from '../cellNames';
import { dynamicValuesProtocol } from './dynamicValuesProtocol';
import {
  isMarkedUnsaved,
  openCell,
  pressRedo,
  pressUndo,
  type RenderedTable,
  renderTranslationTable,
} from './renderTranslationTable';

const SAM = testId('condition/sam');
const SAM_NAME = dynamicValueNameFor({ kind: 'condition', conditionId: SAM });
const PERSON = testTypeId('person');
const LABEL_VALUE = dynamicValueNameFor({ kind: 'label', role: 'node' });
const LABEL_POPOVER = 'Label of Person nodes';
const NICKNAME = testVariableId('nickname');

const nameRule = (value: string) => ({
  id: testId(`rule/${value}`),
  type: 'ego',
  options: {
    attribute: testVariableId('firstName'),
    operator: 'EXACTLY',
    value,
  },
});

/** Whether the participant is Sam, or Samuel. */
const SAM_CONDITION = {
  join: 'OR',
  rules: [nameRule('Sam'), nameRule('Samuel')],
};

const NAME_FIELD = testId('field/first-name');

/**
 * A form about each person whose one question shows the person's label and
 * then conditional text: one version where the participant is Sam, and another
 * for everyone else.
 */
const protocol = (() => {
  const base = dynamicValuesProtocol({ en: 'Welcome' });
  const field = {
    id: NAME_FIELD,
    variable: NICKNAME,
    prompt: {
      en: `About {${LABEL_VALUE}}. {${SAM_NAME}, select, true {What do you call them, Sam?} other {What do you call them?}}`,
    },
  };
  const content = fieldBlockMarkdown(NAME_FIELD);
  return {
    ...base,
    codebook: {
      ...base.codebook,
      ego: {
        variables: {
          [testVariableId('firstName')]: {
            name: 'first_name',
            type: 'text',
            component: 'Text',
          },
        },
      },
      node: {
        [PERSON]: {
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {
            [NICKNAME]: { name: 'nickname', type: 'text', component: 'Text' },
          },
          label: { en: 'Friend' },
        },
      },
    },
    stages: [
      {
        id: testId('stage/about'),
        type: 'AlterForm',
        label: 'About each person',
        subject: { entity: 'node', types: [PERSON] },
        conditions: { [SAM]: SAM_CONDITION },
        form: { content: { en: content }, fields: [field] },
      },
    ],
  } as unknown as CurrentProtocol;
})();

const CELL = /› Question English$/;
const FIELD = translationFieldName(
  ['stages', 0, 'form', 'fields', 0, 'prompt'],
  'en',
);

/** The rule ids of the condition for Sam, as the English cell holds them. */
const samRulesInCell = (form: RenderedTable['form']) => {
  const value = form().getState().getFieldState(FIELD)?.value;
  const entry = readCellValue(value).logic?.conditions?.[SAM];
  if (entry === undefined) return undefined;
  if (!('value' in entry)) return null;
  const { rules } = entry.value as { rules: { id: string }[] };
  return rules.map(({ id }) => id);
};

/**
 * Opens the English cell, opens the settings of its conditional text, deletes
 * the rule for Samuel there, and closes the settings: a change to the
 * stage's logic, not to the cell's text. Gives back the cell's editor.
 */
const deleteSamuelRule = async (table: RenderedTable) =>
  deleteSamuelRuleIn(table, await openCell(table.user, CELL));

/** As `deleteSamuelRule`, in the open cell whose editor is `editor`. */
const deleteSamuelRuleIn = async (
  { user, form }: RenderedTable,
  editor: HTMLElement,
) => {
  const logic = editor.querySelector<HTMLElement>(
    '[data-versions-mode="settings"] [data-versions-pill]',
  );
  if (logic === null) throw new Error('The editor shows no conditional text.');
  await user.click(logic);
  const settings = await screen.findByRole('group', {
    name: 'Conditional text settings',
  });
  const [, samuel] = within(settings).getAllByRole('button', {
    name: /^Remove rule:/,
  });
  if (samuel === undefined) throw new Error('The logic has one rule.');
  await user.click(samuel);
  await waitFor(() =>
    expect(samRulesInCell(form)).toEqual([testId('rule/Sam')]),
  );
  await user.keyboard('{Escape}');
  await waitFor(() =>
    expect(
      screen.queryByRole('group', {
        name: 'Conditional text settings',
      }),
    ).toBeNull(),
  );
  return editor;
};

/**
 * Presses `pill`, as a pointer does: the editor reads what is under the
 * pointer, which jsdom cannot place.
 */
const clickPill = async (user: RenderedTable['user'], pill: HTMLElement) => {
  const original = document.elementFromPoint.bind(document);
  const target = pill.querySelector('data') ?? pill;
  document.elementFromPoint = () => target;
  try {
    await user.click(target);
  } finally {
    document.elementFromPoint = original;
  }
};

/**
 * Opens the popover of the label's pill in the cell whose editor is
 * `editor`, from which the label's own wording can be changed.
 * Gives back the popover.
 */
const openLabelPopover = async (
  user: RenderedTable['user'],
  editor: HTMLElement,
) => {
  const pill = await waitFor(() => {
    const found = editor.querySelector<HTMLElement>(
      `[data-inline-value="${LABEL_VALUE}"]`,
    );
    if (found === null) throw new Error('The text shows no pill.');
    return found;
  });
  await clickPill(user, pill);
  const popover = await screen.findByRole('dialog', { name: LABEL_POPOVER });
  // The popover takes the keyboard a moment after it is drawn. Until then a
  // key goes to the cell, where Escape stops the editing.
  await waitFor(() => expect(popover).toContainElement(focused()));
  return popover;
};

const focused = () =>
  document.activeElement instanceof HTMLElement ? document.activeElement : null;

describe('TranslationTable: a change to a rule made from a cell', () => {
  it('is taken back by Undo in the cell', async () => {
    const table = renderTranslationTable(protocol);
    const editor = await deleteSamuelRule(table);
    expect(isMarkedUnsaved(editor)).toBe(true);

    await pressUndo(table.user, editor);

    // The cell changes the logic no more: the stage's own rules stand.
    await waitFor(() => expect(samRulesInCell(table.form)).toBeUndefined());
    expect(isMarkedUnsaved(editor)).toBe(false);
    expect(editor).toHaveTextContent('What do you call them, Sam?');
  });

  it('is made again by Redo in the cell', async () => {
    const table = renderTranslationTable(protocol);
    const editor = await deleteSamuelRule(table);
    await pressUndo(table.user, editor);
    await waitFor(() => expect(samRulesInCell(table.form)).toBeUndefined());

    await pressRedo(table.user, editor);

    await waitFor(() =>
      expect(samRulesInCell(table.form)).toEqual([testId('rule/Sam')]),
    );
    expect(isMarkedUnsaved(editor)).toBe(true);

    // Saved, the stage keeps only the rule for Sam.
    await openCell(table.user, /Back button English$/);
    await table.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      const stage = getProtocol(table.store.getState())?.stages[0];
      const condition = (
        stage as { conditions?: Record<string, { rules: unknown[] }> }
      ).conditions?.[SAM];
      expect(condition?.rules).toEqual([nameRule('Sam')]);
    });
  });

  it('is taken back by the first Undo once the cell is opened again', async () => {
    const table = renderTranslationTable(protocol);
    await deleteSamuelRule(table);
    await openCell(table.user, /Back button English$/);

    const reopened = await openCell(table.user, CELL);
    expect(samRulesInCell(table.form)).toEqual([testId('rule/Sam')]);
    await pressUndo(table.user, reopened);

    await waitFor(() => expect(samRulesInCell(table.form)).toBeUndefined());
    expect(isMarkedUnsaved(reopened)).toBe(false);
    // There is nothing left to undo.
    await pressUndo(table.user, reopened);
    expect(samRulesInCell(table.form)).toBeUndefined();
    expect(isMarkedUnsaved(reopened)).toBe(false);
  });

  it('is taken back by Undo after a popover of another row’s wording has opened and closed', async () => {
    const table = renderTranslationTable(protocol);
    const editor = await openCell(table.user, CELL);
    await openLabelPopover(table.user, editor);
    await table.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: LABEL_POPOVER })).toBeNull(),
    );

    await deleteSamuelRuleIn(table, editor);
    expect(isMarkedUnsaved(editor)).toBe(true);
    await pressUndo(table.user, editor);

    await waitFor(() => expect(samRulesInCell(table.form)).toBeUndefined());
    expect(isMarkedUnsaved(editor)).toBe(false);
  });

  it('is not taken back by Undo in a popover of another row’s wording', async () => {
    const table = renderTranslationTable(protocol);
    await deleteSamuelRule(table);
    await openCell(table.user, /Back button English$/);
    const reopened = await openCell(table.user, CELL);

    const popover = await openLabelPopover(table.user, reopened);
    const wording = await within(popover).findByRole('textbox', {
      name: LABEL_POPOVER,
    });
    await table.user.click(wording);
    await waitFor(() => expect(wording).toHaveFocus());
    await table.user.keyboard('{Control>}z{/Control}');

    // The popover's editor has nothing of its own to take back, and the
    // cell's rule is not its to take back.
    expect(wording).toHaveTextContent('Friend');
    expect(samRulesInCell(table.form)).toEqual([testId('rule/Sam')]);
    await table.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: LABEL_POPOVER })).toBeNull(),
    );
    expect(samRulesInCell(table.form)).toEqual([testId('rule/Sam')]);
    expect(isMarkedUnsaved(reopened)).toBe(true);
  });
});
