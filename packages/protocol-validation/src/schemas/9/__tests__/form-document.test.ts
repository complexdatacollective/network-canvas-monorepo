import { describe, expect, it } from 'vitest';

import { withFinishStage } from '../../../__tests__/finishStage.ts';
import {
  testId,
  testVariableId,
  withTestCodebookIds,
} from '../../../__tests__/testIds.ts';
import {
  expectedLocalesOf,
  analyzeProtocolLocalization,
} from '../../../localization/analyzeProtocolLocalization.ts';
import { CONTENT_DOCUMENT_PROBLEMS } from '../../../localization/contentDocumentProblems.ts';
import { fieldBlockMarkdown } from '../../../localization/fieldBlock.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import { FORM_DOCUMENT_PROBLEMS } from '../form-document-validation.ts';
import { ProtocolSchemaV9 } from '../schema.ts';

const NAME_FIELD = testId('field-name');
const AGE_FIELD = testId('field-age');
const ANSWERED = testId('answered-age');

const field = fieldBlockMarkdown;

// `text` in the languages that `content` is written in.
const inLanguagesOf = (
  content: Record<string, string>,
  text: Record<string, string>,
) =>
  Object.fromEntries(
    Object.keys(content).map((locale) => [locale, text[locale] ?? '']),
  );

const egoForm = (
  content: Record<string, string>,
  extra: Record<string, unknown> = {},
) => ({
  id: testId('ego-form'),
  type: 'EgoForm',
  label: 'About you',
  form: {
    content,
    fields: [
      {
        id: NAME_FIELD,
        variable: 'egoName',
        prompt: inLanguagesOf(content, { en: 'Your name?', fr: 'Votre nom ?' }),
      },
      {
        id: AGE_FIELD,
        variable: 'egoAge',
        prompt: inLanguagesOf(content, { en: 'Your age?', fr: 'Votre âge ?' }),
      },
    ],
  },
  ...extra,
});

const protocolWith = (
  stage: Record<string, unknown>,
  locales: readonly string[] = ['en'],
) => {
  const base = createBaseProtocol();
  return withFinishStage(
    withTestCodebookIds({
      ...base,
      localization: { defaultLocale: 'en', locales },
      stages: [stage],
    }),
  );
};

/** The problems of a protocol, by path, with their messages. */
const problemsOf = (protocol: unknown) => {
  const result = ProtocolSchemaV9.safeParse(protocol);
  return result.success
    ? []
    : result.error.issues.map(({ path, message }) => ({
        path: path.join('.'),
        message,
      }));
};

const CONTENT = 'stages.0.form.content';

describe('the document of a form', () => {
  it('accepts a heading and text above the fields it places', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(
              `# About you\n\nPlease answer.\n\n${field(NAME_FIELD)}\n\n${field(AGE_FIELD)}`,
            ),
          ),
        ),
      ),
    ).toEqual([]);
  });

  // The interview reads a document's link reference definitions as the
  // definitions of the whole document, wherever its fields split it
  // (`withSharedDefinitions` in the interview).
  it('accepts a link whose reference definition is written after a field', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(
              `Read [the study page][study] first.\n\n${field(NAME_FIELD)}\n\n${field(AGE_FIELD)}\n\n[study]: https://example.com`,
            ),
          ),
        ),
      ),
    ).toEqual([]);
  });

  it('requires a document', () => {
    const stage = egoForm(localized(''));
    Reflect.deleteProperty(stage.form, 'content');
    expect(problemsOf(protocolWith(stage))).toContainEqual({
      path: CONTENT,
      message: expect.any(String),
    });
  });

  it('refuses a document that places no field', () => {
    expect(problemsOf(protocolWith(egoForm(localized('Only text.'))))).toEqual(
      expect.arrayContaining([
        { path: `${CONTENT}.en`, message: FORM_DOCUMENT_PROBLEMS.noFields },
      ]),
    );
  });

  it('refuses a field that the form does not have', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(
              `${field(NAME_FIELD)}\n\n${field(AGE_FIELD)}\n\n${field(testId('gone'))}`,
            ),
          ),
        ),
      ),
    ).toEqual([
      { path: `${CONTENT}.en`, message: FORM_DOCUMENT_PROBLEMS.unknownField },
    ]);
  });

  it('refuses a field placed twice, even in different versions', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(
              `${field(NAME_FIELD)}\n\n${field(AGE_FIELD)}\n\n${field(NAME_FIELD)}`,
            ),
          ),
        ),
      ),
    ).toEqual([
      { path: `${CONTENT}.en`, message: FORM_DOCUMENT_PROBLEMS.repeatedField },
    ]);
  });

  it('refuses a field that no language places, at the field', () => {
    expect(
      problemsOf(protocolWith(egoForm(localized(field(NAME_FIELD))))),
    ).toEqual([
      {
        path: 'stages.0.form.fields.1',
        message: FORM_DOCUMENT_PROBLEMS.unplacedField,
      },
    ]);
  });

  it('accepts a field that only one language places', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm({
            en: `${field(NAME_FIELD)}\n\n${field(AGE_FIELD)}`,
            fr: field(NAME_FIELD),
          }),
          ['en', 'fr'],
        ),
      ),
    ).toEqual([]);
  });

  it.each([
    ['beside text', `Name: ${field(NAME_FIELD)}`, 'fieldNotOwnParagraph'],
    ['in a list', `- ${field(NAME_FIELD)}`, 'fieldInList'],
    [
      'with a description',
      `![Name](field:${NAME_FIELD})`,
      'fieldHasDescription',
    ],
    ['with a title', `![](field:${NAME_FIELD} "Name")`, 'fieldNotStandard'],
    [
      'with its address in angle brackets',
      `![](<field:${NAME_FIELD}>)`,
      'fieldNotStandard',
    ],
  ] as const)('refuses a field %s', (_, placement, kind) => {
    expect(
      problemsOf(
        protocolWith(egoForm(localized(`${placement}\n\n${field(AGE_FIELD)}`))),
      ),
    ).toContainEqual({
      path: `${CONTENT}.en`,
      message: CONTENT_DOCUMENT_PROBLEMS[kind],
    });
  });

  it('refuses a field in text that is not the text of a form', () => {
    const base = createBaseProtocol();
    expect(
      problemsOf(
        withFinishStage(
          withTestCodebookIds({
            ...base,
            stages: [
              {
                id: testId('info'),
                type: 'Information',
                label: 'Welcome',
                content: localized(`Welcome.\n\n${field(NAME_FIELD)}`),
              },
            ],
          }),
        ),
      ),
    ).toContainEqual({
      path: 'stages.0.content.en',
      message: CONTENT_DOCUMENT_PROBLEMS.fieldNotAllowedHere,
    });
  });
});

describe('conditional sections in the document of a form', () => {
  const answeredAge = {
    [ANSWERED]: {
      rules: [
        {
          type: 'ego',
          id: testId('rule'),
          options: { attribute: 'egoAge', operator: 'EXISTS' },
        },
      ],
    },
  };
  const ifAnswered = (met: string) =>
    `{${dynamicValueNameFor({ kind: 'condition', conditionId: ANSWERED })}, select, true {${met}} other {}}`;

  it('accepts a field that is shown only when the rules of a conditional section are met', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(
              `${field(AGE_FIELD)}\n\n${ifAnswered(field(NAME_FIELD))}`,
            ),
            { conditions: answeredAge },
          ),
        ),
      ),
    ).toEqual([]);
  });

  it('refuses a conditional section that depends on a field inside it', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(
              `${field(NAME_FIELD)}\n\n${ifAnswered(field(AGE_FIELD))}`,
            ),
            { conditions: answeredAge },
          ),
        ),
      ),
    ).toEqual([
      {
        path: `${CONTENT}.en`,
        message: FORM_DOCUMENT_PROBLEMS.logicReadsOwnField,
      },
    ]);
  });

  it('refuses an answers block on the attribute of a field inside it', () => {
    const age = dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: testVariableId('egoAge'),
    });
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(
              `${field(NAME_FIELD)}\n\n{${age}, select, missing {${field(AGE_FIELD)}} other {}}`,
            ),
          ),
        ),
      ),
    ).toContainEqual({
      path: `${CONTENT}.en`,
      message: FORM_DOCUMENT_PROBLEMS.logicReadsOwnField,
    });
  });

  // A condition on the participant's name, which the form asks outside
  // every conditional section.
  const NAMED = testId('named');
  const conditions = {
    ...answeredAge,
    [NAMED]: {
      rules: [
        {
          type: 'ego',
          id: testId('rule-named'),
          options: { attribute: 'egoName', operator: 'EXISTS' },
        },
      ],
    },
  };
  const ifNamed = (met: string, otherwise: string) =>
    `{${dynamicValueNameFor({ kind: 'condition', conditionId: NAMED })}, select, true {${met}} other {${otherwise}}}`;

  it('refuses a conditional section that depends on a field in another version of a conditional section around it', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(
              `${field(NAME_FIELD)}

${ifNamed(field(AGE_FIELD), `Then:\n\n${ifAnswered('Thanks.')}`)}`,
            ),
            { conditions },
          ),
        ),
      ),
    ).toEqual([
      {
        path: `${CONTENT}.en`,
        message: FORM_DOCUMENT_PROBLEMS.logicReadsOtherVersionField,
      },
    ]);
  });

  it('accepts a conditional section that depends on a field before it in the same version of a conditional section around it', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(
              `${field(NAME_FIELD)}

${ifNamed(
  `${field(AGE_FIELD)}

${ifAnswered('Thanks.')}`,
  '',
)}`,
            ),
            { conditions },
          ),
        ),
      ),
    ).toEqual([]);
  });
});

// Logic can read a field's answer through a function: the rules of a conditional
// section compare a function's result, or an answers block chooses by one.
// The check follows each function's input, through other functions, and
// every attribute that Find attribute looks at.
describe('conditional sections that read a field through a function', () => {
  const FUNCTION = testId('function');
  const INNER = testId('inner-function');
  const HAS_RESULT = testId('has-result');
  const functionName = (id: string) =>
    dynamicValueNameFor({ kind: 'function', id });
  const egoValue = (variable: string) =>
    dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: testVariableId(variable),
    });
  const hasResult = {
    [HAS_RESULT]: {
      rules: [
        {
          type: 'function',
          id: testId('rule-has-result'),
          options: { function: FUNCTION, operator: 'EXISTS' },
        },
      ],
    },
  };
  const ifResult = (met: string, otherwise = '') =>
    `{${dynamicValueNameFor({ kind: 'condition', conditionId: HAS_RESULT })}, select, true {${met}} other {${otherwise}}}`;
  const initialsOfName = {
    [FUNCTION]: { function: 'initials', from: { value: egoValue('egoName') } },
  };

  it('refuses a conditional section whose rules compare a function of a field inside it', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(`${field(AGE_FIELD)}\n\n${ifResult(field(NAME_FIELD))}`),
            {
              conditions: hasResult,
              functions: initialsOfName,
            },
          ),
        ),
      ),
    ).toEqual([
      {
        path: `${CONTENT}.en`,
        message: FORM_DOCUMENT_PROBLEMS.logicReadsOwnField,
      },
    ]);
  });

  it('accepts a conditional section whose rules compare a function of a field before it', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(`${field(NAME_FIELD)}\n\n${ifResult(field(AGE_FIELD))}`),
            {
              conditions: hasResult,
              functions: initialsOfName,
            },
          ),
        ),
      ),
    ).toEqual([]);
  });

  it('follows a dynamic attribute to the field that its value, or a test of its presence, depends on', () => {
    const GREETING = testId('greeting');
    const greeting = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'ego',
      id: GREETING,
    });
    const problemsReading = (inside: string, before: string) => {
      const protocol = protocolWith(
        egoForm(
          localized(
            `${field(before)}\n\n{${greeting}, select, missing {} other {${field(inside)}}}`,
          ),
        ),
      );
      Object.assign(protocol.codebook.ego, {
        dynamicAttributes: {
          [GREETING]: {
            name: 'Greeting',
            type: 'text',
            value: { value: egoValue('egoName') },
          },
        },
      });
      return problemsOf(protocol).map(({ message }) => message);
    };
    expect(problemsReading(NAME_FIELD, AGE_FIELD)).toEqual([
      FORM_DOCUMENT_PROBLEMS.logicReadsOwnField,
    ]);
    expect(problemsReading(AGE_FIELD, NAME_FIELD)).toEqual([]);
  });

  it('follows a function through the functions that it reads', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(`${field(AGE_FIELD)}\n\n${ifResult(field(NAME_FIELD))}`),
            {
              conditions: hasResult,
              functions: {
                [FUNCTION]: {
                  function: 'initials',
                  from: { value: functionName(INNER) },
                },
                [INNER]: {
                  function: 'firstLetters',
                  from: { value: egoValue('egoName') },
                  count: { number: 2 },
                },
              },
            },
          ),
        ),
      ),
    ).toEqual([
      {
        path: `${CONTENT}.en`,
        message: FORM_DOCUMENT_PROBLEMS.logicReadsOwnField,
      },
    ]);
  });

  it('refuses a conditional section whose rules compare a function of a field in another version around it', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(
              `{${dynamicValueNameFor({ kind: 'condition', conditionId: ANSWERED })}, select, true {${field(NAME_FIELD)}} other {${field(AGE_FIELD)}\n\n${ifResult('Thanks.')}}}`,
            ),
            {
              conditions: {
                ...hasResult,
                [ANSWERED]: {
                  rules: [
                    {
                      type: 'ego',
                      id: testId('rule'),
                      options: { attribute: 'egoAge', operator: 'EXISTS' },
                    },
                  ],
                },
              },
              functions: initialsOfName,
            },
          ),
        ),
      ),
    ).toContainEqual({
      path: `${CONTENT}.en`,
      message: FORM_DOCUMENT_PROBLEMS.logicReadsOtherVersionField,
    });
  });

  it('refuses an answers block on a function of a field inside it', () => {
    expect(
      problemsOf(
        protocolWith(
          egoForm(
            localized(
              `${field(AGE_FIELD)}\n\n{${functionName(FUNCTION)}, select, missing {${field(NAME_FIELD)}} other {}}`,
            ),
            { functions: initialsOfName },
          ),
        ),
      ),
    ).toContainEqual({
      path: `${CONTENT}.en`,
      message: FORM_DOCUMENT_PROBLEMS.logicReadsOwnField,
    });
  });

  const alterForm = (content: string, extra: Record<string, unknown>) => ({
    id: testId('alter-form'),
    type: 'AlterForm',
    label: 'About them',
    subject: { entity: 'node', types: ['person'] },
    form: {
      content: { en: content },
      fields: [
        { id: NAME_FIELD, variable: 'name', prompt: localized('Their name?') },
        { id: AGE_FIELD, variable: 'age', prompt: localized('Their age?') },
      ],
    },
    ...extra,
  });

  it('refuses a conditional section whose rules compare Find attribute when it may read a field inside it', () => {
    expect(
      problemsOf(
        protocolWith(
          alterForm(`${field(AGE_FIELD)}\n\n${ifResult(field(NAME_FIELD))}`, {
            conditions: hasResult,
            functions: {
              [FUNCTION]: {
                function: 'findAttribute',
                about: 'node',
                search: { text: 'Name' },
              },
            },
          }),
        ),
      ),
    ).toEqual([
      {
        path: `${CONTENT}.en`,
        message: FORM_DOCUMENT_PROBLEMS.logicReadsOwnField,
      },
    ]);
  });

  it('accepts Find attribute when none of the attributes that it looks at is inside the conditional section', () => {
    expect(
      problemsOf(
        protocolWith(
          alterForm(`${field(NAME_FIELD)}\n\n${ifResult(field(AGE_FIELD))}`, {
            conditions: hasResult,
            functions: {
              [FUNCTION]: {
                function: 'findAttribute',
                about: 'node',
                search: { text: 'Name' },
              },
            },
          }),
        ),
      ),
    ).toEqual([]);
  });

  it('refuses a conditional section whose rules compare Find attribute with a search taken from an answer when a text attribute is inside it', () => {
    const withSearch = (search: unknown) =>
      problemsOf(
        protocolWith(
          alterForm(`${field(AGE_FIELD)}\n\n${ifResult(field(NAME_FIELD))}`, {
            conditions: hasResult,
            functions: {
              [FUNCTION]: { function: 'findAttribute', about: 'node', search },
            },
          }),
        ),
      );
    // The answer decides which attribute it finds, so it may find any.
    expect(withSearch({ value: 'protocolName' })).toEqual([
      {
        path: `${CONTENT}.en`,
        message: FORM_DOCUMENT_PROBLEMS.logicReadsOwnField,
      },
    ]);
    expect(withSearch({ text: 'nothing like it' })).toEqual([]);
  });
});

describe('the languages a form field is expected in', () => {
  const protocol = () =>
    ProtocolSchemaV9.parse(
      protocolWith(
        egoForm({
          en: `${field(NAME_FIELD)}\n\n${field(AGE_FIELD)}`,
          fr: field(NAME_FIELD),
        }),
        ['en', 'fr'],
      ),
    );

  it('are the languages whose document places the field', () => {
    const parsed = protocol();
    const prompt = (index: number) => [
      'stages',
      0,
      'form',
      'fields',
      index,
      'prompt',
    ];
    expect(expectedLocalesOf(prompt(0), parsed)).toEqual(['en', 'fr']);
    expect(expectedLocalesOf(prompt(1), parsed)).toEqual(['en']);
    expect(expectedLocalesOf(['stages', 0, 'form', 'content'], parsed)).toEqual(
      ['en', 'fr'],
    );
  });

  it('are the languages shown a document that places the field, the fallback one included', () => {
    const prompt = (index: number) => [
      'stages',
      0,
      'form',
      'fields',
      index,
      'prompt',
    ];
    // French has no document of its own: it is shown the default one.
    const fallsBackToDefault = ProtocolSchemaV9.parse(
      protocolWith(
        egoForm({ en: `${field(NAME_FIELD)}\n\n${field(AGE_FIELD)}` }),
        ['en', 'fr'],
      ),
    );
    expect(expectedLocalesOf(prompt(0), fallsBackToDefault)).toEqual([
      'en',
      'fr',
    ]);
    expect(expectedLocalesOf(prompt(1), fallsBackToDefault)).toEqual([
      'en',
      'fr',
    ]);

    // European Portuguese has none either: it is shown Brazilian
    // Portuguese's, which does not place the age field.
    const portuguese = egoForm({
      'en': `${field(NAME_FIELD)}\n\n${field(AGE_FIELD)}`,
      'pt-BR': field(NAME_FIELD),
    });
    const [name, age] = portuguese.form.fields;
    const fallsBackToRelated = ProtocolSchemaV9.parse(
      protocolWith(
        {
          ...portuguese,
          form: {
            ...portuguese.form,
            fields: [
              { ...name, prompt: { 'en': 'Your name?', 'pt-BR': 'Seu nome?' } },
              { ...age, prompt: { en: 'Your age?' } },
            ],
          },
        },
        ['en', 'pt-BR', 'pt-PT'],
      ),
    );
    expect(expectedLocalesOf(prompt(0), fallsBackToRelated)).toEqual([
      'en',
      'pt-BR',
      'pt-PT',
    ]);
    expect(expectedLocalesOf(prompt(1), fallsBackToRelated)).toEqual(['en']);
  });

  it('reports the missing translations of the fields a fallback document places', () => {
    const parsed = ProtocolSchemaV9.parse(
      protocolWith(
        egoForm({ en: `${field(NAME_FIELD)}\n\n${field(AGE_FIELD)}` }),
        ['en', 'fr'],
      ),
    );
    expect(
      analyzeProtocolLocalization(parsed)
        .filter(({ path }) => path.includes('fields'))
        .map(({ path, locale }) => [path.join('.'), locale]),
    ).toEqual([
      ['stages.0.form.fields.0.prompt', 'fr'],
      ['stages.0.form.fields.1.prompt', 'fr'],
    ]);
  });

  it('reports no missing translation for a field that a language does not place', () => {
    const parsed = protocol();
    const stage = parsed.stages[0];
    if (stage?.type !== 'EgoForm') throw new Error('No Ego Form');
    const [, age] = stage.form.fields;
    if (age === undefined) throw new Error('No age field');
    age.prompt = { en: 'Your age?' };
    expect(
      analyzeProtocolLocalization(parsed).filter(({ path }) =>
        path.includes('fields'),
      ),
    ).toEqual([]);
  });
});
