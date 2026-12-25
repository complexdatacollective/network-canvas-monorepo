import { describe, expect, it } from 'vitest';

import { testId, testVariableId } from '../../../__tests__/testIds.ts';
import { analyzeProtocolLocalization } from '../../../localization/analyzeProtocolLocalization.ts';
import { fieldBlockMarkdown } from '../../../localization/fieldBlock.ts';
import { collectLocalizedStringsFromSchema } from '../../../utils/collectLocalizedStrings.ts';
import { createBaseProtocol } from '../../../utils/test-utils.ts';
import { dynamicValueNameFor, optionCaseKey } from '../dynamic-value-names.ts';
import { ProtocolStructureSchema } from '../protocol-structure.ts';
import { ProtocolSchemaV9 } from '../schema.ts';
import {
  PERSON,
  problemsOf as codebookProblemsOf,
  protocolWithDefinitions,
} from './codebookFixtures.ts';

const NAME_FIELD = testId('field-name');

const nodeValue = (variable: string) =>
  dynamicValueNameFor({
    kind: 'attribute',
    role: 'node',
    variableId: testVariableId(variable),
  });
const CATEGORY = nodeValue('category');

describe('the dynamic attributes of a codebook entity type', () => {
  const NICKNAME_ID = testId('nickname');
  const AGE_GROUP_ID = testId('age-group');
  const IS_ADULT_ID = testId('is-adult');
  const NICKNAME = dynamicValueNameFor({
    kind: 'dynamicAttribute',
    role: 'node',
    id: NICKNAME_ID,
  });
  const IS_ADULT = dynamicValueNameFor({
    kind: 'condition',
    conditionId: IS_ADULT_ID,
  });
  const NAME = nodeValue('name');
  const AGE = nodeValue('age');
  const DEFINITIONS = `codebook.node.${PERSON}`;
  const FRIEND = optionCaseKey(
    testId(`option/${testVariableId('category')}/friend`),
  );

  /** A dynamic attribute of the person type: its Name. */
  const NICKNAME_ATTRIBUTE = {
    [NICKNAME_ID]: { name: 'Nickname', type: 'text', value: { value: NAME } },
  };

  /** A condition of the person type: whether the person is an adult. */
  const known = {
    [IS_ADULT_ID]: {
      about: 'node',
      rules: [
        {
          type: 'node',
          id: testId('is-adult-rule'),
          options: {
            type: PERSON,
            attribute: testVariableId('age'),
            operator: 'GREATER_THAN_OR_EQUAL',
            value: 18,
          },
        },
      ],
    },
  };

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
            dynamicAttributes: NICKNAME_ATTRIBUTE,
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
            dynamicAttributes: NICKNAME_ATTRIBUTE,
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

  describe('and the label, which may contain conditional text', () => {
    const accepted = (text: string) =>
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            conditions: known,
            label: { en: text },
          },
        }),
      );

    it('choosing by a condition of the type', () => {
      expect(
        accepted(`{${IS_ADULT}, select, true {{${NAME}}} other {Someone}}`),
      ).toEqual([]);
    });

    it('choosing by the answer to a question', () => {
      expect(
        accepted(
          `{${CATEGORY}, select, missing {Someone} ${FRIEND} {Your friend} other {Your relative}}`,
        ),
      ).toEqual([]);
    });

    it('choosing wording for a number', () => {
      expect(
        accepted(
          `{${AGE}, select, missing {Someone} other {{${AGE}, plural, one {# year old} other {# years old}}}}`,
        ),
      ).toEqual([]);
    });

    it('with different logic in each language', () => {
      const text = {
        en: `{${IS_ADULT}, select, true {{${NAME}}} other {Someone}}`,
        es: `{${CATEGORY}, select, missing {Alguien} other {{${NAME}}}}`,
      };
      expect(
        codebookProblemsOf(
          protocolWithDefinitions({
            locales: ['en', 'es'],
            person: {
              conditions: known,
              label: text,
            },
          }),
        ),
      ).toEqual([]);
    });

    it('refuses a condition that the type does not have', () => {
      expect(
        codebookProblemsOf(
          protocolWithDefinitions({
            person: {
              label: {
                en: `{${IS_ADULT}, select, true {Pal} other {Friend}}`,
              },
            },
          }),
        ),
      ).toEqual([
        {
          path: `${DEFINITIONS}.label.en`,
          message: expect.stringContaining('no longer exist'),
        },
      ]);
    });
  });

  it('leaves the label only its own entity to show', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            label: {
              en: `{${dynamicValueNameFor({
                kind: 'attribute',
                role: 'ego',
                variableId: testVariableId('egoName'),
              })}}`,
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: `${DEFINITIONS}.label.en`,
        message: expect.stringContaining('an attribute of the ego'),
      },
    ]);
  });

  it('may be shown by the label of its type', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            label: { en: `{${NICKNAME}} ⭐` },
            dynamicAttributes: NICKNAME_ATTRIBUTE,
          },
        }),
      ),
    ).toEqual([]);
  });

  it('lets the label of a node type, but not the text of a stage, show an encrypted attribute', () => {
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
            label: { en: `{${NAME}}` },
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

  describe('in the translation table', () => {
    const BILINGUAL = ['en', 'es'];
    const warningsAt = (protocol: unknown, at: string) =>
      analyzeProtocolLocalization(ProtocolSchemaV9.parse(protocol)).filter(
        ({ path }) => path.join('.').startsWith(at),
      );

    it('expects the label in every language, as other text, and nothing of a dynamic attribute that has no words', () => {
      const protocol = protocolWithDefinitions({
        locales: BILINGUAL,
        person: {
          label: { en: 'Someone' },
          dynamicAttributes: NICKNAME_ATTRIBUTE,
        },
      });
      expect(
        [
          ...warningsAt(protocol, `${DEFINITIONS}.label`),
          ...warningsAt(protocol, `${DEFINITIONS}.dynamicAttributes`),
        ].map(({ code, path, locale }) => ({
          code,
          path: path.join('.'),
          locale,
        })),
      ).toEqual([
        {
          code: 'missing-translation',
          path: `${DEFINITIONS}.label`,
          locale: 'es',
        },
      ]);
    });

    it('reports the versions of conditional text that a translation leaves out', () => {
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

      it('reports the versions that a translation leaves empty while the default language’s have words', () => {
        expect(
          warningsAt(
            asking(
              `{${KNOWN}, select, true {Are you} other {Is this person}} living?`,
              `{${KNOWN}, select, true {} other {¿Está esta persona}} viva?`,
            ),
            PROMPT,
          ),
        ).toEqual([
          {
            code: 'untranslated-version',
            path: ['stages', 0, 'form', 'fields', 0, 'prompt'],
            locale: 'es',
            isDefaultLocale: false,
            fallbackLocale: 'es',
            versions: [{ argument: KNOWN, key: 'true' }],
          },
        ]);
      });

      it('reports nothing for a version that the default language leaves empty too', () => {
        expect(
          warningsAt(
            asking(
              `Are you{${KNOWN}, select, true {} other { really}} living?`,
              `¿Estás{${KNOWN}, select, true {} other { realmente}} viva?`,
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

  it('collects the label and the labels of a dynamic attribute’s options as text', () => {
    const protocol = protocolWithDefinitions({
      person: {
        label: { en: 'Someone' },
        conditions: known,
        dynamicAttributes: {
          ...NICKNAME_ATTRIBUTE,
          [AGE_GROUP_ID]: {
            name: 'Age group',
            type: 'categorical',
            options: [
              { id: testId('adult'), value: 'adult', label: { en: 'Adult' } },
              { id: testId('child'), value: 'child', label: { en: 'Child' } },
            ],
            value: {
              cases: [
                {
                  conditionId: IS_ADULT_ID,
                  when: 'met',
                  value: { option: testId('adult') },
                },
              ],
              otherwise: { option: testId('child') },
            },
          },
        },
      },
    });
    expect(codebookProblemsOf(protocol)).toEqual([]);
    expect(
      collectLocalizedStringsFromSchema(ProtocolStructureSchema, protocol)
        .filter(({ path }) =>
          [`${DEFINITIONS}.label`, `${DEFINITIONS}.dynamicAttributes`].some(
            (at) => path.join('.').startsWith(at),
          ),
        )
        .map(({ path, dynamicValues }) => ({
          path: path.join('.'),
          dynamicValues,
        })),
    ).toEqual([
      {
        path: `${DEFINITIONS}.label`,
        dynamicValues: 'codebookDefinition',
      },
      ...[0, 1].map((index) => ({
        path: `${DEFINITIONS}.dynamicAttributes.${AGE_GROUP_ID}.options.${index}.label`,
        dynamicValues: undefined,
      })),
    ]);
  });
});
