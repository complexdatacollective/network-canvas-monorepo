import { describe, expect, it } from 'vitest';

import { testId } from '../../__tests__/testIds.ts';
import { fieldBlockMarkdown } from '../../localization/fieldBlock.ts';
import {
  isDefaultNodeLabel,
  withDefaultNodeLabel,
} from '../../schemas/9/default-node-label.ts';
import { findDynamicAttributeProblems } from '../../schemas/9/dynamic-attribute-validation.ts';
import { dynamicValueNameFor } from '../../schemas/9/dynamic-value-names.ts';
import { nodeTypeFixture } from '../../testing/fixtures.ts';
import { collectLocalizedStrings } from '../collectLocalizedStrings.ts';
import { ownerOfTextPath, textOwnersOf } from '../textOwners.ts';
import { withoutUnusedTextDefinitions } from '../withoutUnusedDefinitions.ts';

const ENGLISH = { defaultLocale: 'en', locales: ['en'] };
const BILINGUAL = { defaultLocale: 'en', locales: ['en', 'es'] };
const TRILINGUAL = { defaultLocale: 'en', locales: ['en', 'es', 'fr'] };

const USED = 'dynamic-used';
const UNUSED = 'dynamic-unused';
const TESTED = 'condition-tested';
const OTHER = 'condition-other';
const NAME_FIELD = 'field-name';
const AGE_FIELD = 'field-age';

const attribute = (id: string) =>
  `{${dynamicValueNameFor({ kind: 'dynamicAttribute', id })}}`;
const testing = (conditionId: string) =>
  `{${dynamicValueNameFor({ kind: 'condition', conditionId })}, select, true {Hi} other {Hello}}`;

const testsCondition = (conditionId: string) => ({
  logic: 'conditions',
  cases: [{ condition: conditionId, when: 'met', wording: { en: 'they' } }],
  otherwise: { en: 'you' },
});

const RULES = { rules: [] };

/** An Ego Form named `label`, with one field whose question is `question`. */
const egoForm = <Extra extends Readonly<Record<string, unknown>>>(
  label: Readonly<Record<string, string>>,
  extra: Extra,
  question: Readonly<Record<string, string>> = { en: 'Name?' },
) => ({
  id: 'stage',
  type: 'EgoForm',
  label,
  form: {
    content: { en: fieldBlockMarkdown(NAME_FIELD) },
    fields: [{ id: NAME_FIELD, variable: 'name', prompt: question }],
  },
  ...extra,
});

describe('withoutUnusedTextDefinitions: dynamic attributes', () => {
  it('keeps a dynamic attribute that the text names, and drops one that it does not', () => {
    const stage = egoForm(
      { en: `Hello ${attribute(USED)}` },
      {
        dynamicAttributes: {
          [USED]: testsCondition(TESTED),
          [UNUSED]: testsCondition(TESTED),
        },
        conditions: { [TESTED]: RULES },
      },
    );
    expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toEqual({
      ...stage,
      dynamicAttributes: { [USED]: testsCondition(TESTED) },
    });
  });

  it('counts only the names in the text that the protocol’s check reads', () => {
    // `note` is not one of the stage's localized strings, so the check
    // reports the dynamic attribute as unused: the save drops it.
    const stage = egoForm(
      { en: 'Hello' },
      {
        note: attribute(USED),
        dynamicAttributes: { [USED]: testsCondition(TESTED) },
        conditions: { [TESTED]: RULES },
      },
    );
    const { dynamicAttributes: _d, conditions: _c, ...text } = stage;
    expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toEqual(text);
  });

  it('leaves no dynamic attribute that the protocol’s check refuses as unused', () => {
    const stage = egoForm(
      { en: `Hello ${attribute(USED)}` },
      {
        note: attribute(UNUSED),
        dynamicAttributes: {
          [USED]: testsCondition(TESTED),
          [UNUSED]: testsCondition(TESTED),
        },
        conditions: { [TESTED]: RULES },
      },
    );
    const protocol = {
      codebook: {},
      stages: [withoutUnusedTextDefinitions(stage, ENGLISH)],
      localization: ENGLISH,
    };
    const problems = findDynamicAttributeProblems(
      protocol,
      collectLocalizedStrings(protocol),
    );
    expect(
      problems.filter(({ message }) => message.includes('not used anywhere')),
    ).toEqual([]);
  });

  it('drops the dynamic attributes of a node type’s label that its text does not name', () => {
    const label = {
      text: { en: `Friend ${attribute(USED)}` },
      dynamicAttributes: {
        [USED]: testsCondition(TESTED),
        [UNUSED]: testsCondition(OTHER),
      },
      conditions: { [TESTED]: RULES, [OTHER]: RULES },
    };
    expect(withoutUnusedTextDefinitions(label, ENGLISH)).toEqual({
      text: label.text,
      dynamicAttributes: { [USED]: testsCondition(TESTED) },
      conditions: { [TESTED]: RULES },
    });
  });

  it('leaves alone a stage in which no text can be found', () => {
    const stage = {
      type: 'NotAStage',
      dynamicAttributes: { [UNUSED]: testsCondition(TESTED) },
      conditions: { [TESTED]: RULES },
    };
    expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toBe(stage);
  });
});

describe('withoutUnusedTextDefinitions: conditions', () => {
  it('keeps a condition while some text tests it, also in one translation only', () => {
    const stage = egoForm(
      { en: 'Hello', es: testing(TESTED) },
      { conditions: { [TESTED]: RULES } },
    );
    expect(withoutUnusedTextDefinitions(stage, BILINGUAL)).toBe(stage);
  });

  it('keeps a condition that only a dynamic attribute tests, and drops it with the last one', () => {
    const used = egoForm(
      { en: `Hello ${attribute(USED)}` },
      {
        dynamicAttributes: { [USED]: testsCondition(TESTED) },
        conditions: { [TESTED]: RULES },
      },
    );
    expect(withoutUnusedTextDefinitions(used, ENGLISH)).toBe(used);

    const { dynamicAttributes: _d, conditions: _c, ...plain } = used;
    expect(
      withoutUnusedTextDefinitions(
        { ...used, label: { en: 'Hello' } },
        ENGLISH,
      ),
    ).toEqual({ ...plain, label: { en: 'Hello' } });
  });

  it('keeps a condition that a dynamic attribute tests while its wording is still being written', () => {
    const stage = egoForm(
      { en: `Hello ${attribute(USED)}` },
      {
        dynamicAttributes: {
          [USED]: {
            logic: 'conditions',
            // The version has no wording yet, and "otherwise" is not text.
            cases: [{ condition: TESTED, when: 'met' }],
            otherwise: 7,
          },
        },
        conditions: { [TESTED]: RULES, [OTHER]: RULES },
      },
    );
    expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toEqual({
      ...stage,
      conditions: { [TESTED]: RULES },
    });
  });

  // Conditions exist only in schema 9, which is unreleased: there is no
  // stored condition to keep for its own sake.
  it('drops a condition that no text tests, however long it has been unused', () => {
    const stage = egoForm(
      { en: testing(TESTED) },
      { conditions: { [TESTED]: RULES, [OTHER]: RULES } },
    );
    expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toEqual({
      ...stage,
      conditions: { [TESTED]: RULES },
    });
  });
});

describe('withoutUnusedTextDefinitions: form fields', () => {
  const twoFields = (
    content: Readonly<Record<string, string>>,
    agePrompt: Readonly<Record<string, string>>,
  ) => ({
    id: 'stage',
    type: 'EgoForm',
    label: { en: 'About you', es: 'Sobre usted' },
    form: {
      content,
      fields: [
        { id: NAME_FIELD, variable: 'name', prompt: { en: 'Name?' } },
        { id: AGE_FIELD, variable: 'age', prompt: agePrompt },
      ],
    },
  });

  it('drops a field that the form places in no language', () => {
    const stage = twoFields(
      {
        en: fieldBlockMarkdown(NAME_FIELD),
        es: fieldBlockMarkdown(NAME_FIELD),
      },
      { en: 'Age?' },
    );
    expect(
      withoutUnusedTextDefinitions(stage, BILINGUAL).form.fields.map(
        ({ id }) => id,
      ),
    ).toEqual([NAME_FIELD]);
  });

  it('drops a question in a language whose form does not place the field', () => {
    const stage = twoFields(
      {
        en: [NAME_FIELD, AGE_FIELD].map(fieldBlockMarkdown).join('\n\n'),
        es: fieldBlockMarkdown(NAME_FIELD),
      },
      { en: 'Age?', es: '¿Edad?' },
    );
    expect(
      withoutUnusedTextDefinitions(stage, BILINGUAL).form.fields[1],
    ).toEqual({ id: AGE_FIELD, variable: 'age', prompt: { en: 'Age?' } });
  });

  // The English form asks the age in the only words that it has, the
  // Spanish ones.
  it('keeps the translation that a language whose form places the field falls back to', () => {
    const stage = twoFields(
      {
        en: [NAME_FIELD, AGE_FIELD].map(fieldBlockMarkdown).join('\n\n'),
        es: fieldBlockMarkdown(NAME_FIELD),
      },
      { es: '¿Edad?' },
    );
    expect(withoutUnusedTextDefinitions(stage, BILINGUAL)).toBe(stage);
  });

  it('keeps the question of a language that is shown another language’s form', () => {
    const stage = twoFields(
      { en: [NAME_FIELD, AGE_FIELD].map(fieldBlockMarkdown).join('\n\n') },
      { en: 'Age?', es: '¿Edad?' },
    );
    expect(withoutUnusedTextDefinitions(stage, BILINGUAL)).toBe(stage);
  });

  it('keeps the other settings of a field, and lets nothing fall back without the languages', () => {
    const stage = twoFields(
      { en: [NAME_FIELD, AGE_FIELD].map(fieldBlockMarkdown).join('\n\n') },
      { en: 'Age?', es: '¿Edad?' },
    );
    const withSetting = {
      ...stage,
      form: {
        ...stage.form,
        fields: stage.form.fields.map((field) => ({
          ...field,
          showValidationHints: true,
        })),
      },
    };
    expect(
      withoutUnusedTextDefinitions(withSetting, undefined).form.fields[1],
    ).toEqual({
      id: AGE_FIELD,
      variable: 'age',
      prompt: { en: 'Age?' },
      showValidationHints: true,
    });
  });

  // The participant's browser may list any language after the one that they
  // read in, and those languages are not known when the protocol is saved.
  describe('whatever languages the participant’s browser lists', () => {
    const both = [NAME_FIELD, AGE_FIELD].map(fieldBlockMarkdown).join('\n\n');

    // French has no form of its own. With the browser's languages French,
    // Spanish, English, the participant is shown the Spanish form, which
    // asks the age, and asks it in French.
    it('keeps the question of a language that may be shown another language’s form that places the field', () => {
      const stage = twoFields(
        {
          en: fieldBlockMarkdown(NAME_FIELD),
          es: fieldBlockMarkdown(AGE_FIELD),
        },
        { es: '¿Edad?', fr: 'Âge ?' },
      );
      expect(withoutUnusedTextDefinitions(stage, TRILINGUAL)).toBe(stage);
    });

    // The Spanish form asks the age, but the question has no Spanish words.
    // With the browser's languages Spanish, French, English, the participant
    // is shown the French question, although the French form does not ask
    // the age.
    it('keeps each translation that a language whose form places the field may fall back to', () => {
      const stage = twoFields(
        {
          en: fieldBlockMarkdown(NAME_FIELD),
          es: both,
          fr: fieldBlockMarkdown(NAME_FIELD),
        },
        { en: 'Age?', fr: 'Âge ?' },
      );
      expect(withoutUnusedTextDefinitions(stage, TRILINGUAL)).toBe(stage);
    });

    it('still drops a question in a language whose own form does not place the field, when each form that places it has its own question', () => {
      const stage = twoFields(
        { en: both, es: both, fr: fieldBlockMarkdown(NAME_FIELD) },
        { en: 'Age?', es: '¿Edad?', fr: 'Âge ?' },
      );
      expect(
        withoutUnusedTextDefinitions(stage, TRILINGUAL).form.fields[1],
      ).toEqual({
        id: AGE_FIELD,
        variable: 'age',
        prompt: { en: 'Age?', es: '¿Edad?' },
      });
    });

    it('still drops a field that no form places, although a language may be shown any of them', () => {
      const stage = twoFields(
        {
          en: fieldBlockMarkdown(NAME_FIELD),
          es: fieldBlockMarkdown(NAME_FIELD),
        },
        { en: 'Age?', fr: 'Âge ?' },
      );
      expect(
        withoutUnusedTextDefinitions(stage, TRILINGUAL).form.fields.map(
          ({ id }) => id,
        ),
      ).toEqual([NAME_FIELD]);
    });
  });

  it('leaves a form that is not written as documents as it is', () => {
    const composer = {
      id: 'stage',
      type: 'NetworkComposer',
      label: { en: 'Compose' },
      form: { fields: [{ variable: 'name', prompt: { en: 'Name?' } }] },
    };
    expect(withoutUnusedTextDefinitions(composer, ENGLISH)).toBe(composer);
  });
});

describe('withoutUnusedTextDefinitions: the order of a save', () => {
  // A question that a language's form no longer places is the last text to
  // name a dynamic attribute, which is the last thing to test a condition:
  // all three go in one save.
  it('drops a field’s question, then the dynamic attribute only it named, then the condition only that tested', () => {
    const stage = {
      id: 'stage',
      type: 'EgoForm',
      label: { en: 'About you', es: 'Sobre usted' },
      form: {
        content: {
          en: fieldBlockMarkdown(NAME_FIELD),
          es: 'Solo texto.',
        },
        fields: [
          {
            id: NAME_FIELD,
            variable: 'name',
            prompt: { en: 'Name?', es: `¿Nombre de ${attribute(USED)}?` },
          },
        ],
      },
      dynamicAttributes: { [USED]: testsCondition(TESTED) },
      conditions: { [TESTED]: RULES },
    };
    expect(withoutUnusedTextDefinitions(stage, BILINGUAL)).toEqual({
      id: 'stage',
      type: 'EgoForm',
      label: stage.label,
      form: {
        content: stage.form.content,
        fields: [{ id: NAME_FIELD, variable: 'name', prompt: { en: 'Name?' } }],
      },
    });
  });
});

describe('the owners of text', () => {
  it('lists each stage, each node type, each edge type and the participant', () => {
    expect(
      textOwnersOf({
        stages: [{}, {}],
        codebook: {
          node: {
            person: { dynamicLabel: { text: { en: 'P' } } },
            place: {},
          },
          edge: { knows: {} },
          ego: {},
        },
      }),
    ).toEqual([
      ['stages', 0],
      ['stages', 1],
      ['codebook', 'node', 'person'],
      ['codebook', 'node', 'place'],
      ['codebook', 'edge', 'knows'],
      ['codebook', 'ego'],
      // LEGACY(W3-E)
      ['codebook', 'node', 'person', 'dynamicLabel'],
    ]);
  });

  it('finds the owner of a text by its path', () => {
    expect(ownerOfTextPath(['stages', 2, 'form', 'content', 'en'])).toEqual([
      'stages',
      2,
    ]);
    expect(
      ownerOfTextPath(['codebook', 'node', 'person', 'dynamicLabel', 'text']),
    ).toEqual(['codebook', 'node', 'person', 'dynamicLabel']);
    expect(
      ownerOfTextPath(['codebook', 'node', 'person', 'variables', 'v']),
    ).toBeUndefined();
  });

  it('finds the codebook entity type that owns a definition', () => {
    expect(
      ownerOfTextPath(['codebook', 'node', 'person', 'label', 'otherwise']),
    ).toEqual(['codebook', 'node', 'person']);
    expect(
      ownerOfTextPath([
        'codebook',
        'edge',
        'knows',
        'dynamicAttributes',
        'd',
        'wording',
        'en',
      ]),
    ).toEqual(['codebook', 'edge', 'knows']);
    expect(ownerOfTextPath(['codebook', 'ego', 'functions', 'f'])).toEqual([
      'codebook',
      'ego',
    ]);
    // Only a node type has a Label.
    expect(
      ownerOfTextPath(['codebook', 'edge', 'knows', 'label']),
    ).toBeUndefined();
  });
});

describe('withoutUnusedTextDefinitions: functions', () => {
  const USED_FUNCTION = testId('function-used');
  const INPUT_FUNCTION = testId('function-input');
  const RULE_FUNCTION = testId('function-rule');
  const UNUSED_FUNCTION = testId('function-unused');
  const RULE_CONDITION = testId('condition-rule');
  const showing = (id: string) =>
    `{${dynamicValueNameFor({ kind: 'function', id })}}`;
  const functions = {
    [USED_FUNCTION]: {
      function: 'initials',
      value: dynamicValueNameFor({ kind: 'function', id: INPUT_FUNCTION }),
    },
    [INPUT_FUNCTION]: { function: 'findAttribute', about: 'node', search: 'x' },
    [RULE_FUNCTION]: { function: 'nodeNumber', about: 'node' },
    [UNUSED_FUNCTION]: { function: 'nodeNumber', about: 'node' },
  };
  const conditions = {
    [RULE_CONDITION]: {
      about: 'node',
      rules: [
        {
          type: 'function',
          id: testId('rule'),
          options: { function: RULE_FUNCTION, operator: 'EXISTS' },
        },
      ],
    },
  };

  it('keeps the functions that a stage’s text shows, that they read, and that its rules compare, and drops the rest', () => {
    const stage = egoForm(
      {
        en: `${showing(USED_FUNCTION)} {${dynamicValueNameFor({
          kind: 'condition',
          conditionId: RULE_CONDITION,
        })}, select, true {a} other {b}}`,
      },
      { functions, conditions },
    );
    const { [UNUSED_FUNCTION]: _unused, ...kept } = functions;
    expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toEqual({
      ...stage,
      functions: kept,
    });
  });

  it('drops a function that only an unused condition compares, with the condition', () => {
    const stage = egoForm({ en: 'Hello' }, { functions, conditions });
    const { functions: _f, conditions: _c, ...rest } = stage;
    expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toEqual(rest);
  });
});

describe('withoutUnusedTextDefinitions: codebook entity types', () => {
  it('never drops the default Label', () => {
    const node = nodeTypeFixture();
    const saved = withoutUnusedTextDefinitions(node, ENGLISH);
    expect(saved).toEqual(node);
    expect(isDefaultNodeLabel(saved)).toBe(true);
  });

  it('keeps every dynamic attribute, and drops the conditions and functions that no definition reads', () => {
    const UNREAD = testId('condition-unread');
    const UNREAD_FUNCTION = testId('function-unread');
    const DYNAMIC = testId('dynamic-unshown');
    const node = nodeTypeFixture({
      dynamicAttributes: {
        [DYNAMIC]: { name: 'Nickname', text: { en: 'Pal' } },
      },
    });
    const withUnread = {
      ...node,
      conditions: { [UNREAD]: RULES },
      functions: {
        [UNREAD_FUNCTION]: { function: 'nodeNumber', about: 'node' },
      },
    };
    expect(withoutUnusedTextDefinitions(withUnread, ENGLISH)).toEqual(node);
  });

  it('keeps what a Label of the type’s own reads, and drops it once the Label is the default', () => {
    const CONDITION = testId('label-condition');
    const FUNCTION = testId('label-function');
    const own = {
      ...nodeTypeFixture(),
      label: {
        en: `{${dynamicValueNameFor({ kind: 'condition', conditionId: CONDITION })}, select, true {No. {${dynamicValueNameFor({ kind: 'function', id: FUNCTION })}}} other {Someone}}`,
      },
      conditions: { [CONDITION]: RULES },
      functions: { [FUNCTION]: { function: 'nodeNumber', about: 'node' } },
    };
    expect(withoutUnusedTextDefinitions(own, ENGLISH)).toEqual(own);
    const { conditions: _c, functions: _f, ...rest } = own;
    expect(
      withoutUnusedTextDefinitions(withDefaultNodeLabel(own), ENGLISH),
    ).toEqual({ ...rest, label: 'default' });
  });

  it('keeps the participant’s conditions and functions that its dynamic attributes read', () => {
    const CONDITION = testId('ego-condition');
    const FUNCTION = testId('ego-function');
    const ego = {
      dynamicAttributes: {
        [testId('ego-dynamic')]: {
          name: 'Greeting',
          text: {
            en: `{${dynamicValueNameFor({ kind: 'condition', conditionId: CONDITION })}, select, true {{${dynamicValueNameFor({ kind: 'function', id: FUNCTION })}}} other {Hello}}`,
          },
        },
      },
      conditions: { [CONDITION]: RULES },
      functions: {
        [FUNCTION]: {
          function: 'numberOfNodes',
          nodeType: 'person',
        },
      },
    };
    expect(withoutUnusedTextDefinitions(ego, ENGLISH)).toEqual(ego);
  });
});
