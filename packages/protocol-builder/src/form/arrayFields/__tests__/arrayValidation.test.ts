import { describe, expect, it } from 'vitest';

import type { CustomFieldValidation } from '@codaco/fresco-ui/form/store/types';
import { testVariableId } from '@codaco/protocol-builder-core/testing/testId';

import { readMessage } from '../../../testing/i18n.ts';
import { makeAssignAttributesValidation } from '../AssignAttributes.tsx';
import { makeMultiSelectValidation } from '../MultiSelect.tsx';
import { optionsValidationFor } from '../Options.tsx';

const WORRIED = testVariableId('worried');
const NAME = testVariableId('name');
const NICKNAME = testVariableId('nickname');

/**
 * What the field would report for this whole array, as the researcher reads
 * it.
 *
 * The rules are exercised through the bag a call site actually passes, not one
 * by one: the bag is the unit — a call site cannot keep some of it and drop
 * others — and reaching past it would leave the composition itself untested.
 *
 * Every rule here answers with an encoded descriptor rather than a sentence
 * (see `createMessageError`), because the message travels through Fresco's
 * string-only validation contract before `FieldErrors` renders it. `readMessage`
 * is the same decode that render site does, so these assertions still name the
 * words on screen — and still fail when the copy behind a rule changes.
 */
async function arrayIssue(
  custom: CustomFieldValidation,
  value: unknown,
): Promise<string | undefined> {
  const schema =
    typeof custom.schema === 'function'
      ? await custom.schema({})
      : custom.schema;
  const result = await schema.safeParseAsync(value);
  if (result.success) return undefined;
  const message = result.error.issues[0]?.message;
  // Read the way `FormErrors` reads it: a rule that answers with an encoded
  // descriptor is answering with the sentence, and a plain one passes through.
  return message === undefined ? undefined : readMessage(message);
}

describe('optionsValidationFor', () => {
  const issue = (value: unknown) =>
    arrayIssue(optionsValidationFor().custom, value);

  it('accepts a complete, unambiguous list', async () => {
    await expect(
      issue([
        { label: { en: 'Yes' }, value: 'yes' },
        { label: { en: 'No' }, value: 'no' },
      ]),
    ).resolves.toBeUndefined();
  });

  it('refuses a single option', async () => {
    await expect(
      issue([{ label: { en: 'Yes' }, value: 'yes' }]),
    ).resolves.toMatch(/minimum of two options/);
  });

  it('refuses a half-finished option', async () => {
    await expect(
      issue([{ label: { en: 'Yes' }, value: 'yes' }, { label: { en: 'No' } }]),
    ).resolves.toBe('Every option needs both a label and a value.');
  });

  it('treats a label of nothing but spaces as missing', async () => {
    // Spaces are not a label: nothing is shown to the participant and nothing
    // is read out. The row that displays the gap trims before judging, so the
    // array — the only layer that can refuse the save — has to trim too.
    await expect(
      issue([
        { label: { en: '   ' }, value: 'yes' },
        { label: { en: 'No' }, value: 'no' },
      ]),
    ).resolves.toBe('Every option needs both a label and a value.');
  });

  it('treats an emptied value as missing rather than as malformed', async () => {
    // Clearing the value field leaves `''`, not an absent key. Told only that
    // `''` is not a valid export column, the researcher is being lectured
    // about characters in a value they have not typed yet.
    await expect(
      issue([
        { label: { en: 'Yes' }, value: '' },
        { label: { en: 'No' }, value: 'no' },
      ]),
    ).resolves.toBe('Every option needs both a label and a value.');
  });

  it('treats a value of nothing but spaces as missing', async () => {
    // The value is saved trimmed, so the codebook write would refuse it as
    // incomplete; the array has to say so before the save is attempted.
    await expect(
      issue([
        { label: { en: 'Yes' }, value: '   ' },
        { label: { en: 'No' }, value: 'no' },
      ]),
    ).resolves.toBe('Every option needs both a label and a value.');
  });

  it('refuses two options that export as the same answer', async () => {
    await expect(
      issue([
        { label: { en: 'Yes' }, value: 'yes' },
        { label: { en: 'Affirmative' }, value: 'yes' },
      ]),
    ).resolves.toBe('Every option needs a unique value.');
  });

  it.each([
    ['a number and the same number as text', 1, '1'],
    ['a value and the same value with a trailing space', 'yes', 'yes '],
  ])(
    'refuses two options whose values are %s',
    async (_case, first, second) => {
      // Each pair is stored, and exported, as one value: the codebook write
      // compares them that way, so the array has to as well.
      await expect(
        issue([
          { label: { en: 'Yes' }, value: first },
          { label: { en: 'Affirmative' }, value: second },
        ]),
      ).resolves.toBe('Every option needs a unique value.');
    },
  );

  it('refuses two options that read as the same choice', async () => {
    await expect(
      issue([
        { label: { en: 'Yes' }, value: 'yes' },
        // Case and Unicode composition are not what tells two choices apart.
        { label: { en: 'yes' }, value: 'no' },
      ]),
    ).resolves.toBe('Every option needs a unique label.');
  });

  it('refuses a value holding a control character', async () => {
    await expect(
      issue([
        { label: { en: 'Yes' }, value: 'yes\tplease' },
        { label: { en: 'No' }, value: 'no' },
      ]),
    ).resolves.toBe(
      'Cannot contain line breaks, tabs or other control characters',
    );
  });

  // The characters a value may hold are `invalidOptionValue`'s, tabled in
  // cellRules.test.ts; this proves the list's validation asks it. The one row
  // carries another script, a space and punctuation, so a rule of the list's
  // own that refused any of them would fail here.
  it.each(['友人 a.b [1]'])(
    'accepts the value %j, in whatever script or punctuation it is written',
    async (value) => {
      await expect(
        issue([
          { label: { en: 'Yes' }, value },
          { label: { en: 'No' }, value: 'no' },
        ]),
      ).resolves.toBeUndefined();
    },
  );

  it('refuses a value that would export to a column the export already writes', async () => {
    const withSibling = optionsValidationFor({
      entity: 'node',
      name: 'foo',
      type: 'categorical',
      siblings: [{ name: 'foo_bar', type: 'text' }],
      layouts: [],
    });
    await expect(
      arrayIssue(withSibling.custom, [
        { label: { en: 'Bar' }, value: 'bar' },
        { label: { en: 'Baz' }, value: 'baz' },
      ]),
    ).resolves.toMatch(/foo_bar/);
    await expect(
      arrayIssue(withSibling.custom, [
        { label: { en: 'Qux' }, value: 'qux' },
        { label: { en: 'Baz' }, value: 'baz' },
      ]),
    ).resolves.toBeUndefined();
  });

  it('says what is missing before it says the missing part is malformed', async () => {
    // Both rules fail here. A blank row should be told what it needs, not
    // lectured about the characters in the value it does not have.
    await expect(
      issue([
        { label: { en: 'Yes' } },
        { label: { en: 'No' }, value: 'no\tthanks' },
      ]),
    ).resolves.toBe('Every option needs both a label and a value.');
  });
});

describe('makeMultiSelectValidation', () => {
  const { custom } = makeMultiSelectValidation([
    { fieldName: 'property', control: 'attribute', label: 'Property' },
    { fieldName: 'direction', control: 'attribute', label: 'Direction' },
  ]);

  it('passes the unconfigured state', async () => {
    // These lists live behind optional sections; empty is where they start.
    await expect(arrayIssue(custom, [])).resolves.toBeUndefined();
    await expect(arrayIssue(custom, undefined)).resolves.toBeUndefined();
  });

  it('refuses a row missing one of its columns', async () => {
    await expect(arrayIssue(custom, [{ property: NAME }])).resolves.toBe(
      'Every row needs a value in each column.',
    );
  });

  it('refuses a column holding nothing but spaces', async () => {
    // The cells' own `required` trims before judging, so a whitespace-only
    // column already shows "Required" on the row. Without the same trim here
    // the researcher reads that error and is still allowed to save.
    await expect(
      arrayIssue(custom, [{ property: NAME, direction: '   ' }]),
    ).resolves.toBe('Every row needs a value in each column.');
  });

  /**
   * A column can hold an id that no longer names anything.
   *
   * Emptiness is not the whole of "unanswered": a cell holding a deleted id
   * looks answered from here, renders blank (no live option carries it), and
   * saves the dangling reference back. Only the owner knows which ids are
   * gone, so the owner supplies them and the sentence to refuse them with.
   */
  describe('a column that can name something deleted', () => {
    const MISSING = 'This rule points at an attribute that no longer exists.';

    const { custom: withDangling } = makeMultiSelectValidation(
      [
        { fieldName: 'property', control: 'attribute', label: 'Property' },
        { fieldName: 'direction', control: 'attribute', label: 'Direction' },
      ],
      [{ fieldName: 'property', values: [NICKNAME], message: MISSING }],
    );

    it('refuses a complete row whose column names one', async () => {
      await expect(
        arrayIssue(withDangling, [{ property: NICKNAME, direction: 'asc' }]),
      ).resolves.toBe(MISSING);
    });

    it('passes a row naming something that still exists', async () => {
      await expect(
        arrayIssue(withDangling, [{ property: NAME, direction: 'asc' }]),
      ).resolves.toBeUndefined();
    });

    it('says what is missing before it says the id is stale', async () => {
      // Both failures are true of this row. Telling the researcher to find a
      // different attribute, while the column beside it is still empty, sends
      // them to fix the half of the row that is not the one blocking them.
      await expect(
        arrayIssue(withDangling, [{ property: NICKNAME }]),
      ).resolves.toBe('Every row needs a value in each column.');
    });

    it('reads only the column the owner named', async () => {
      // The values are ids of one kind of thing. A direction that happens to
      // spell the same string is not a reference to it.
      await expect(
        arrayIssue(withDangling, [{ property: NAME, direction: NICKNAME }]),
      ).resolves.toBeUndefined();
    });
  });
});

describe('makeAssignAttributesValidation', () => {
  const { custom } = makeAssignAttributesValidation({
    allVariables: {
      [WORRIED]: { name: 'Worried', type: 'boolean' },
    },
    committedVariableIds: new Set([WORRIED]),
    draftValidatedVariables: new Set([WORRIED]),
    hasValidatedUseElsewhere: () => false,
  });

  it('passes a prompt that assigns nothing', async () => {
    await expect(arrayIssue(custom, [])).resolves.toBeUndefined();
  });

  it('refuses a half-finished stamp', async () => {
    await expect(arrayIssue(custom, [{ variable: WORRIED }])).resolves.toBe(
      'Every additional attribute needs both an attribute and a value.',
    );
  });

  it('refuses a stamp whose attribute has been cleared', async () => {
    // Deselecting the picker leaves `''` behind, not an absent key. `''` is a
    // string, so a test on the type alone would let `{ variable: '' }` reach
    // the protocol, where the schema rejects it long after the researcher has
    // moved on.
    await expect(
      arrayIssue(custom, [{ variable: '', value: true }]),
    ).resolves.toBe(
      'Every additional attribute needs both an attribute and a value.',
    );
  });

  it('accepts `false` as an assigned value', async () => {
    await expect(
      arrayIssue(custom, [{ variable: WORRIED, value: false }]),
    ).resolves.toBeUndefined();
  });

  it('escapes a contradiction the researcher has already saved', async () => {
    // `worried` is collected by this stage's own form, which would normally be
    // refused — but it is also what this prompt already had, and re-saving an
    // unchanged pick introduces nothing new.
    await expect(
      arrayIssue(custom, [{ variable: WORRIED, value: true }]),
    ).resolves.toBeUndefined();
  });

  it('escapes a saved pick that a form ELSEWHERE validates', async () => {
    // The sibling escape: the conflict is with another stage's saved form
    // rather than with this stage's draft, so it is refused on the way in and
    // must still be escaped on the way back out. An imported protocol can
    // arrive already holding this contradiction, and re-saving the prompt
    // unchanged introduces nothing new to refuse.
    const { custom: settled } = makeAssignAttributesValidation({
      allVariables: {
        [WORRIED]: { name: 'Worried', type: 'boolean' },
      },
      committedVariableIds: new Set([WORRIED]),
      draftValidatedVariables: new Set(),
      hasValidatedUseElsewhere: () => true,
    });
    await expect(
      arrayIssue(settled, [{ variable: WORRIED, value: true }]),
    ).resolves.toBeUndefined();
  });

  it('refuses a NEW pick of a variable this stage validates', async () => {
    const { custom: strict } = makeAssignAttributesValidation({
      allVariables: {
        [WORRIED]: { name: 'Worried', type: 'boolean' },
      },
      committedVariableIds: new Set(),
      draftValidatedVariables: new Set([WORRIED]),
      hasValidatedUseElsewhere: () => false,
    });
    await expect(
      arrayIssue(strict, [{ variable: WORRIED, value: true }]),
    ).resolves.toMatch(/"Worried" is collected by this stage's form/);
  });
});
