import { describe, expect, it } from 'vitest';

import { testId, testVariableId } from '../../../__tests__/testIds.ts';
import {
  analyzeProtocolLocalization,
  expectedLocalesOf,
} from '../../../localization/analyzeProtocolLocalization.ts';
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
  const TITLE_ID = testId('title');
  const IS_ADULT_ID = testId('is-adult');
  const INITIALS_ID = testId('initials');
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
  const IS_ADULT = dynamicValueNameFor({
    kind: 'condition',
    conditionId: IS_ADULT_ID,
  });
  const INITIALS = dynamicValueNameFor({ kind: 'function', id: INITIALS_ID });
  const NODE_LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });
  const NAME = nodeValue('name');
  const AGE = nodeValue('age');
  const DEFINITIONS = `codebook.node.${PERSON}`;
  const NICKNAME_AT = `${DEFINITIONS}.dynamicAttributes.${NICKNAME_ID}`;
  const TITLE_AT = `${DEFINITIONS}.dynamicAttributes.${TITLE_ID}`;
  const FRIEND = optionCaseKey(
    testId(`option/${testVariableId('category')}/friend`),
  );

  /** A dynamic attribute of the person type called `name`. */
  const named = (
    text: Readonly<Record<string, string>>,
    name = 'Nickname',
  ) => ({
    name,
    text,
  });

  /** A condition of the person type: whether the node is the participant. */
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
            dynamicAttributes: { [NICKNAME_ID]: named({ en: 'Pal' }) },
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
            dynamicAttributes: { [NICKNAME_ID]: named({ en: 'Pal' }) },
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

  describe('and the Label, whose text may contain inline logic', () => {
    const accepted = (text: string) =>
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            conditions: known,
            label: { en: text },
            dynamicAttributes: { [NICKNAME_ID]: named({ en: text }) },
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
              dynamicAttributes: { [NICKNAME_ID]: named(text) },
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
              dynamicAttributes: {
                [NICKNAME_ID]: named({
                  en: `{${IS_ADULT}, select, true {Pal} other {Friend}}`,
                }),
              },
            },
          }),
        ),
      ).toEqual([
        {
          path: `${NICKNAME_AT}.text.en`,
          message: expect.stringContaining('no longer exist'),
        },
      ]);
    });
  });

  it('reads only its own entity', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: {
              [NICKNAME_ID]: named({
                en: `{${dynamicValueNameFor({
                  kind: 'attribute',
                  role: 'ego',
                  variableId: testVariableId('egoName'),
                })}}`,
              }),
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: `${NICKNAME_AT}.text.en`,
        message: expect.stringContaining('participant'),
      },
    ]);
  });

  describe('cannot show itself', () => {
    const SHOWS_ITSELF =
      'A dynamic attribute cannot show itself. Remove it from its own value.';
    const THROUGH = expect.stringContaining(
      'either directly or through another dynamic attribute',
    );

    it('directly', () => {
      expect(
        codebookProblemsOf(
          protocolWithDefinitions({
            person: {
              dynamicAttributes: {
                [NICKNAME_ID]: named({ en: `Dear {${NICKNAME}}` }),
              },
              label: { en: `{${NODE_LABEL}} ⭐` },
            },
          }),
        ),
      ).toEqual([
        { path: `${NICKNAME_AT}.text.en`, message: SHOWS_ITSELF },
        { path: `${DEFINITIONS}.label.en`, message: SHOWS_ITSELF },
      ]);
    });

    it('through another dynamic attribute', () => {
      expect(
        codebookProblemsOf(
          protocolWithDefinitions({
            person: {
              dynamicAttributes: {
                [NICKNAME_ID]: named({ en: `{${TITLE}} {${NAME}}` }),
                [TITLE_ID]: named({ en: `Dr {${NICKNAME}}` }, 'Title'),
              },
            },
          }),
        ),
      ).toEqual([
        { path: `${NICKNAME_AT}.text.en`, message: THROUGH },
        { path: `${TITLE_AT}.text.en`, message: THROUGH },
      ]);
    });

    it('through the Label', () => {
      expect(
        codebookProblemsOf(
          protocolWithDefinitions({
            person: {
              label: { en: `{${NICKNAME}}` },
              dynamicAttributes: {
                [NICKNAME_ID]: named({ en: `Dear {${NODE_LABEL}}` }),
              },
            },
          }),
        ),
      ).toEqual([
        { path: `${NICKNAME_AT}.text.en`, message: THROUGH },
        { path: `${DEFINITIONS}.label.en`, message: THROUGH },
      ]);
    });

    it('through First letters', () => {
      expect(
        codebookProblemsOf(
          protocolWithDefinitions({
            person: {
              functions: {
                [INITIALS_ID]: {
                  function: 'firstLetters',
                  from: { value: NICKNAME },
                  count: { number: 1 },
                },
              },
              dynamicAttributes: {
                [NICKNAME_ID]: named({ en: `{${INITIALS}}.` }),
              },
            },
          }),
        ),
      ).toContainEqual({
        path: `${NICKNAME_AT}.text.en`,
        message: SHOWS_ITSELF,
      });
    });
  });

  it('may show the Label and other dynamic attributes of its type', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            label: { en: `{${NAME}}` },
            dynamicAttributes: {
              [NICKNAME_ID]: named({ en: `{${NODE_LABEL}} ⭐` }),
              [TITLE_ID]: named({ en: `Dr {${NICKNAME}}` }, 'Title'),
            },
          },
        }),
      ),
    ).toEqual([]);
  });

  it('checks the values that its text shows', () => {
    expect(
      codebookProblemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: {
              [NICKNAME_ID]: named({ en: `Pal {${nodeValue('gone')}}` }),
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: `${NICKNAME_AT}.text.en`,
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
            dynamicAttributes: { [NICKNAME_ID]: named({ en: `{${NAME}}` }) },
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

    it('expects the text of a dynamic attribute and of the Label in every language, as other text', () => {
      const protocol = protocolWithDefinitions({
        locales: BILINGUAL,
        person: {
          label: { en: 'Someone' },
          dynamicAttributes: { [NICKNAME_ID]: named({ en: 'Pal' }) },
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
        {
          code: 'missing-translation',
          path: `${NICKNAME_AT}.text`,
          locale: 'es',
        },
      ]);
      expect(
        expectedLocalesOf(`${NICKNAME_AT}.text`.split('.'), protocol as never),
      ).toEqual(BILINGUAL);
    });

    it('has no row for the default Label', () => {
      expect(
        warningsAt(
          protocolWithDefinitions({ locales: BILINGUAL }),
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

  it('collects its text, and the Label’s, as text of the type', () => {
    const protocol = protocolWithDefinitions({
      person: {
        label: { en: 'Someone' },
        dynamicAttributes: { [NICKNAME_ID]: named({ en: 'Pal' }) },
      },
    });
    expect(
      collectLocalizedStringsFromSchema(ProtocolStructureSchema, protocol)
        .filter(({ path }) =>
          [`${DEFINITIONS}.label`, `${DEFINITIONS}.dynamicAttributes`].some(
            (at) => path.join('.').startsWith(at),
          ),
        )
        .map(({ path, place, dynamicValues }) => ({
          path: path.join('.'),
          kind: place.kind,
          dynamicValues,
        })),
    ).toEqual([
      {
        path: `${DEFINITIONS}.label`,
        kind: 'text',
        dynamicValues: 'codebookDefinition',
      },
      {
        path: `${NICKNAME_AT}.text`,
        kind: 'text',
        dynamicValues: 'codebookDefinition',
      },
    ]);
  });
});
