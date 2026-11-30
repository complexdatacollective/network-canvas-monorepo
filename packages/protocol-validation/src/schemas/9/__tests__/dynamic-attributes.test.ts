import { describe, expect, it } from 'vitest';

import { withFinishStage } from '../../../__tests__/finishStage.ts';
import {
  testId,
  testTypeId,
  testVariableId,
  withTestCodebookIds,
} from '../../../__tests__/testIds.ts';
import {
  analyzeProtocolLocalization,
  expectedLocalesOf,
} from '../../../localization/analyzeProtocolLocalization.ts';
import { CONTENT_DOCUMENT_PROBLEMS } from '../../../localization/contentDocumentProblems.ts';
import { fieldBlockMarkdown } from '../../../localization/fieldBlock.ts';
import { formOf } from '../../../testing/fixtures.ts';
import { collectLocalizedStringsFromSchema } from '../../../utils/collectLocalizedStrings.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { findDynamicAttributeProblems } from '../dynamic-attribute-validation.ts';
import {
  dynamicAttributeMayShow,
  DynamicAttributeSchema,
  dynamicAttributesShownBy,
  DynamicAttributesSchema,
  dynamicAttributeVersions,
  valueNamesReadThrough,
} from '../dynamic-attributes.ts';
import { dynamicValueNameFor, optionCaseKey } from '../dynamic-value-names.ts';
import { ProtocolStructureSchema } from '../protocol-structure.ts';
import { ProtocolSchemaV9 } from '../schema.ts';
import {
  PERSON,
  problemsOf as codebookProblemsOf,
  protocolWithDefinitions,
} from './codebookFixtures.ts';

const ATTRIBUTE_ID = testId('their-word');
const CONDITION_ID = testId('close');
const FIELD = testId('field-age');
const NAME_FIELD = testId('field-name');

const ATTRIBUTE = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  id: ATTRIBUTE_ID,
});
const nodeValue = (variable: string) =>
  dynamicValueNameFor({
    kind: 'attribute',
    role: 'node',
    variableId: testVariableId(variable),
  });
const CATEGORY = nodeValue('category');

type Definition = Record<string, unknown>;

/** A Per Alter Form whose question shows the dynamic attribute. */
const alterForm = (
  definitions: Record<string, Definition>,
  extra: Record<string, unknown> = {},
) => ({
  id: testId('alter-form'),
  type: 'AlterForm',
  label: localized('About them'),
  subject: { entity: 'node', type: 'person' },
  dynamicAttributes: definitions,
  form: formOf([
    {
      id: FIELD,
      variable: 'age',
      prompt: localized(`How old is {${ATTRIBUTE}}?`),
    },
  ]),
  ...extra,
});

const protocolWith = (
  stage: Record<string, unknown>,
  locales: readonly string[] = ['en'],
  defaultLocale = 'en',
) =>
  withFinishStage(
    withTestCodebookIds({
      ...createBaseProtocol(),
      localization: { defaultLocale, locales },
      stages: [stage],
    }),
  );

const problemsOf = (protocol: unknown) => {
  const result = ProtocolSchemaV9.safeParse(protocol);
  return result.success
    ? []
    : result.error.issues.map(({ path, message }) => ({
        path: path.join('.'),
        message,
      }));
};

// The id of the "friend" option of the person's category, as the fixture
// gives it.
const friendOption = () => {
  const protocol = protocolWith(alterForm({}));
  const options = (
    protocol.codebook.node as Record<
      string,
      { variables: Record<string, { options?: { id?: string }[] }> }
    >
  )[testTypeId('person')]?.variables[testVariableId('category')]?.options;
  const id = options?.[0]?.id;
  if (id === undefined) throw new Error('No option id');
  return id;
};

const answers = (overrides: Definition = {}): Definition => ({
  logic: 'answers',
  value: CATEGORY,
  missing: localized('them'),
  answers: [
    {
      answer: optionCaseKey(friendOption()),
      wording: localized('your friend'),
    },
  ],
  other: localized('your relative'),
  ...overrides,
});

const AT = `stages.0.dynamicAttributes.${ATTRIBUTE_ID}`;

// LEGACY(W3-E): a stage's own dynamic attributes.
describe('DynamicAttributeSchema', () => {
  it.each([
    [
      'conditions',
      {
        logic: 'conditions',
        cases: [
          { condition: CONDITION_ID, when: 'met', wording: localized('a') },
        ],
        otherwise: localized('b'),
      },
    ],
    [
      'answers',
      {
        logic: 'answers',
        value: CATEGORY,
        missing: localized('a'),
        answers: [{ answer: 'true', wording: localized('b') }],
        other: localized('c'),
      },
    ],
    [
      'number',
      {
        logic: 'number',
        value: nodeValue('age'),
        missing: localized('their children'),
        wording: localized(
          '{count, plural, one {their child} other {their # children}}',
        ),
      },
    ],
    [
      'participant',
      {
        logic: 'participant',
        participant: localized('you'),
        otherwise: localized('they'),
      },
    ],
  ])('accepts %s logic', (_, definition) => {
    expect(DynamicAttributeSchema.safeParse(definition).success).toBe(true);
  });

  it('accepts an empty version, which shows nothing', () => {
    // A star shown only when the node is flagged.
    expect(
      DynamicAttributeSchema.safeParse({
        logic: 'answers',
        value: CATEGORY,
        missing: localized(''),
        answers: [{ answer: 'true', wording: localized('★') }],
        other: localized(''),
      }).success,
    ).toBe(true);
    for (const wording of ['', '{count, plural, one {} other {# children}}']) {
      expect(
        DynamicAttributeSchema.safeParse({
          logic: 'number',
          value: nodeValue('age'),
          missing: localized(''),
          wording: localized(wording),
        }).success,
      ).toBe(true);
    }
  });

  it('refuses a number version that contains only spaces', () => {
    const result = DynamicAttributeSchema.safeParse({
      logic: 'number',
      value: nodeValue('age'),
      missing: localized(''),
      wording: localized('{count, plural, one { } other {# children}}'),
    });
    expect(result.error?.issues.map(({ message }) => message)).toEqual([
      'The "one" version of this wording is blank.',
    ]);
  });

  it('refuses a version that contains only spaces', () => {
    const result = DynamicAttributeSchema.safeParse({
      logic: 'participant',
      participant: localized('you'),
      otherwise: localized('   '),
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map(({ path }) => path.join('.'))).toEqual([
      'otherwise.en',
    ]);
  });

  it('refuses logic it does not know, and a conditions definition without cases', () => {
    expect(
      DynamicAttributeSchema.safeParse({
        logic: 'random',
        otherwise: localized('x'),
      }).success,
    ).toBe(false);
    expect(
      DynamicAttributeSchema.safeParse({
        logic: 'conditions',
        cases: [],
        otherwise: localized('x'),
      }).success,
    ).toBe(false);
  });

  it('refuses wording of several lines', () => {
    expect(
      DynamicAttributeSchema.safeParse({
        logic: 'participant',
        participant: localized('you\n\nthere'),
        otherwise: localized('they'),
      }).success,
    ).toBe(false);
  });

  it('refuses an id that is not a UUID', () => {
    const result = DynamicAttributesSchema.safeParse({
      pronoun: {
        logic: 'participant',
        participant: localized('you'),
        otherwise: localized('they'),
      },
    });
    expect(result.error?.issues[0]?.message).toBe(
      'The dynamic attribute id "pronoun" is not a UUID. Every dynamic attribute id must be a UUID.',
    );
  });

  it('lists the versions of a definition in the order they are written', () => {
    expect(
      dynamicAttributeVersions({
        logic: 'answers',
        value: CATEGORY,
        missing: localized('a'),
        answers: [{ answer: 'true', wording: localized('b') }],
        other: localized('c'),
      }).map(({ role, path }) => [role, path]),
    ).toEqual([
      ['missing', ['missing']],
      ['answer', ['answers', 0, 'wording']],
      ['other', ['other']],
    ]);
  });
});

// LEGACY(W3-E): a stage's own dynamic attributes.
describe('the dynamic attributes of a stage', () => {
  it('accepts a dynamic attribute that its text shows', () => {
    expect(
      problemsOf(protocolWith(alterForm({ [ATTRIBUTE_ID]: answers() }))),
    ).toEqual([]);
  });

  it('refuses text that shows a dynamic attribute the stage does not have', () => {
    expect(problemsOf(protocolWith(alterForm({})))).toEqual([
      {
        path: 'stages.0.form.fields.0.prompt.en',
        message: expect.stringContaining(
          'a dynamic attribute that no longer exists',
        ),
      },
    ]);
  });

  it('refuses a dynamic attribute that no text of the stage shows', () => {
    const stage = alterForm({ [ATTRIBUTE_ID]: answers() });
    stage.form.fields[0]!.prompt = localized('How old are they?');
    expect(problemsOf(protocolWith(stage))).toEqual([
      {
        path: AT,
        message: 'This dynamic attribute is not used anywhere on this stage.',
      },
    ]);
  });

  it('refuses a case whose condition the stage does not have', () => {
    expect(
      problemsOf(
        protocolWith(
          alterForm({
            [ATTRIBUTE_ID]: {
              logic: 'conditions',
              cases: [
                {
                  condition: CONDITION_ID,
                  when: 'met',
                  wording: localized('your close friend'),
                },
              ],
              otherwise: localized('them'),
            },
          }),
        ),
      ),
    ).toEqual([
      {
        path: `${AT}.cases.0.condition`,
        message: 'The rules that choose this version no longer exist.',
      },
    ]);
  });

  it('refuses answers of an attribute that has none, and a number of an attribute that is not one', () => {
    expect(
      problemsOf(
        protocolWith(
          alterForm({
            [ATTRIBUTE_ID]: answers({ value: nodeValue('name'), answers: [] }),
          }),
        ),
      ),
    ).toEqual([
      {
        path: `${AT}.value`,
        message:
          'Only a categorical, ordinal or Boolean attribute can have a different wording for each answer.',
      },
    ]);
    expect(
      problemsOf(
        protocolWith(
          alterForm({
            [ATTRIBUTE_ID]: {
              logic: 'number',
              value: CATEGORY,
              missing: localized('them'),
              wording: localized('{count, plural, other {# of them}}'),
            },
          }),
        ),
      ),
    ).toEqual([
      {
        path: `${AT}.value`,
        message:
          'Only a number or scalar attribute can have wording for singular or plural numbers.',
      },
    ]);
  });

  it('refuses an answer given twice, and an answer the attribute does not have', () => {
    const friend = optionCaseKey(friendOption());
    expect(
      problemsOf(
        protocolWith(
          alterForm({
            [ATTRIBUTE_ID]: answers({
              answers: [
                { answer: friend, wording: localized('your friend') },
                { answer: friend, wording: localized('your pal') },
                {
                  answer: optionCaseKey(testId('deleted')),
                  wording: localized('gone'),
                },
              ],
            }),
          }),
        ),
      ),
    ).toEqual([
      {
        path: `${AT}.answers.1.answer`,
        message: 'This answer already has a version.',
      },
      {
        path: `${AT}.answers.2.answer`,
        message:
          'This version is for an answer that the attribute does not have.',
      },
    ]);
  });

  it('refuses a dynamic attribute whose value its stage cannot read', () => {
    expect(
      problemsOf(
        protocolWith(
          alterForm({
            [ATTRIBUTE_ID]: answers({
              value: nodeValue('notInCodebook'),
              answers: [],
            }),
          }),
        ),
      ),
    ).toContainEqual({
      path: `${AT}.value`,
      message: expect.stringContaining('This dynamic attribute'),
    });
  });

  it('requires the wording of each version in each language whose text shows it, or in the language it falls back to', () => {
    // The French question falls back to the English one, which shows it.
    const definition = answers({
      other: { fr: 'votre proche' },
      missing: { en: 'them', fr: 'eux' },
    });
    const problems = problemsOf(
      protocolWith(alterForm({ [ATTRIBUTE_ID]: definition }), ['en', 'fr']),
    );
    expect(problems).toContainEqual({
      path: `${AT}.other.en`,
      message: 'Write this version in English.',
    });
    expect(problems.filter(({ path }) => path.startsWith(AT))).toHaveLength(1);
  });

  it('needs no wording in a language whose text does not show it', () => {
    const stage = alterForm({
      [ATTRIBUTE_ID]: answers({
        missing: localized('eux', 'fr'),
        answers: [
          {
            answer: optionCaseKey(friendOption()),
            wording: localized('votre ami', 'fr'),
          },
        ],
        other: localized('votre proche', 'fr'),
      }),
    });
    stage.form.fields[0]!.prompt = {
      en: 'How old are they?',
      fr: `Quel âge a {${ATTRIBUTE}} ?`,
    } as never;
    expect(problemsOf(protocolWith(stage, ['en', 'fr']))).toEqual([]);
  });

  it('counts an empty version as wording in its language', () => {
    // English shows nothing for "no answer"; French has no wording for it yet.
    const stage = alterForm({
      [ATTRIBUTE_ID]: answers({
        missing: { en: '', de: 'sie' },
        other: {
          en: 'your relative',
          fr: 'votre proche',
          de: 'Ihr Verwandter',
        },
      }),
    });
    stage.form.fields[0]!.prompt = {
      en: `How old is {${ATTRIBUTE}}?`,
      fr: `Quel âge a {${ATTRIBUTE}} ?`,
    } as never;
    const protocol = protocolWith(stage, ['en', 'fr', 'de']);
    const problems = problemsOf(protocol).filter(({ path }) =>
      path.startsWith(AT),
    );
    // French falls back to the English empty version, which is written.
    expect(problems).toEqual([]);
    // German has a version of its own, so it shows the participant "sie".
    const parsed = ProtocolSchemaV9.parse(protocol);
    expect(
      analyzeProtocolLocalization(parsed)
        .filter(({ path }) => path.join('.').startsWith(`${AT}.missing`))
        .map(({ locale }) => locale),
    ).toEqual(['fr']);
  });

  it('still reports a language without a version where the attribute is shown, when the default language has none', () => {
    const stage = alterForm({
      [ATTRIBUTE_ID]: answers({ missing: { de: '' } }),
    });
    expect(
      problemsOf(protocolWith(stage, ['en', 'de'])).filter(({ path }) =>
        path.startsWith(AT),
      ),
    ).toEqual([
      { path: `${AT}.missing.en`, message: 'Write this version in English.' },
    ]);
  });

  it("takes a version's wording in the default language for a language that has none", () => {
    const stage = alterForm({ [ATTRIBUTE_ID]: answers() });
    stage.form.fields[0]!.prompt = {
      en: `How old is {${ATTRIBUTE}}?`,
      fr: `Quel âge a {${ATTRIBUTE}} ?`,
    } as never;
    expect(problemsOf(protocolWith(stage, ['en', 'fr']))).toEqual([]);
  });

  it('requires wording in a language whose text alone shows it, when the default language has none either', () => {
    const stage = alterForm({ [ATTRIBUTE_ID]: answers() });
    stage.form.fields[0]!.prompt = {
      en: 'How old are they?',
      fr: `Quel âge a {${ATTRIBUTE}} ?`,
    } as never;
    // Wording in German only, which neither French nor English falls back to.
    const german = answers({
      missing: localized('sie', 'de'),
      answers: [],
      other: localized('Ihr Verwandter', 'de'),
    });
    stage.dynamicAttributes = { [ATTRIBUTE_ID]: german };
    expect(
      problemsOf(protocolWith(stage, ['en', 'fr', 'de'])).filter(({ path }) =>
        path.startsWith(AT),
      ),
    ).toEqual([
      { path: `${AT}.missing.fr`, message: 'Write this version in French.' },
      { path: `${AT}.other.fr`, message: 'Write this version in French.' },
    ]);
  });
});

// LEGACY(W3-E): a stage's own dynamic attributes.
describe('a version that has never been written', () => {
  // The question shows the dynamic attribute in both languages.
  const shownInBoth = (definition: Definition) => {
    const stage = alterForm({ [ATTRIBUTE_ID]: definition });
    stage.form.fields[0]!.prompt = {
      en: `How old is {${ATTRIBUTE}}?`,
      fr: `Quel âge a {${ATTRIBUTE}} ?`,
    } as never;
    return protocolWith(stage, ['en', 'fr']);
  };

  // What a host checks a stage with: the definition's own schema, and the
  // protocol's checks of the stage's dynamic attributes.
  const stageProblemsOf = (protocol: ReturnType<typeof shownInBoth>) => {
    const [stage] = protocol.stages;
    const definition = (
      stage as unknown as { dynamicAttributes: Record<string, unknown> }
    ).dynamicAttributes[ATTRIBUTE_ID];
    expect(DynamicAttributeSchema.safeParse(definition).success).toBe(true);
    return findDynamicAttributeProblems(
      protocol,
      collectLocalizedStringsFromSchema(ProtocolStructureSchema, protocol),
    ).map(({ path, message }) => ({ path: path.join('.'), message }));
  };

  it('is reported in each language that shows the dynamic attribute', () => {
    const protocol = shownInBoth(answers({ other: {} }));
    const expected = [
      { path: `${AT}.other.en`, message: 'Write this version in English.' },
      { path: `${AT}.other.fr`, message: 'Write this version in French.' },
    ];
    expect(stageProblemsOf(protocol)).toEqual(expected);
    // Once each, and not also as text without a translation.
    expect(
      problemsOf(protocol).filter(({ path }) => path.startsWith(AT)),
    ).toEqual(expected);
  });

  it('is reported for the wording of a number', () => {
    const protocol = shownInBoth({
      logic: 'number',
      value: nodeValue('age'),
      missing: localized(''),
      wording: {},
    });
    expect(stageProblemsOf(protocol)).toEqual([
      { path: `${AT}.wording.en`, message: 'Write this version in English.' },
      { path: `${AT}.wording.fr`, message: 'Write this version in French.' },
    ]);
  });

  it('is not reported in a language whose text does not show the dynamic attribute', () => {
    const stage = alterForm({ [ATTRIBUTE_ID]: answers({ other: {} }) });
    stage.form.fields[0]!.prompt = {
      en: 'How old are they?',
      fr: `Quel âge a {${ATTRIBUTE}} ?`,
    } as never;
    expect(
      problemsOf(protocolWith(stage, ['en', 'fr'])).filter(({ path }) =>
        path.startsWith(AT),
      ),
    ).toEqual([
      { path: `${AT}.other.fr`, message: 'Write this version in French.' },
    ]);
  });
});

// LEGACY(W3-E): a stage's own dynamic attributes.
describe('the languages a dynamic attribute is expected in', () => {
  const expectedWith = (prompt: Record<string, string>) => {
    const stage = alterForm({ [ATTRIBUTE_ID]: answers() });
    stage.form.fields[0]!.prompt = prompt as never;
    const protocol = ProtocolSchemaV9.parse(
      protocolWith(
        {
          ...stage,
          form: {
            ...stage.form,
            content: { ...stage.form.content, fr: fieldBlockMarkdown(FIELD) },
          },
        },
        ['en', 'fr'],
      ),
    );
    return expectedLocalesOf(
      ['stages', 0, 'dynamicAttributes', ATTRIBUTE_ID, 'other'],
      protocol,
    );
  };

  it("are the languages in which its owner's text shows it", () => {
    expect(
      expectedWith({
        en: `How old is {${ATTRIBUTE}}?`,
        fr: 'Quel âge a cette personne ?',
      }),
    ).toEqual(['en']);
  });

  it('leave out the default language when its text does not show it', () => {
    expect(
      expectedWith({
        en: 'How old are they?',
        fr: `Quel âge a {${ATTRIBUTE}} ?`,
      }),
    ).toEqual(['fr']);
  });

  it('take in a language whose text falls back to text that shows it', () => {
    expect(expectedWith({ en: `How old is {${ATTRIBUTE}}?` })).toEqual([
      'en',
      'fr',
    ]);
  });
});

// LEGACY(W3-E): a stage's own dynamic attributes.
describe('a dynamic attribute in the question of a field that only one language places', () => {
  // The age question, which shows the dynamic attribute, is placed only in
  // `placedIn`'s document; both documents place the name question.
  const stageWith = (
    placedIn: string,
    otherLocale: string,
    prompt: Record<string, string>,
    wording: string,
  ) => ({
    ...alterForm({
      [ATTRIBUTE_ID]: answers({
        missing: localized('?', wording),
        answers: [],
        other: localized('?', wording),
      }),
    }),
    form: {
      content: {
        [placedIn]: [NAME_FIELD, FIELD].map(fieldBlockMarkdown).join('\n\n'),
        [otherLocale]: fieldBlockMarkdown(NAME_FIELD),
      },
      fields: [
        {
          id: NAME_FIELD,
          variable: 'name',
          prompt: { en: 'What is their name?', fr: 'Quel est son nom ?' },
        },
        { id: FIELD, variable: 'age', prompt },
      ],
    },
  });

  it('needs no wording in a language whose form does not place the field', () => {
    // English is the default language, and its form has no age question.
    const stage = stageWith(
      'fr',
      'en',
      { fr: `Âge (maintenant {${ATTRIBUTE}}) ?` },
      'fr',
    );
    expect(
      problemsOf(protocolWith(stage, ['en', 'fr'])).filter(({ path }) =>
        path.startsWith(AT),
      ),
    ).toEqual([]);
  });

  it('needs no wording in the default language when its form does not place the field', () => {
    const stage = stageWith(
      'en',
      'fr',
      { en: `How old is {${ATTRIBUTE}}?` },
      'en',
    );
    expect(
      problemsOf(protocolWith(stage, ['en', 'fr'], 'fr')).filter(({ path }) =>
        path.startsWith(AT),
      ),
    ).toEqual([]);
  });

  it('reports no missing wording in a language whose form does not place the field', () => {
    const stage = stageWith(
      'en',
      'fr',
      { en: `How old is {${ATTRIBUTE}}?` },
      'en',
    );
    const protocol = ProtocolSchemaV9.parse(protocolWith(stage, ['en', 'fr']));
    expect(
      expectedLocalesOf(
        ['stages', 0, 'dynamicAttributes', ATTRIBUTE_ID, 'other'],
        protocol,
      ),
    ).toEqual(['en']);
    expect(
      analyzeProtocolLocalization(protocol).filter(({ path }) =>
        path.includes('dynamicAttributes'),
      ),
    ).toEqual([]);
  });

  it('still needs wording in a language whose form places the field', () => {
    // German wording only, which French does not fall back to. German has
    // no form of its own and is shown the English one, without the field.
    const stage = stageWith(
      'fr',
      'en',
      { fr: `Âge (maintenant {${ATTRIBUTE}}) ?` },
      'de',
    );
    expect(
      problemsOf(protocolWith(stage, ['en', 'fr', 'de'])).filter(({ path }) =>
        path.startsWith(AT),
      ),
    ).toEqual([
      { path: `${AT}.missing.fr`, message: 'Write this version in French.' },
      { path: `${AT}.other.fr`, message: 'Write this version in French.' },
    ]);
  });
});

// LEGACY(W3-E): a stage's own dynamic attributes.
describe('a logic block that chooses by a dynamic attribute', () => {
  it('is refused, because a dynamic attribute is never missing', () => {
    // At run time a dynamic attribute has no answer to choose by, so the
    // block would always show its version for no answer.
    const stage = alterForm({ [ATTRIBUTE_ID]: answers() });
    stage.form.content = localized(
      `{${ATTRIBUTE}, select, missing {Not known.} other {Known.}}\n\n${fieldBlockMarkdown(FIELD)}`,
    );
    expect(problemsOf(protocolWith(stage))).toEqual([
      {
        path: 'stages.0.form.content.en',
        message: CONTENT_DOCUMENT_PROBLEMS.unrecognisedLogic,
      },
    ]);
  });
});

// LEGACY(W3-E): a stage's own dynamic attributes.
describe('a dynamic attribute whose value its text cannot read', () => {
  it('is refused once, where the text shows it', () => {
    const egoForm = {
      id: testId('ego-form'),
      type: 'EgoForm',
      label: localized('About you'),
      dynamicAttributes: { [ATTRIBUTE_ID]: answers() },
      form: formOf([
        {
          id: FIELD,
          variable: 'egoAge',
          prompt: localized(`How old is {${ATTRIBUTE}}?`),
        },
      ]),
    };
    expect(problemsOf(protocolWith(egoForm))).toEqual([
      {
        path: 'stages.0.form.fields.0.prompt.en',
        message: expect.stringContaining('has a dynamic attribute that'),
      },
    ]);
  });

  it('names the rules of the dynamic attribute, not a logic block, when they are about a node that the wording does not refer to', () => {
    const egoForm = {
      id: testId('ego-form'),
      type: 'EgoForm',
      label: localized('About you'),
      conditions: {
        [CONDITION_ID]: {
          about: 'node',
          rules: [
            { type: 'edge', id: testId('rule'), options: { count: 'MOST' } },
          ],
        },
      },
      dynamicAttributes: {
        [ATTRIBUTE_ID]: {
          logic: 'conditions',
          cases: [
            { condition: CONDITION_ID, when: 'met', wording: localized('a') },
          ],
          otherwise: localized('b'),
        },
      },
      form: formOf([
        {
          id: FIELD,
          variable: 'egoAge',
          prompt: localized(`How old is {${ATTRIBUTE}}?`),
        },
      ]),
    };
    expect(
      problemsOf(protocolWith(egoForm)).filter(
        ({ path }) => path === 'stages.0.form.fields.0.prompt.en',
      ),
    ).toEqual([
      {
        path: 'stages.0.form.fields.0.prompt.en',
        message:
          'This wording has a dynamic attribute whose rules are about the node this stage is about, which this wording does not refer to.',
      },
    ]);
  });
});

// LEGACY(W3-E): a stage's own dynamic attributes.
describe('the wording of a version', () => {
  const OTHER_ID = testId('other-word');
  const OTHER = dynamicValueNameFor({ kind: 'dynamicAttribute', id: OTHER_ID });
  const NAME = nodeValue('name');
  const EGO_NAME = dynamicValueNameFor({
    kind: 'attribute',
    role: 'ego',
    variableId: testVariableId('egoName'),
  });
  // Versions for when the person's category is not known, and for any
  // other answer.
  const participant = (missing: string, other = 'they') =>
    answers({ missing: localized(missing), other: localized(other) });

  // A number of the participant, with `missing` shown when it is not known.
  const egoNumber = (missing: string) => ({
    logic: 'number',
    value: dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: testVariableId('egoAge'),
    }),
    missing: localized(missing),
    wording: localized('{count, plural, other {#}}'),
  });

  it('may be bold or italic and show values, as other one-line text does', () => {
    expect(
      DynamicAttributeSchema.safeParse(
        participant(`**your** friend {${NAME}}`, `*their* {${OTHER}}`),
      ).success,
    ).toBe(true);
    expect(
      DynamicAttributeSchema.safeParse({
        logic: 'number',
        value: nodeValue('age'),
        missing: localized(`{${NAME}}`),
        wording: localized(
          `{count, plural, one {**#** child of {${NAME}}} other {# *children* of {${NAME}}}}`,
        ),
      }).success,
    ).toBe(true);
  });

  it('cannot choose between versions inside its sentence', () => {
    // LEGACY(W3-E): a stage's own dynamic attribute.
    expect(
      problemsOf(
        protocolWith(
          alterForm({
            [ATTRIBUTE_ID]: participant(
              `{${CATEGORY}, select, missing {a} other {b}}`,
            ),
          }),
        ),
      ),
    ).toEqual([
      {
        path: `${AT}.missing.en`,
        message:
          'A version of a dynamic attribute cannot contain logic. Give the dynamic attribute a version for each case instead.',
      },
    ]);
    const number = DynamicAttributeSchema.safeParse({
      logic: 'number',
      value: nodeValue('age'),
      missing: localized(''),
      wording: localized(
        `{count, plural, one {{${CATEGORY}, select, missing {a} other {b}}} other {# children}}`,
      ),
    });
    expect(number.error?.issues.map(({ message }) => message)).toEqual([
      CONTENT_DOCUMENT_PROBLEMS.inlineChoice,
    ]);
  });

  it('shows the number of number wording only as "#"', () => {
    const result = DynamicAttributeSchema.safeParse({
      logic: 'number',
      value: nodeValue('age'),
      missing: localized(''),
      wording: localized('{count} children'),
    });
    expect(result.success).toBe(false);
    // Other wording has no number to show.
    expect(
      problemsOf(
        protocolWith(
          alterForm({ [ATTRIBUTE_ID]: participant('their {count} friends') }),
        ),
      ),
    ).toEqual([
      {
        path: `${AT}.missing.en`,
        message: expect.stringContaining('"count"'),
      },
    ]);
  });

  it('is accepted when it shows values that its stage can show', () => {
    expect(
      problemsOf(
        protocolWith(
          alterForm({
            [ATTRIBUTE_ID]: participant(`**your** {${NAME}}`, `{${EGO_NAME}}`),
          }),
        ),
      ),
    ).toEqual([]);
    expect(
      problemsOf(
        protocolWith(
          alterForm({
            [ATTRIBUTE_ID]: {
              logic: 'number',
              value: nodeValue('age'),
              missing: localized(''),
              wording: localized(
                `{count, plural, one {# year of {${NAME}}} other {# years of {${NAME}}}}`,
              ),
            },
          }),
        ),
      ),
    ).toEqual([]);
  });

  it('is refused where it shows an attribute or a dynamic attribute that does not exist', () => {
    const missingAttribute = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: testVariableId('nothing'),
    });
    expect(
      problemsOf(
        protocolWith(
          alterForm({
            [ATTRIBUTE_ID]: participant(`{${missingAttribute}}`, `{${OTHER}}`),
          }),
        ),
      ),
    ).toEqual([
      {
        path: `${AT}.missing.en`,
        message: 'This wording refers to an attribute that no longer exists.',
      },
      {
        path: `${AT}.other.en`,
        message:
          'This wording refers to a dynamic attribute that no longer exists.',
      },
    ]);
  });

  it('may show another dynamic attribute, which then counts as used', () => {
    expect(
      problemsOf(
        protocolWith(
          alterForm({
            [ATTRIBUTE_ID]: participant(`{${OTHER}}`),
            [OTHER_ID]: participant(`**you**`),
          }),
        ),
      ),
    ).toEqual([]);
  });

  it('needs the wording of a dynamic attribute shown through another in each language that shows it', () => {
    expect(
      problemsOf(
        protocolWith(
          alterForm({
            // Only the French wording shows the other dynamic attribute.
            [ATTRIBUTE_ID]: answers({
              missing: { en: 'them', fr: `{${OTHER}}` },
              answers: [],
              other: { en: 'they', fr: 'ils' },
            }),
            // Never written, so reported where it is shown: in French only.
            [OTHER_ID]: answers({ missing: {}, answers: [], other: {} }),
          }),
          ['en', 'fr'],
        ),
      ),
    ).toEqual([
      {
        path: `stages.0.dynamicAttributes.${OTHER_ID}.missing.fr`,
        message: 'Write this version in French.',
      },
      {
        path: `stages.0.dynamicAttributes.${OTHER_ID}.other.fr`,
        message: 'Write this version in French.',
      },
    ]);
  });

  it('cannot show its own dynamic attribute, directly or through another', () => {
    expect(
      problemsOf(
        protocolWith(
          alterForm({ [ATTRIBUTE_ID]: participant(`{${ATTRIBUTE}}`) }),
        ),
      ),
    ).toEqual([
      {
        path: `${AT}.missing.en`,
        message:
          'A dynamic attribute cannot show itself. Remove it from the wording of its own version.',
      },
    ]);
    const through =
      'This wording shows a dynamic attribute whose wording shows this dynamic attribute. A dynamic attribute cannot show itself, either directly or through another dynamic attribute.';
    expect(
      problemsOf(
        protocolWith(
          alterForm({
            [ATTRIBUTE_ID]: participant(`{${OTHER}}`),
            [OTHER_ID]: participant('you', `*{${ATTRIBUTE}}*`),
          }),
        ),
      ),
    ).toEqual([
      { path: `${AT}.missing.en`, message: through },
      {
        path: `stages.0.dynamicAttributes.${OTHER_ID}.other.en`,
        message: through,
      },
    ]);
  });

  it('is refused where a text shows it and cannot read a value that its wording shows', () => {
    const egoForm = {
      id: testId('ego-form'),
      type: 'EgoForm',
      label: localized('About you'),
      dynamicAttributes: {
        [ATTRIBUTE_ID]: egoNumber(`{${OTHER}}`),
        [OTHER_ID]: egoNumber(`{${NAME}}`),
      },
      form: formOf([
        {
          id: FIELD,
          variable: 'egoAge',
          prompt: localized(`How old is {${ATTRIBUTE}}?`),
        },
      ]),
    };
    expect(
      problemsOf(protocolWith(egoForm)).filter(
        ({ path }) => path === 'stages.0.form.fields.0.prompt.en',
      ),
    ).toEqual([
      {
        path: 'stages.0.form.fields.0.prompt.en',
        message: expect.stringContaining(
          'has a dynamic attribute that cannot use an attribute of the node this stage is about',
        ),
      },
    ]);
  });
});

// LEGACY(W3-E): a stage's own dynamic attributes.
describe('what a dynamic attribute reads and shows', () => {
  const A = testId('a');
  const B = testId('b');
  const C = testId('c');
  const show = (id: string) =>
    `{${dynamicValueNameFor({ kind: 'dynamicAttribute', id })}}`;
  const definitions = {
    [A]: {
      logic: 'participant',
      participant: localized(`${show(B)} {${CATEGORY}}`),
      otherwise: localized('they'),
    },
    [B]: {
      logic: 'number',
      value: nodeValue('age'),
      missing: localized(''),
      wording: localized(`{count, plural, other {# ${show(C)}}}`),
    },
    [C]: {
      logic: 'participant',
      participant: localized('you'),
      otherwise: localized(`{${nodeValue('name')}}`),
    },
  };

  it('follows the wording of the dynamic attributes it shows', () => {
    expect([...dynamicAttributesShownBy(A, definitions)].toSorted()).toEqual(
      [B, C].toSorted(),
    );
    expect(
      valueNamesReadThrough(
        [dynamicValueNameFor({ kind: 'dynamicAttribute', id: A })],
        definitions,
      ).toSorted(),
    ).toEqual(
      [
        dynamicValueNameFor({ kind: 'participant', role: 'node' }),
        CATEGORY,
        nodeValue('age'),
        nodeValue('name'),
      ].toSorted(),
    );
  });

  it('may show only dynamic attributes that do not show it', () => {
    const withCycle = {
      ...definitions,
      [C]: { ...definitions[C], otherwise: localized(show(A)) },
    };
    expect(dynamicAttributeMayShow(A, B, definitions)).toBe(true);
    expect(dynamicAttributeMayShow(C, B, definitions)).toBe(false);
    expect(dynamicAttributeMayShow(C, C, definitions)).toBe(false);
    expect(dynamicAttributeMayShow(C, A, definitions)).toBe(false);
    expect(dynamicAttributeMayShow(A, C, withCycle)).toBe(false);
    // Reading wording that shows itself still finishes.
    expect(dynamicAttributesShownBy(A, withCycle).has(A)).toBe(true);
  });
});

describe('the dynamic attributes of a codebook entity type', () => {
  const NICKNAME_ID = testId('nickname');
  const TITLE_ID = testId('title');
  const NICKNAME = dynamicValueNameFor({
    kind: 'dynamicAttribute',
    role: 'node',
    id: NICKNAME_ID,
  });
  const TITLE = dynamicValueNameFor({
    kind: 'dynamicAttribute',
    role: 'node',
    id: TITLE_ID,
  });
  const NODE_LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });
  const NAME = nodeValue('name');
  const AGE = nodeValue('age');
  const NUMBER_FUNCTION = testId('number-function');
  const DEFINITIONS = `codebook.node.${PERSON}`;
  const NICKNAME_AT = `${DEFINITIONS}.dynamicAttributes.${NICKNAME_ID}`;

  /** A dynamic attribute of the person type called `name`. */
  const same = (wording: unknown, name = 'Nickname') => ({
    name,
    logic: 'same',
    wording,
  });

  /**
   * A Name Generator whose form, in each language of `text`, asks `text`
   * about the person being added.
   */
  const promptShowing = (text: Readonly<Record<string, string>>) => {
    const [nameGenerator] = createBaseProtocol().stages;
    return {
      ...nameGenerator,
      form: {
        title: Object.fromEntries(
          Object.keys(text).map((locale) => [locale, 'Add person']),
        ),
        content: Object.fromEntries(
          Object.keys(text).map((locale) => [
            locale,
            fieldBlockMarkdown(NAME_FIELD),
          ]),
        ),
        fields: [{ id: NAME_FIELD, variable: 'name', prompt: text }],
      },
    };
  };

  it('is never refused for being unused', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: { [NICKNAME_ID]: same({ en: 'Pal' }) },
          },
        }),
      ),
    ).toEqual([]);
  });

  it('may be shown by any stage whose node type it belongs to', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: { [NICKNAME_ID]: same({ en: 'Pal' }) },
          },
          stages: [promptShowing({ en: `What is {${NICKNAME}}’s name?` })],
        }),
      ),
    ).toEqual([]);
  });

  it('is refused where text shows one that the type does not have', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          stages: [promptShowing({ en: `What is {${NICKNAME}}’s name?` })],
        }),
      ),
    ).toEqual([
      {
        path: 'stages.0.form.fields.0.prompt.en',
        message:
          'This wording refers to a dynamic attribute that no longer exists.',
      },
    ]);
  });

  it('refuses a case whose condition the type does not have', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: {
              [NICKNAME_ID]: {
                name: 'Nickname',
                logic: 'conditions',
                cases: [
                  {
                    condition: testId('gone'),
                    when: 'met',
                    wording: { en: 'Pal' },
                  },
                ],
                otherwise: { en: 'Friend' },
              },
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: `${NICKNAME_AT}.cases.0.condition`,
        message: 'The rules that choose this version no longer exist.',
      },
    ]);
  });

  it('chooses wording for a number by a function whose result is a number', () => {
    const numberOf = (value: string) => ({
      name: 'Place',
      logic: 'number',
      value,
      missing: { en: '' },
      wording: { en: '{count, plural, one {#st} other {#th}}' },
    });
    const functions = {
      [NUMBER_FUNCTION]: { function: 'nodeNumber', about: 'node' },
      [testId('text-function')]: {
        function: 'findAttribute',
        about: 'node',
        search: 'name',
      },
    };
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            functions,
            dynamicAttributes: {
              [NICKNAME_ID]: numberOf(
                dynamicValueNameFor({ kind: 'function', id: NUMBER_FUNCTION }),
              ),
            },
          },
        }),
      ),
    ).toEqual([]);
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            functions,
            dynamicAttributes: {
              [NICKNAME_ID]: numberOf(
                dynamicValueNameFor({
                  kind: 'function',
                  id: testId('text-function'),
                }),
              ),
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: `${NICKNAME_AT}.value`,
        message:
          'Only a number or scalar attribute, or a function whose result is a number, can have wording for singular or plural numbers.',
      },
    ]);
  });

  it('reads only its own entity', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: {
              [NICKNAME_ID]: {
                name: 'Nickname',
                logic: 'number',
                value: dynamicValueNameFor({
                  kind: 'attribute',
                  role: 'ego',
                  variableId: testVariableId('egoAge'),
                }),
                missing: { en: '' },
                wording: { en: '{count, plural, other {#}}' },
              },
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: `${NICKNAME_AT}.value`,
        message: expect.stringContaining('does not refer to the participant'),
      },
    ]);
  });

  it('refuses an answer given twice', () => {
    const friend = optionCaseKey(
      testId(`option/${testVariableId('category')}/friend`),
    );
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: {
              [NICKNAME_ID]: {
                name: 'Nickname',
                logic: 'answers',
                value: CATEGORY,
                missing: { en: '' },
                answers: [
                  { answer: friend, wording: { en: 'Pal' } },
                  { answer: friend, wording: { en: 'Buddy' } },
                ],
                other: { en: '' },
              },
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: `${NICKNAME_AT}.answers.1.answer`,
        message: 'This answer already has a version.',
      },
    ]);
  });

  it('cannot show itself, directly, through another, or through the Label', () => {
    const problems = codebookProblemsOf(
      protocolWithDefinitions({
        person: {
          dynamicAttributes: {
            [NICKNAME_ID]: same({ en: `{${TITLE}} {${NAME}}` }),
            [TITLE_ID]: same({ en: `Dr {${NICKNAME}}` }, 'Title'),
          },
          label: {
            logic: 'same',
            wording: { everyLanguage: `{${NODE_LABEL}}` },
          },
        },
      }),
    );
    expect(problems).toEqual(
      expect.arrayContaining([
        {
          path: `${NICKNAME_AT}.wording.en`,
          message: expect.stringContaining('through another dynamic attribute'),
        },
        {
          path: `${DEFINITIONS}.dynamicAttributes.${TITLE_ID}.wording.en`,
          message: expect.stringContaining('through another dynamic attribute'),
        },
        {
          path: `${DEFINITIONS}.label.wording.everyLanguage`,
          message:
            'A dynamic attribute cannot show itself. Remove it from the wording of its own version.',
        },
      ]),
    );
  });

  it('may show the Label and other dynamic attributes of its type', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: {
              [NICKNAME_ID]: same({ everyLanguage: `{${NODE_LABEL}} ⭐` }),
              [TITLE_ID]: same({ en: `Dr {${NICKNAME}}` }, 'Title'),
            },
          },
        }),
      ),
    ).toEqual([]);
  });

  it('refuses logic inside a version', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: {
              [NICKNAME_ID]: same({
                en: `{${CATEGORY}, select, missing {a} other {b}}`,
              }),
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: `${NICKNAME_AT}.wording.en`,
        message:
          'A version of a dynamic attribute cannot contain logic. Give the dynamic attribute a version for each case instead.',
      },
    ]);
  });

  it('checks the values that a version written once for every language shows', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: {
              [NICKNAME_ID]: same({ everyLanguage: `{${nodeValue('gone')}}` }),
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: `${NICKNAME_AT}.wording.everyLanguage`,
        message: 'This wording refers to an attribute that no longer exists.',
      },
    ]);
  });

  it('checks the values that a version written in each language shows', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: {
              [NICKNAME_ID]: same({ en: `Pal {${nodeValue('gone')}}` }),
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: `${NICKNAME_AT}.wording.en`,
        message: 'This wording refers to an attribute that no longer exists.',
      },
    ]);
  });

  it('may show an encrypted attribute in a node type’s definitions only', () => {
    const encrypted = {
      variables: {
        ...createBaseProtocol().codebook.node.person.variables,
        name: {
          name: 'Name',
          type: 'text',
          component: 'Text',
          encrypted: true,
        },
      },
    };
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            ...encrypted,
            dynamicAttributes: {
              [NICKNAME_ID]: same({ everyLanguage: `{${NAME}}` }),
            },
          },
        }),
      ),
    ).toEqual([]);
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: encrypted,
          stages: [promptShowing({ en: `Is {${NAME}} right?` })],
        }),
      ),
    ).toEqual([
      expect.objectContaining({
        path: 'stages.0.form.fields.0.prompt.en',
        message: expect.stringContaining('because the attribute is encrypted'),
      }),
    ]);
  });

  describe('the languages that need its wording', () => {
    const BILINGUAL = ['en', 'es'];

    it('are every language for the Label', () => {
      expect(
        codebookProblemsOf(
          protocolWithDefinitions({
            locales: BILINGUAL,
            // Spanish has no language to fall back to but English.
            person: { label: { logic: 'same', wording: { es: 'Alguien' } } },
          }),
        ),
      ).toEqual([
        {
          path: `${DEFINITIONS}.label.wording.en`,
          message: 'Write this version in English.',
        },
      ]);
    });

    it('are none for a dynamic attribute that no text shows', () => {
      expect(
        codebookProblemsOf(
          protocolWithDefinitions({
            locales: BILINGUAL,
            person: {
              dynamicAttributes: { [NICKNAME_ID]: same({ en: 'Pal' }) },
            },
          }),
        ),
      ).toEqual([]);
    });

    it('are the languages of the text that shows it', () => {
      const protocol = (en: string) =>
        protocolWithDefinitions({
          locales: BILINGUAL,
          person: {
            dynamicAttributes: { [NICKNAME_ID]: same({ es: 'Amigo' }) },
          },
          stages: [promptShowing({ en, es: `¿Quién es {${NICKNAME}}?` })],
        });
      expect(codebookProblemsOf(protocol('Who is it?'))).toEqual([]);
      expect(codebookProblemsOf(protocol(`Who is {${NICKNAME}}?`))).toEqual([
        {
          path: `${NICKNAME_AT}.wording.en`,
          message: 'Write this version in English.',
        },
      ]);
    });

    it('are every language for a dynamic attribute that the Label shows', () => {
      expect(
        codebookProblemsOf(
          protocolWithDefinitions({
            locales: BILINGUAL,
            person: {
              label: {
                logic: 'same',
                wording: { everyLanguage: `{${NICKNAME}}` },
              },
              dynamicAttributes: { [NICKNAME_ID]: same({ es: 'Amigo' }) },
            },
          }),
        ),
      ).toEqual([
        {
          path: `${NICKNAME_AT}.wording.en`,
          message: 'Write this version in English.',
        },
      ]);
    });

    it('are none for a version written once for every language, or as interface text', () => {
      expect(
        codebookProblemsOf(
          protocolWithDefinitions({
            locales: BILINGUAL,
            person: {
              label: {
                logic: 'answers',
                value: CATEGORY,
                missing: { interfaceText: 'nodeNumberLabel' },
                answers: [],
                other: { everyLanguage: `{${NAME}} ⭐` },
              },
            },
          }),
        ),
      ).toEqual([]);
    });
  });

  describe('in the translation table', () => {
    const BILINGUAL = ['en', 'es'];
    const warningsAt = (protocol: unknown, at: string) =>
      analyzeProtocolLocalization(ProtocolSchemaV9.parse(protocol)).filter(
        ({ path }) => path.join('.').startsWith(at),
      );

    it('expects a dynamic attribute only in the languages whose text shows it', () => {
      const protocol = (en: string) =>
        protocolWithDefinitions({
          locales: BILINGUAL,
          person: {
            dynamicAttributes: { [NICKNAME_ID]: same({ en: 'Pal' }) },
          },
          stages: [promptShowing({ en, es: `¿Quién es {${NICKNAME}}?` })],
        });
      expect(
        warningsAt(protocol('Who is it?'), NICKNAME_AT).map(
          ({ code, locale, fallbackLocale }) => ({
            code,
            locale,
            fallbackLocale,
          }),
        ),
      ).toEqual([
        { code: 'missing-translation', locale: 'es', fallbackLocale: 'en' },
      ]);
      expect(
        expectedLocalesOf(
          `${NICKNAME_AT}.wording`.split('.'),
          protocolWithDefinitions({
            locales: BILINGUAL,
            person: {
              dynamicAttributes: { [NICKNAME_ID]: same({ en: 'Pal' }) },
            },
            stages: [
              promptShowing({ en: `Who is {${NICKNAME}}?`, es: '¿Quién?' }),
            ],
          }) as never,
        ),
      ).toEqual(['en']);
    });

    it('expects a node type’s Label in every language', () => {
      expect(
        warningsAt(
          protocolWithDefinitions({
            locales: BILINGUAL,
            person: { label: { logic: 'same', wording: { en: 'Someone' } } },
          }),
          `${DEFINITIONS}.label`,
        ).map(({ locale }) => locale),
      ).toEqual(['es']);
    });

    it('has no row for a version written once for every language, or as interface text', () => {
      expect(
        warningsAt(
          protocolWithDefinitions({
            locales: BILINGUAL,
            person: {
              label: {
                logic: 'answers',
                value: CATEGORY,
                missing: { interfaceText: 'nodeNumberLabel' },
                answers: [],
                other: { everyLanguage: `{${NAME}} ⭐` },
              },
            },
          }),
          `${DEFINITIONS}.label`,
        ),
      ).toEqual([]);
    });

    it('reports the versions of inline logic that a translation leaves out', () => {
      const friend = optionCaseKey(
        testId(`option/${testVariableId('category')}/friend`),
      );
      const protocol = protocolWithDefinitions({
        locales: BILINGUAL,
        stages: [
          promptShowing({
            en: `Name of {${CATEGORY}, select, missing {this person} ${friend} {your friend} other {your relative}}?`,
            es: `¿Nombre de {${CATEGORY}, select, missing {esta persona} other {tu pariente}}?`,
          }),
        ],
      });
      expect(warningsAt(protocol, 'stages.0.form.fields.0.prompt')).toEqual([
        {
          code: 'missing-version',
          path: ['stages', 0, 'form', 'fields', 0, 'prompt'],
          locale: 'es',
          isDefaultLocale: false,
          fallbackLocale: 'es',
          versions: [{ argument: CATEGORY, key: friend }],
        },
      ]);
    });

    it('expects a dynamic attribute in the languages whose text shows a function that reads it', () => {
      const FUNCTION_ID = testId('initials');
      const FUNCTION = dynamicValueNameFor({
        kind: 'function',
        id: FUNCTION_ID,
      });
      const initials = {
        [FUNCTION_ID]: { function: 'initials', value: NICKNAME },
      };
      const nickname = { [NICKNAME_ID]: same({ en: 'Pal' }) };
      const missing = (protocol: unknown) =>
        warningsAt(protocol, NICKNAME_AT).map(({ code, locale }) => ({
          code,
          locale,
        }));
      // A stage's text, through a function of the stage.
      expect(
        missing(
          protocolWithDefinitions({
            locales: BILINGUAL,
            person: { dynamicAttributes: nickname },
            stages: [
              {
                ...promptShowing({
                  en: 'Who is it?',
                  es: `¿Quién es {${FUNCTION}}?`,
                }),
                functions: initials,
              },
            ],
          }),
        ),
      ).toEqual([{ code: 'missing-translation', locale: 'es' }]);
      // The Label, through a function of the node type.
      expect(
        missing(
          protocolWithDefinitions({
            locales: BILINGUAL,
            person: {
              functions: initials,
              label: {
                logic: 'same',
                wording: { everyLanguage: `{${FUNCTION}}` },
              },
              dynamicAttributes: nickname,
            },
          }),
        ),
      ).toEqual([{ code: 'missing-translation', locale: 'es' }]);
    });

    describe('reports the versions of an If… that a translation leaves out', () => {
      const KNOWN_ID = testId('known');
      const NAMED_ID = testId('named');
      const KNOWN = dynamicValueNameFor({
        kind: 'condition',
        conditionId: KNOWN_ID,
      });
      const NAMED = dynamicValueNameFor({
        kind: 'condition',
        conditionId: NAMED_ID,
      });
      const egoRule = {
        type: 'ego',
        id: testId('rule'),
        options: { attribute: 'egoName', operator: 'EXISTS' },
      };
      const PROMPT = 'stages.0.form.fields.0.prompt';
      const asking = (en: string, es: string) =>
        protocolWithDefinitions({
          locales: BILINGUAL,
          stages: [
            {
              ...promptShowing({ en, es }),
              conditions: {
                [KNOWN_ID]: { rules: [egoRule] },
                [NAMED_ID]: { rules: [{ ...egoRule, id: testId('rule-2') }] },
              },
            },
          ],
        });
      const ELSE_IF = `{${KNOWN}, select, true {Are you} other {{${NAMED}, select, true {Is {${NAME}}} other {Is this person}}}} living?`;

      it('reports a condition that the default language’s logic gained (else if)', () => {
        expect(
          warningsAt(
            asking(
              ELSE_IF,
              `{${KNOWN}, select, true {¿Estás} other {¿Está esta persona}} viva?`,
            ),
            PROMPT,
          ),
        ).toEqual([
          {
            code: 'missing-version',
            path: ['stages', 0, 'form', 'fields', 0, 'prompt'],
            locale: 'es',
            isDefaultLocale: false,
            fallbackLocale: 'es',
            versions: [{ argument: NAMED, key: 'true' }],
          },
        ]);
      });

      it('reports nothing for a translation that gives every condition', () => {
        expect(
          warningsAt(
            asking(
              ELSE_IF,
              `{${KNOWN}, select, true {¿Estás} other {{${NAMED}, select, true {¿Está {${NAME}}} other {¿Está esta persona}}}} viva?`,
            ),
            PROMPT,
          ),
        ).toEqual([]);
      });

      it('reports nothing for an If not… on the same condition', () => {
        expect(
          warningsAt(
            asking(
              `{${KNOWN}, select, true {Are you} other {Is this person}} living?`,
              `{${KNOWN}, select, false {¿Está esta persona} other {¿Estás}} viva?`,
            ),
            PROMPT,
          ),
        ).toEqual([]);
      });
    });
  });

  it('collects only the versions written in each language as localized strings', () => {
    const protocol = protocolWithDefinitions({
      person: {
        dynamicAttributes: { [NICKNAME_ID]: same({ en: 'Pal' }) },
      },
    });
    expect(
      collectLocalizedStringsFromSchema(ProtocolStructureSchema, protocol)
        .filter(({ place }) => place.kind === 'dynamicAttributeWording')
        .map(({ path }) => path.join('.')),
    ).toEqual([`${NICKNAME_AT}.wording`]);
  });

  it('lists the age of a node in a number version of its own type', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: {
              [NICKNAME_ID]: {
                name: 'Age wording',
                logic: 'number',
                value: AGE,
                missing: { everyLanguage: '' },
                wording: { everyLanguage: '{count, plural, other {#}}' },
              },
            },
          },
        }),
      ),
    ).toEqual([]);
  });
});
