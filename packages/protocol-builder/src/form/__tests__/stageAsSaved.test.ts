import { describe, expect, it } from 'vitest';

import {
  testId,
  testOptionId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  dynamicValueNameFor,
  fieldIdsIn,
  optionCaseKey,
  printContentDocument,
  readContentDocument,
} from '@codaco/protocol-validation';

import type { StagedCodebook } from '../../state/stagedCodebook.ts';
import { stageAsSaved } from '../stageAsSaved.ts';

const IDENTITY = { id: testId('stage/ego-form'), type: 'EgoForm' } as const;
const SEX = testVariableId('ego_sex');
const FEMALE = testOptionId(SEX, 'female');
const MALE = testOptionId(SEX, 'male');
const ASKED = testId('field/asked');
const ONLY_FOR_FEMALE = testId('field/only-for-female');
const AGE = testVariableId('ego_age');
const PREGNANT = testVariableId('ego_pregnant');

/**
 * An Ego Form whose second field is only in the version, of a conditional section on
 * the participant's sex, for one option.
 */
const submitted = {
  label: 'About you',
  form: {
    content: {
      en: printContentDocument([
        { kind: 'field', fieldId: ASKED },
        {
          kind: 'logic',
          logic: {
            kind: 'answers',
            value: dynamicValueNameFor({
              kind: 'attribute',
              role: 'ego',
              variableId: SEX,
            }),
            missing: [],
            versions: [
              {
                caseKey: optionCaseKey(FEMALE),
                content: [{ kind: 'field', fieldId: ONLY_FOR_FEMALE }],
              },
            ],
            other: [],
          },
        },
      ]),
    },
    fields: [
      { id: ASKED, variable: AGE, prompt: { en: 'How old are you?' } },
      {
        id: ONLY_FOR_FEMALE,
        variable: PREGNANT,
        prompt: { en: 'Are you pregnant?' },
      },
    ],
  },
};

/** The ego's section, as the edit leaves it: `FEMALE` deleted. */
const femaleRemoved: StagedCodebook = {
  ego: {
    base: null,
    edited: {
      variables: {
        [SEX]: {
          name: 'sex',
          type: 'categorical',
          options: [{ id: MALE, label: 'Male', value: 'male' }],
        },
      },
    },
  },
};

const placedIn = (fields: Readonly<Record<string, unknown>>) => {
  const form = fields.form as typeof submitted.form;
  return fieldIdsIn(readContentDocument(form.content.en).nodes);
};

describe('a stage as a save writes it', () => {
  it('keeps the form as it is when no option is removed', () => {
    const saved = stageAsSaved(IDENTITY, submitted, {
      localization: undefined,
      staged: {},
    });
    expect(placedIn(saved)).toEqual([ASKED, ONLY_FOR_FEMALE]);
    expect((saved.form as typeof submitted.form).fields).toHaveLength(2);
  });

  // The version for a removed option goes before what nothing uses is left
  // out: the field that only that version placed is not used any more.
  it('leaves out a field that only the version for a removed option placed', () => {
    const saved = stageAsSaved(IDENTITY, submitted, {
      localization: undefined,
      staged: femaleRemoved,
    });
    expect(placedIn(saved)).toEqual([ASKED]);
    expect(
      (saved.form as typeof submitted.form).fields.map(({ id }) => id),
    ).toEqual([ASKED]);
  });

  // A dynamic attribute of the interview, or of the participant, is named in
  // text in ways of their own, and its options are deleted in the same way.
  it.each([
    [
      'the interview',
      dynamicValueNameFor({ kind: 'interviewDynamicAttribute', id: SEX }),
    ],
    [
      'the participant',
      dynamicValueNameFor({ kind: 'dynamicAttribute', role: 'ego', id: SEX }),
    ],
  ])(
    'leaves out the version for a removed option of a dynamic attribute of %s',
    (_, name) => {
      const label = {
        en: `{${name}, select, ${optionCaseKey(FEMALE)} {She} ${optionCaseKey(MALE)} {He} missing {They} other {They}} left`,
      };
      const saved = stageAsSaved(
        IDENTITY,
        {
          ...submitted,
          form: {
            ...submitted.form,
            fields: [{ id: ASKED, variable: AGE, prompt: label }],
            content: {
              en: printContentDocument([{ kind: 'field', fieldId: ASKED }]),
            },
          },
        },
        {
          localization: undefined,
          staged: {
            owner: {
              base: null,
              edited: {
                dynamicAttributes: {
                  [SEX]: {
                    name: 'pronoun',
                    type: 'categorical',
                    options: [{ id: MALE, label: { en: 'He' }, value: 'he' }],
                    value: { cases: [] },
                  },
                },
              },
            },
          },
        },
      );
      const text = JSON.stringify(saved);
      expect(text).not.toContain(optionCaseKey(FEMALE));
      expect(text).toContain(optionCaseKey(MALE));
    },
  );

  // What a new field that was dismissed before it was given an attribute
  // leaves in the form: its entry, kept so that Undo can bring the block
  // back, with no attribute and no block in any language's document.
  it('leaves out a field whose block is in no document', () => {
    const DISMISSED = testId('field/dismissed');
    const saved = stageAsSaved(
      IDENTITY,
      {
        ...submitted,
        form: {
          ...submitted.form,
          fields: [...submitted.form.fields, { id: DISMISSED }],
        },
      },
      { localization: undefined, staged: {} },
    );
    expect(saved).toEqual(submitted);
  });
});
