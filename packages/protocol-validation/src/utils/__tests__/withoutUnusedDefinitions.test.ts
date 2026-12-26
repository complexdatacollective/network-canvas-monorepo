import { describe, expect, it } from 'vitest';

import { testId } from '../../__tests__/testIds.ts';
import { fieldBlockMarkdown } from '../../localization/fieldBlock.ts';
import {
  defaultNodeLabel,
  englishNodeLabelWording,
  withDefaultNodeLabel,
} from '../../schemas/9/default-node-label.ts';
import {
  attributeName,
  conditionName,
  functionName,
  nodeTypeFixture,
} from '../../testing/fixtures.ts';
import { ownerOfTextPath, textOwnersOf } from '../textOwners.ts';
import { withoutUnusedTextDefinitions } from '../withoutUnusedDefinitions.ts';

const ENGLISH = { defaultLocale: 'en', locales: ['en'] };
const BILINGUAL = { defaultLocale: 'en', locales: ['en', 'es'] };
const TRILINGUAL = { defaultLocale: 'en', locales: ['en', 'es', 'fr'] };

const TESTED = 'condition-tested';
const OTHER = 'condition-other';
const NAME_FIELD = 'field-name';
const AGE_FIELD = 'field-age';

const testing = (conditionId: string) =>
  `{${conditionName(conditionId)}, select, true {Hi} other {Hello}}`;

const RULES = { rules: [] };

/** An Ego Form whose text above its one field is `text`, and the field’s question `question`. */
const egoForm = <Extra extends Readonly<Record<string, unknown>>>(
  text: Readonly<Record<string, string>>,
  extra: Extra,
  question: Readonly<Record<string, string>> = { en: 'Name?' },
) => ({
  id: 'stage',
  type: 'EgoForm',
  label: 'About you',
  form: {
    content: Object.fromEntries(
      Object.entries(text).map(([locale, message]) => [
        locale,
        `${message}\n\n${fieldBlockMarkdown(NAME_FIELD)}`,
      ]),
    ),
    fields: [{ id: NAME_FIELD, variable: 'name', prompt: question }],
  },
  ...extra,
});

describe('withoutUnusedTextDefinitions: conditions', () => {
  it('keeps a condition while some text tests it, also in one translation only', () => {
    const stage = egoForm(
      { en: 'Hello', es: testing(TESTED) },
      { conditions: { [TESTED]: RULES } },
    );
    expect(withoutUnusedTextDefinitions(stage, BILINGUAL)).toBe(stage);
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

  it('leaves alone a stage in which no text can be found', () => {
    const stage = { type: 'NotAStage', conditions: { [TESTED]: RULES } };
    expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toBe(stage);
  });
});

describe('withoutUnusedTextDefinitions: form fields', () => {
  const twoFields = (
    content: Readonly<Record<string, string>>,
    agePrompt: Readonly<Record<string, string>>,
  ) => ({
    id: 'stage',
    type: 'EgoForm',
    label: 'About you',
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
      label: 'Compose',
      form: { fields: [{ variable: 'name', prompt: { en: 'Name?' } }] },
    };
    expect(withoutUnusedTextDefinitions(composer, ENGLISH)).toBe(composer);
  });
});

describe('withoutUnusedTextDefinitions: the order of a save', () => {
  // A question that a language's form no longer places is the last text to
  // test a condition: both go in one save.
  it('drops a field’s question, then the condition only it tested', () => {
    const stage = {
      id: 'stage',
      type: 'EgoForm',
      label: 'About you',
      form: {
        content: {
          en: fieldBlockMarkdown(NAME_FIELD),
          es: 'Solo texto.',
        },
        fields: [
          {
            id: NAME_FIELD,
            variable: 'name',
            prompt: { en: 'Name?', es: testing(TESTED) },
          },
        ],
      },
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
  it('lists each stage, each node type, each edge type, the participant and the interview', () => {
    expect(
      textOwnersOf({
        stages: [{}, {}],
        codebook: {
          node: {
            person: { label: { en: 'P' } },
            place: {},
          },
          edge: { knows: {} },
          ego: {},
          interview: {},
        },
      }),
    ).toEqual([
      ['stages', 0],
      ['stages', 1],
      ['codebook', 'node', 'person'],
      ['codebook', 'node', 'place'],
      ['codebook', 'edge', 'knows'],
      ['codebook', 'ego'],
      ['codebook', 'interview'],
    ]);
  });

  it('finds the owner of a text by its path', () => {
    expect(ownerOfTextPath(['stages', 2, 'form', 'content', 'en'])).toEqual([
      'stages',
      2,
    ]);
    expect(ownerOfTextPath(['codebook', 'node', 'person', 'label'])).toEqual([
      'codebook',
      'node',
      'person',
    ]);
    expect(
      ownerOfTextPath(['codebook', 'node', 'person', 'variables', 'v']),
    ).toBeUndefined();
  });

  it('finds the owner in the codebook of a definition', () => {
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
        'value',
      ]),
    ).toEqual(['codebook', 'edge', 'knows']);
    expect(
      ownerOfTextPath(['codebook', 'interview', 'dynamicAttributes', 'd']),
    ).toEqual(['codebook', 'interview']);
    // An option's label is no part of a definition that reads values.
    expect(
      ownerOfTextPath([
        'codebook',
        'interview',
        'dynamicAttributes',
        'd',
        'options',
        0,
        'label',
      ]),
    ).toBeUndefined();
    expect(ownerOfTextPath(['codebook', 'ego', 'functions', 'f'])).toEqual([
      'codebook',
      'ego',
    ]);
    // Only a node type has a Label.
    expect(
      ownerOfTextPath(['codebook', 'edge', 'knows', 'label']),
    ).toBeUndefined();
    expect(ownerOfTextPath(['codebook', 'interview', 'label'])).toBeUndefined();
  });
});

describe('withoutUnusedTextDefinitions: functions', () => {
  const USED_FUNCTION = testId('function-used');
  const INPUT_FUNCTION = testId('function-input');
  const RULE_FUNCTION = testId('function-rule');
  const UNUSED_FUNCTION = testId('function-unused');
  const RULE_CONDITION = testId('condition-rule');
  const showing = (id: string) => `{${functionName(id)}}`;
  const functions = {
    [USED_FUNCTION]: {
      function: 'initials',
      from: {
        value: functionName(INPUT_FUNCTION),
      },
    },
    [INPUT_FUNCTION]: {
      function: 'findAttribute',
      about: 'node',
      search: { text: 'x' },
    },
    [RULE_FUNCTION]: { function: 'numberOfEdges', about: 'node' },
    [UNUSED_FUNCTION]: { function: 'numberOfEdges', about: 'node' },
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
        en: `${showing(USED_FUNCTION)} {${conditionName(RULE_CONDITION)}, select, true {a} other {b}}`,
      },
      { functions, conditions },
    );
    const { [UNUSED_FUNCTION]: _unused, ...kept } = functions;
    expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toEqual({
      ...stage,
      functions: kept,
    });
  });

  it('keeps a function that a count reads, and drops the one that it read before a change', () => {
    const LETTERS = testId('function-letters');
    const COUNTED = testId('function-counted');
    const BEFORE = testId('function-before');
    const counting = {
      [LETTERS]: {
        function: 'firstLetters',
        from: {
          value: functionName(INPUT_FUNCTION),
        },
        count: {
          value: functionName(COUNTED),
        },
      },
      [INPUT_FUNCTION]: functions[INPUT_FUNCTION],
      [COUNTED]: { function: 'numberOfEdges', about: 'node' },
      [BEFORE]: { function: 'numberOfEdges', about: 'node' },
    };
    const stage = egoForm({ en: showing(LETTERS) }, { functions: counting });
    const { [BEFORE]: _before, ...kept } = counting;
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

describe('withoutUnusedTextDefinitions: every place that uses a function', () => {
  const USED = testId('function-used-once');
  const functions = {
    [USED]: { function: 'numberOfNodes', nodeType: 'person' },
  };

  const compares = (id: string) => ({
    rules: [
      {
        type: 'function',
        id: testId('comparing rule'),
        options: { function: id, operator: 'EXISTS' },
      },
    ],
  });
  const existingPanel = {
    id: 'panel',
    title: { en: 'People' },
    dataSource: 'existing',
  };

  // Each stage's text uses nothing, so the rule is the only use.
  it.each([
    ['skip logic', { skipLogic: { action: 'SKIP', filter: compares(USED) } }],
    ['the filter of the stage', { filter: compares(USED) }],
    [
      'the filter of a preset',
      {
        presets: [{ id: 'preset', label: { en: 'P' }, filter: compares(USED) }],
      },
    ],
    [
      'the filter of a side panel',
      { panels: [{ ...existingPanel, filter: compares(USED) }] },
    ],
  ])('keeps a function that only %s compares', (_, extra) => {
    const stage = egoForm({ en: 'Hello' }, { ...extra, functions });
    expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toBe(stage);
    expect(
      withoutUnusedTextDefinitions(
        egoForm({ en: 'Hello' }, { functions }),
        ENGLISH,
      ),
    ).not.toHaveProperty('functions');
  });

  // `egoForm` has no prompts of its own, so the sort rule is the only use.
  it.each([
    ...['sortOrder', 'bucketSortOrder', 'binSortOrder'].map((key) => ({
      where: `the ${key} of a prompt`,
      settings: (sort: unknown) => ({
        prompts: [{ id: 'prompt', text: { en: 'Sort' }, [key]: sort }],
      }),
    })),
    {
      where: 'the order in which a roster starts',
      settings: (sort: unknown) => ({ sortOptions: { sortOrder: sort } }),
    },
  ])(
    'keeps a function that only $where sorts by, with the function that it reads',
    ({ settings }) => {
      const EDGES = testId('function-edges');
      const SUM = testId('function-sorting-sum');
      const uses = {
        [EDGES]: { function: 'numberOfEdges', about: 'node' },
        [SUM]: {
          function: 'add',
          values: [{ number: 1 }, { value: functionName(USED) }],
        },
        ...functions,
      };
      const sort = [EDGES, SUM].map((id) => ({
        id: testId(`sort by ${id}`),
        function: id,
        direction: 'asc',
      }));
      const stage = egoForm(
        { en: 'Hello' },
        { ...settings(sort), functions: uses },
      );
      expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toBe(stage);

      const unsorted = egoForm(
        { en: 'Hello' },
        { ...settings([]), functions: uses },
      );
      expect(
        withoutUnusedTextDefinitions(unsorted, ENGLISH),
      ).not.toHaveProperty('functions');
    },
  );

  it('keeps a function that only a comparison with the other nodes uses, without adding an edge type to it', () => {
    const EDGES = testId('function-edges');
    const mostEdges = {
      rules: [
        {
          type: 'function',
          id: testId('most edges'),
          options: { function: EDGES, operator: 'MOST' },
        },
      ],
    };
    const uses = {
      [EDGES]: { function: 'numberOfEdges', about: 'node' },
      ...functions,
    };
    const stage = egoForm(
      { en: 'Hello' },
      { filter: mostEdges, functions: uses },
    );
    expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toEqual({
      ...stage,
      functions: { [EDGES]: { function: 'numberOfEdges', about: 'node' } },
    });
  });

  it('keeps a function that only the second value of another reads', () => {
    const SUM = testId('function-sum');
    const stage = egoForm(
      { en: `{${functionName(SUM)}}` },
      {
        functions: {
          [SUM]: {
            function: 'add',
            values: [{ number: 1 }, { value: functionName(USED) }],
          },
          ...functions,
        },
      },
    );
    expect(withoutUnusedTextDefinitions(stage, ENGLISH)).toBe(stage);
  });

  it('keeps the conditions and functions that only a dynamic attribute uses, for its value and for its cases', () => {
    const CASE = testId('condition-case');
    const TESTED_BY = testId('condition-of-boolean');
    const RULED = testId('function-of-rule');
    const owner = {
      dynamicAttributes: {
        [testId('d1')]: {
          name: 'Count',
          type: 'number',
          value: {
            cases: [
              {
                conditionId: CASE,
                when: 'met',
                value: {
                  value: functionName(USED),
                },
              },
            ],
          },
        },
        [testId('d2')]: {
          name: 'Is many',
          type: 'boolean',
          conditionId: TESTED_BY,
        },
      },
      conditions: { [CASE]: compares(RULED), [TESTED_BY]: RULES },
      functions: {
        ...functions,
        [RULED]: { function: 'numberOfNodes', nodeType: 'place' },
      },
    };
    expect(withoutUnusedTextDefinitions(owner, ENGLISH)).toBe(owner);
  });
});

describe('withoutUnusedTextDefinitions: codebook entity types', () => {
  it('never drops the starting label, or the definitions that it reads', () => {
    const node = nodeTypeFixture();
    const saved = withoutUnusedTextDefinitions(node, ENGLISH);
    expect(saved).toEqual(node);
    expect(saved).toMatchObject(defaultNodeLabel(englishNodeLabelWording()));
  });

  it('keeps every dynamic attribute, and drops the conditions and functions that no definition reads', () => {
    const UNREAD = testId('condition-unread');
    const UNREAD_FUNCTION = testId('function-unread');
    const DYNAMIC = testId('dynamic-unshown');
    const node = nodeTypeFixture({
      dynamicAttributes: {
        [DYNAMIC]: {
          name: 'Nickname',
          type: 'text',
          value: {
            value: attributeName('node', testId('nickname')),
          },
        },
      },
    });
    const withUnread = {
      ...node,
      conditions: { ...node.conditions, [UNREAD]: RULES },
      functions: {
        ...node.functions,
        [UNREAD_FUNCTION]: { function: 'numberOfEdges', about: 'node' },
      },
    };
    expect(withoutUnusedTextDefinitions(withUnread, ENGLISH)).toEqual(node);
  });

  it('keeps what a label of the type’s own reads, and drops it once the label is the starting label again', () => {
    const CONDITION = testId('label-condition');
    const FUNCTION = testId('label-function');
    const own = {
      ...nodeTypeFixture(),
      label: {
        en: `{${conditionName(CONDITION)}, select, true {No. {${functionName(FUNCTION)}}} other {Someone}}`,
      },
      conditions: { [CONDITION]: RULES },
      functions: { [FUNCTION]: { function: 'numberOfEdges', about: 'node' } },
    };
    expect(withoutUnusedTextDefinitions(own, ENGLISH)).toEqual(own);
    const { conditions: _c, functions: _f, ...rest } = own;
    expect(
      withoutUnusedTextDefinitions(withDefaultNodeLabel(own), ENGLISH),
    ).toEqual({ ...rest, ...defaultNodeLabel(englishNodeLabelWording()) });
  });

  it('keeps the participant’s conditions and functions that its dynamic attributes read', () => {
    const CONDITION = testId('ego-condition');
    const FUNCTION = testId('ego-function');
    const ego = {
      dynamicAttributes: {
        [testId('ego-dynamic')]: {
          name: 'People',
          type: 'number',
          value: {
            cases: [
              {
                conditionId: CONDITION,
                when: 'met',
                value: {
                  value: functionName(FUNCTION),
                },
              },
            ],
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
