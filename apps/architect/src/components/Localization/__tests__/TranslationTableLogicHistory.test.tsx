import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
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
  historyButton,
  isMarkedUnsaved,
  openCell,
  type RenderedTable,
  renderTranslationTable,
} from './renderTranslationTable';

const SAM = testId('condition/sam');
const SAM_NAME = dynamicValueNameFor({ kind: 'condition', conditionId: SAM });
const PREFERRED_NAME = testId('dynamic/preferred-name');
const PREFERRED_NAME_VALUE = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'ego',
  id: PREFERRED_NAME,
});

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
 * An Ego Form whose one question shows the participant's preferred name (a
 * dynamic attribute) and then inline logic: one version for Sam, and another
 * for everyone else.
 */
const protocol = (() => {
  const base = dynamicValuesProtocol({ en: 'Welcome' });
  const field = {
    id: NAME_FIELD,
    variable: testVariableId('firstName'),
    prompt: {
      en: `Hello {${PREFERRED_NAME_VALUE}}. {${SAM_NAME}, select, true {Is your name still Sam?} other {What is your name?}}`,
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
        dynamicAttributes: {
          [PREFERRED_NAME]: { name: 'Preferred name', text: { en: 'Friend' } },
        },
      },
    },
    stages: [
      {
        id: testId('stage/about'),
        type: 'EgoForm',
        label: { en: 'About you' },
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
 * Opens the English cell, opens the settings of its inline logic, deletes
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
  if (logic === null) throw new Error('The editor shows no inline logic.');
  await user.click(logic);
  const settings = await screen.findByRole('dialog', { name: 'Logic' });
  const [, samuel] = within(settings).getAllByRole('button', {
    name: /^Delete rule:/,
  });
  if (samuel === undefined) throw new Error('The logic has one rule.');
  await user.click(samuel);
  await waitFor(() =>
    expect(samRulesInCell(form)).toEqual([testId('rule/Sam')]),
  );
  await user.keyboard('{Escape}');
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Logic' })).toBeNull(),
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
 * Opens the popover of the preferred name's pill in the cell whose editor is
 * `editor`, from which that dynamic attribute's own wording can be changed.
 * Gives back the popover.
 */
const openPreferredNamePopover = async (
  user: RenderedTable['user'],
  editor: HTMLElement,
) => {
  const pill = await waitFor(() => {
    const found = editor.querySelector<HTMLElement>(
      `[data-inline-value="${PREFERRED_NAME_VALUE}"]`,
    );
    if (found === null) throw new Error('The text shows no pill.');
    return found;
  });
  await clickPill(user, pill);
  return screen.findByRole('dialog', { name: 'Preferred name' });
};

describe('TranslationTable: a change to a rule made from a cell', () => {
  it('is taken back by Undo in the cell’s toolbar', async () => {
    const table = renderTranslationTable(protocol);
    const editor = await deleteSamuelRule(table);
    expect(isMarkedUnsaved(editor)).toBe(true);

    await table.user.click(historyButton(editor, 'Undo'));

    // The cell changes the logic no more: the stage's own rules stand.
    await waitFor(() => expect(samRulesInCell(table.form)).toBeUndefined());
    expect(isMarkedUnsaved(editor)).toBe(false);
    expect(editor).toHaveTextContent('Is your name still Sam?');
  });

  it('is made again by Redo in the cell’s toolbar', async () => {
    const table = renderTranslationTable(protocol);
    const editor = await deleteSamuelRule(table);
    await table.user.click(historyButton(editor, 'Undo'));
    await waitFor(() => expect(samRulesInCell(table.form)).toBeUndefined());

    await table.user.click(historyButton(editor, 'Redo'));

    await waitFor(() =>
      expect(samRulesInCell(table.form)).toEqual([testId('rule/Sam')]),
    );
    expect(isMarkedUnsaved(editor)).toBe(true);

    // Saved, the stage keeps only the rule for Sam.
    await openCell(table.user, /Stage name English$/);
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
    await openCell(table.user, /Stage name English$/);

    const reopened = await openCell(table.user, CELL);
    expect(samRulesInCell(table.form)).toEqual([testId('rule/Sam')]);
    await table.user.click(historyButton(reopened, 'Undo'));

    await waitFor(() => expect(samRulesInCell(table.form)).toBeUndefined());
    expect(isMarkedUnsaved(reopened)).toBe(false);
    expect(historyButton(reopened, 'Undo')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('is taken back by Undo after a popover of another row’s wording has opened and closed', async () => {
    const table = renderTranslationTable(protocol);
    const editor = await openCell(table.user, CELL);
    await openPreferredNamePopover(table.user, editor);
    await table.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Preferred name' }),
      ).toBeNull(),
    );

    await deleteSamuelRuleIn(table, editor);
    expect(isMarkedUnsaved(editor)).toBe(true);
    await table.user.click(historyButton(editor, 'Undo'));

    await waitFor(() => expect(samRulesInCell(table.form)).toBeUndefined());
    expect(isMarkedUnsaved(editor)).toBe(false);
  });

  it('is not taken back by Undo in a popover of another row’s wording', async () => {
    const table = renderTranslationTable(protocol);
    await deleteSamuelRule(table);
    await openCell(table.user, /Stage name English$/);
    const reopened = await openCell(table.user, CELL);

    const popover = await openPreferredNamePopover(table.user, reopened);
    const wording = await within(popover).findByRole('textbox', {
      name: 'Preferred name',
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
      expect(
        screen.queryByRole('dialog', { name: 'Preferred name' }),
      ).toBeNull(),
    );
    expect(samRulesInCell(table.form)).toEqual([testId('rule/Sam')]);
    expect(isMarkedUnsaved(reopened)).toBe(true);
  });
});
