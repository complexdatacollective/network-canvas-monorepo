import { describe, expect, it } from 'vitest';

import {
  SUPPLIED_WORDING,
  withInterfaceText,
  withoutSuppliedWording,
  withSuppliedWording,
  familyPedigreeWordingIn,
} from '@codaco/interview/supplied-wording';
import {
  testId,
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  collectLocalizedStrings,
  createDefaultFinishSessionStage,
  type CurrentProtocol,
  DEFAULT_FINISH_SESSION_TEXT,
  defaultNodeLabel,
  defaultNodeLabelWording,
  dynamicValueNameFor,
  escapeMessageText,
  fieldBlockMarkdown,
  type LocalizedStringHit,
  messageText,
  PEDIGREE_RELATIONSHIP_KINDS,
  PEDIGREE_SEX_ASSIGNED_AT_BIRTH,
  suppliedOptionLabel,
  suppliedOptionLabels,
  textPlaceOf,
  validateProtocol,
  createProtocolObjectId,
  ProtocolObjectIdSchema,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import {
  addLocales,
  changeLocale,
  getLocaleRemovalImpact,
  type LocaleOperationResult,
  removeLocale,
  rewriteLocalizedStrings,
  setDefaultLocale,
  setFallbackLocale,
  movedLocale,
  setTranslation,
  setTranslations,
  localeRemoval,
  withoutLocale,
} from '../localeOperations';

const WELCOME_STAGE_ID = ProtocolObjectIdSchema.parse(
  'da94e169-2dcf-49da-869f-39ba817f1b46',
);
const FINISH_STAGE_ID = ProtocolObjectIdSchema.parse(
  'f9e2f826-c19e-4369-8727-e6db2d470999',
);
const FAMILY_PEDIGREE_STAGE_ID = ProtocolObjectIdSchema.parse(
  'b5d4c50b-95b7-43cc-8a2e-7d1b0f19fcde',
);

const NODE_TYPE = testTypeId('person');
const VARIABLE = testVariableId('closeness');
const RELATIVE = testTypeId('relative');
const FAMILY = testTypeId('family');
const SEX = testVariableId('sex');
const REL_TYPE = testVariableId('relType');

// Every declared locale gets the same text, so no settings string exists
// in one language only.
const everyLocale = (
  localization: CurrentProtocol['localization'],
  text: string,
): Record<string, string> =>
  Object.fromEntries(localization.locales.map((locale) => [locale, text]));

/** The starting label of a node type, as a protocol in `locales` has it. */
const startingLabel = (locales: readonly string[]) =>
  defaultNodeLabel(defaultNodeLabelWording(SUPPLIED_WORDING, locales)).label;

const protocolIn = (
  localization: CurrentProtocol['localization'],
  text: {
    title: Record<string, string>;
    options: [Record<string, string>, Record<string, string>];
  },
): CurrentProtocol =>
  // Holding the interface text it should: only the researcher's own, as the
  // active protocol always does.
  withInterfaceText({
    name: 'Study',
    schemaVersion: 9,
    localization,
    assetManifest: {},
    codebook: {
      node: {
        [NODE_TYPE]: {
          ...nodeTypeFixture(),
          label: startingLabel(localization.locales),
          variables: {
            [VARIABLE]: {
              name: 'closeness',
              type: 'categorical',
              component: 'CheckboxGroup',
              options: [
                {
                  id: testOptionId(VARIABLE, 'close'),
                  label: text.options[0],
                  value: 'close',
                },
                {
                  id: testOptionId(VARIABLE, 'distant'),
                  label: text.options[1],
                  value: 'distant',
                },
              ],
            },
          },
        },
      },
      edge: {},
      ego: {},
    },
    stages: [
      {
        id: WELCOME_STAGE_ID,
        type: 'Information',
        label: 'Welcome',
        content: text.title,
      },
      {
        id: FINISH_STAGE_ID,
        type: 'FinishSession',
        mode: 'confirmation',
        label: 'Finish',
        content: text.title,
        finishedContent: text.title,
        finishLabel: everyLocale(localization, 'Finish'),
        finishConfirmation: everyLocale(localization, 'Finish this interview?'),
        finishFailed: everyLocale(
          localization,
          'The interview could not be finished.',
        ),
        outcome: 'completed',
      },
    ],
  });

const monolingual = () =>
  protocolIn(
    { defaultLocale: 'en', locales: ['en'] },
    {
      title: { en: '# Hello' },
      options: [{ en: 'Close' }, { en: 'Distant' }],
    },
  );

const bilingual = () =>
  protocolIn(
    { defaultLocale: 'en', locales: ['en', 'fr'] },
    {
      title: { en: '# Hello', fr: '# Bonjour' },
      options: [{ en: 'Close', fr: 'Proche' }, { en: 'Distant' }],
    },
  );

const protocolOf = (result: LocaleOperationResult) => {
  if (!result.ok) throw new Error(`Refused: ${result.reason}`);
  return result.protocol;
};

const textOf = (protocol: CurrentProtocol) => {
  const stage = protocol.stages[0];
  const nodeType = protocol.codebook.node?.[NODE_TYPE];
  const variable = nodeType?.variables?.[VARIABLE];
  return {
    stage: stage?.label,
    title: stage && 'content' in stage ? stage.content : undefined,
    options:
      variable && 'options' in variable
        ? variable.options?.map(({ label }) => label)
        : undefined,
  };
};

const withSuppliedFinish = (): CurrentProtocol => {
  const protocol = monolingual();
  return {
    ...protocol,
    stages: [
      ...protocol.stages.slice(0, -1),
      createDefaultFinishSessionStage({
        id: FINISH_STAGE_ID,
        localization: protocol.localization,
      }),
    ],
  };
};

// A protocol whose Family Pedigree records sex assigned at birth and the
// kind of each relationship in attributes labelled with the supplied
// labels, as Architect creates them. Partial: the locale operations read
// only the stage's attribute bindings and the codebook.
const withPedigree = (
  sexLabels: (value: string) => Record<string, string> = (value) =>
    suppliedOptionLabels('pedigreeSexAssignedAtBirth', value, {
      defaultLocale: 'en',
      locales: ['en'],
    }),
): CurrentProtocol =>
  ({
    ...monolingual(),
    codebook: {
      node: {
        [RELATIVE]: nodeTypeFixture({
          name: 'relative',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {
            [SEX]: {
              name: 'sex',
              type: 'categorical',
              options: PEDIGREE_SEX_ASSIGNED_AT_BIRTH.map((value) => ({
                id: testOptionId(SEX, value),
                value,
                label: sexLabels(value),
              })),
            },
          },
        }),
      },
      edge: {
        [FAMILY]: {
          name: 'family',
          color: 'edge-color-seq-1',
          variables: {
            [REL_TYPE]: {
              name: 'relType',
              type: 'categorical',
              options: PEDIGREE_RELATIONSHIP_KINDS.map((value) => ({
                value,
                label: suppliedOptionLabels('pedigreeRelationship', value, {
                  defaultLocale: 'en',
                  locales: ['en'],
                }),
              })),
            },
          },
        },
      },
    },
    stages: [
      {
        id: FAMILY_PEDIGREE_STAGE_ID,
        type: 'FamilyPedigree',
        wording: familyPedigreeWordingIn(),
        label: 'Family',
        subject: { entity: 'node', types: [RELATIVE] },
        nodeConfiguration: { sexAssignedAtBirthAttribute: SEX },
        edgeConfiguration: { type: FAMILY, kindAttribute: REL_TYPE },
      },
    ],
  }) as unknown as CurrentProtocol;

const labelsOf = (
  protocol: CurrentProtocol,
  entity: 'node' | 'edge',
  type: string,
  variable: string,
) => {
  const definition = protocol.codebook[entity]?.[type]?.variables?.[variable];
  return definition?.type === 'categorical'
    ? definition.options.map((option) => option.label)
    : undefined;
};

describe('addLocales', () => {
  it('declares languages after the existing ones, by their canonical tags', () => {
    const protocol = protocolOf(addLocales(bilingual(), ['PT-br', 'zh-hant']));

    expect(protocol.localization).toEqual({
      defaultLocale: 'en',
      locales: ['en', 'fr', 'pt-BR', 'zh-Hant'],
    });
    expect(textOf(protocol)).toEqual(textOf(bilingual()));
  });

  describe('a finish stage with the supplied closing text', () => {
    it('gets that text in each new language it is supplied in, and nothing else is translated', async () => {
      const protocol = protocolOf(
        addLocales(withSuppliedFinish(), ['pt-BR', 'ja']),
      );
      const finish = protocol.stages.at(-1);
      expect(finish).toMatchObject({
        label: DEFAULT_FINISH_SESSION_TEXT.en.label,
        content: {
          'en': DEFAULT_FINISH_SESSION_TEXT.en.content,
          'pt-BR': DEFAULT_FINISH_SESSION_TEXT['pt-BR'].content,
        },
        finishedContent: {
          'en': DEFAULT_FINISH_SESSION_TEXT.en.finishedContent,
          'pt-BR': DEFAULT_FINISH_SESSION_TEXT['pt-BR'].finishedContent,
        },
      });
      if (finish?.type !== 'FinishSession') throw new Error('No finish stage');
      expect(Object.keys(finish.content ?? {})).toEqual(['en', 'pt-BR']);
      expect(protocol.stages[0]).toEqual(withSuppliedFinish().stages[0]);
      expect((await validateProtocol(protocol)).success).toBe(true);
    });

    it('gets that text in each new language even once the researcher has rewritten it, and keeps their translations', () => {
      const edited = withSuppliedFinish();
      const finish = edited.stages.at(-1);
      if (finish?.type !== 'FinishSession') throw new Error('No finish stage');
      edited.localization = { defaultLocale: 'en', locales: ['en', 'fr'] };
      edited.stages = [
        ...edited.stages.slice(0, -1),
        {
          ...finish,
          label: 'Wrap up',
          content: { en: 'Thanks for taking part.', fr: 'Merci beaucoup.' },
          finishedContent: { en: 'All done.' },
        },
      ];
      const protocol = protocolOf(addLocales(edited, ['de', 'ja']));
      const translated = protocol.stages.at(-1);
      if (translated?.type !== 'FinishSession') {
        throw new Error('No finish stage');
      }
      expect(protocol.stages.slice(0, -1)).toEqual(edited.stages.slice(0, -1));
      // French was already there, so it is neither overwritten nor filled
      // in; Japanese has no supplied text.
      expect(translated).toMatchObject({
        label: 'Wrap up',
        content: {
          en: 'Thanks for taking part.',
          fr: 'Merci beaucoup.',
          de: DEFAULT_FINISH_SESSION_TEXT.de.content,
        },
        finishedContent: {
          en: 'All done.',
          de: DEFAULT_FINISH_SESSION_TEXT.de.finishedContent,
        },
      });
      expect(Object.keys(translated.content ?? {})).toEqual(['en', 'fr', 'de']);
      expect(Object.keys(translated.finishedContent)).toEqual(['en', 'de']);
    });
  });

  describe('the answers a Family Pedigree asks for', () => {
    it('get their supplied labels in each new language that has them', () => {
      const protocol = protocolOf(addLocales(withPedigree(), ['es', 'ja']));
      expect(labelsOf(protocol, 'node', RELATIVE, SEX)).toEqual(
        PEDIGREE_SEX_ASSIGNED_AT_BIRTH.map((value) => ({
          en: suppliedOptionLabel('pedigreeSexAssignedAtBirth', value, 'en'),
          es: suppliedOptionLabel('pedigreeSexAssignedAtBirth', value, 'es'),
        })),
      );
      expect(labelsOf(protocol, 'edge', FAMILY, REL_TYPE)).toEqual(
        PEDIGREE_RELATIONSHIP_KINDS.map((value) => ({
          en: suppliedOptionLabel('pedigreeRelationship', value, 'en'),
          es: suppliedOptionLabel('pedigreeRelationship', value, 'es'),
        })),
      );
    });

    it('get their supplied labels in each new language even once the researcher has reworded one', () => {
      const reworded = withPedigree((value) =>
        value === 'intersex'
          ? { en: 'Intersex or variation of sex' }
          : suppliedOptionLabels('pedigreeSexAssignedAtBirth', value, {
              defaultLocale: 'en',
              locales: ['en'],
            }),
      );
      const protocol = protocolOf(addLocales(reworded, ['es']));
      expect(labelsOf(protocol, 'node', RELATIVE, SEX)).toEqual(
        PEDIGREE_SEX_ASSIGNED_AT_BIRTH.map((value) => ({
          en:
            value === 'intersex'
              ? 'Intersex or variation of sex'
              : suppliedOptionLabel('pedigreeSexAssignedAtBirth', value, 'en'),
          es: suppliedOptionLabel('pedigreeSexAssignedAtBirth', value, 'es'),
        })),
      );
    });
  });

  it('refuses a tag that is not a language, and adds none of the batch', () => {
    expect(addLocales(bilingual(), ['de', 'not a tag'])).toEqual({
      ok: false,
      reason: 'invalid-tag',
    });
  });

  it.each(['und', 'UND', 'und-Latn'])(
    'never introduces the undetermined language %s',
    (tag) => {
      expect(addLocales(bilingual(), [tag])).toEqual({
        ok: false,
        reason: 'invalid-tag',
      });
    },
  );

  it('refuses a language that is declared already, however it is written', () => {
    expect(addLocales(bilingual(), ['FR'])).toEqual({
      ok: false,
      reason: 'already-declared',
    });
    expect(addLocales(bilingual(), ['de', 'DE'])).toEqual({
      ok: false,
      reason: 'already-declared',
    });
  });
});

describe('removeLocale', () => {
  // The interface text the protocol holds in French: none, since Network
  // Canvas supplies it there and the protocol holds only its author's own.
  const frenchInterfaceText = collectLocalizedStrings(bilingual()).filter(
    ({ path, value }) => path[0] === 'interfaceText' && 'fr' in value,
  ).length;

  it('counts the translations a removal deletes', () => {
    expect(frenchInterfaceText).toBe(0);
    expect(
      getLocaleRemovalImpact(collectLocalizedStrings(bilingual()), 'fr')
        .translationCount,
      // Five texts of the protocol's own and the finish stage's three settings.
    ).toBe(8 + frenchInterfaceText);
  });

  it('counts each text once however many readings of it there are', () => {
    // The stage's title as the protocol holds it, and as an open editor holds
    // it unsaved, with the English deleted.
    const unsaved: LocalizedStringHit = {
      path: ['stages', 0, 'content'],
      place: textPlaceOf(['stages', 0, 'content']),
      value: { fr: '# Bonjour' },
      format: 'plain',
      lines: 'single',
    };
    const impact = getLocaleRemovalImpact(
      [...collectLocalizedStrings(bilingual()), unsaved],
      'fr',
    );

    expect(impact.translationCount).toBe(8 + frenchInterfaceText);
    expect(impact.strandedStrings).toEqual([unsaved]);
  });

  it('deletes the language and every translation written in it', async () => {
    const protocol = protocolOf(removeLocale(bilingual(), 'fr'));

    expect(protocol.localization).toEqual({
      defaultLocale: 'en',
      locales: ['en'],
    });
    expect(textOf(protocol)).toEqual({
      stage: 'Welcome',
      title: { en: '# Hello' },
      options: [{ en: 'Close' }, { en: 'Distant' }],
    });
    expect((await validateProtocol(protocol)).success).toBe(true);
  });

  it('refuses to remove the default language', () => {
    expect(removeLocale(bilingual(), 'en')).toEqual({
      ok: false,
      reason: 'default-locale',
    });
  });

  it('refuses to remove a language that some text exists only in', () => {
    // The "Distant" option is written only in English.
    const frenchDefault = protocolOf(setDefaultLocale(bilingual(), 'fr'));

    expect(
      getLocaleRemovalImpact(
        collectLocalizedStrings(frenchDefault),
        'en',
      ).strandedStrings.map(({ value }) => value),
    ).toEqual([{ en: 'Distant' }]);
    expect(removeLocale(frenchDefault, 'en')).toEqual({
      ok: false,
      reason: 'would-empty',
    });
  });

  it('removes the only language a text Network Canvas words was reworded in, which then reads as Network Canvas words it', () => {
    // The protocol's own wording for the Back button is only in French.
    const reworded = {
      ...bilingual(),
      interfaceText: { navigation: { back: { fr: 'Précédent' } } },
    };
    const back = collectLocalizedStrings(reworded).filter(
      ({ path }) => path[0] === 'interfaceText',
    );
    expect(back.map(({ value }) => value)).toEqual([{ fr: 'Précédent' }]);

    // Network Canvas has English for it, so nothing is left without text;
    // without that wording counted, the removal would strand it.
    expect(getLocaleRemovalImpact(back, 'fr').strandedStrings).toEqual(back);
    const removed = protocolOf(removeLocale(reworded, 'fr'));
    expect(removed.localization.locales).toEqual(['en']);
    expect(removed.interfaceText).toBeUndefined();
  });

  it('removes the functions and conditions that only text in the removed language used, on stages and node types', async () => {
    const NAME_FIELD = testId('field-name');
    const NAME = testVariableId('name');
    const ASKED = testId('condition/asked');
    const ASKED_NAME = dynamicValueNameFor({
      kind: 'condition',
      conditionId: ASKED,
    });
    const INITIALS = testId('function/initials');
    const INITIALS_NAME = dynamicValueNameFor({
      kind: 'function',
      id: INITIALS,
    });
    const PERSON = testTypeId('labelled-person');
    const LINKED = testId('condition/linked');
    const EDGES = testId('function/edges');
    const LINKED_NAME = dynamicValueNameFor({
      kind: 'condition',
      conditionId: LINKED,
    });
    const localization = { defaultLocale: 'en', locales: ['en', 'es'] };
    const field = fieldBlockMarkdown(NAME_FIELD);
    // Only the Spanish heading shows the initials and tests the condition.
    const protocol = {
      name: 'Study',
      schemaVersion: 9,
      localization,
      assetManifest: {},
      codebook: {
        node: {
          // Only the Spanish Label tests whether the node is linked.
          [PERSON]: {
            name: 'person',
            color: 'node-color-seq-1',
            shape: { default: 'circle' },
            label: {
              en: 'Person',
              es: `{${LINKED_NAME}, select, true {Persona enlazada} other {Persona}}`,
            },
            conditions: {
              [LINKED]: {
                about: 'node',
                rules: [
                  {
                    type: 'function',
                    id: testId('rule/linked'),
                    options: {
                      function: EDGES,
                      operator: 'GREATER_THAN',
                      value: 0,
                    },
                  },
                ],
              },
            },
            functions: {
              [EDGES]: { function: 'numberOfEdges', about: 'node' },
            },
          },
        },
        edge: {},
        ego: {
          variables: {
            [NAME]: { name: 'name', type: 'text', component: 'Text' },
          },
        },
      },
      stages: [
        {
          id: testId('about'),
          type: 'EgoForm',
          label: 'About you',
          conditions: {
            [ASKED]: {
              rules: [
                {
                  id: testId('rule/asked'),
                  type: 'ego',
                  options: {
                    attribute: NAME,
                    operator: 'EXACTLY',
                    value: 'Sam',
                  },
                },
              ],
            },
          },
          functions: {
            [INITIALS]: {
              function: 'initials',
              from: {
                value: dynamicValueNameFor({
                  kind: 'attribute',
                  role: 'ego',
                  variableId: NAME,
                }),
              },
            },
          },
          form: {
            content: {
              en: ['# About you', field].join('\n\n'),
              es: [
                `# Hola, {${ASKED_NAME}, select, true {Sam} other {{${INITIALS_NAME}}}}`,
                field,
              ].join('\n\n'),
            },
            fields: [
              {
                id: NAME_FIELD,
                variable: NAME,
                prompt: { en: 'What is your name?', es: '¿Cómo te llamas?' },
              },
            ],
          },
        },
        createDefaultFinishSessionStage({ id: testId('finish'), localization }),
      ],
    } as unknown as CurrentProtocol;
    expect((await validateProtocol(protocol)).success).toBe(true);

    const removed = protocolOf(removeLocale(protocol, 'es'));

    const [stage] = removed.stages;
    expect(stage).not.toHaveProperty('functions');
    expect(stage).not.toHaveProperty('conditions');
    const person = removed.codebook.node?.[PERSON];
    expect(person?.label).toEqual({ en: 'Person' });
    expect(person).not.toHaveProperty('conditions');
    // Only the rules of that condition compared it.
    expect(person).not.toHaveProperty('functions');
    expect((await validateProtocol(removed)).success).toBe(true);
  });

  it('removes a form field that only the removed language’s form contained, as the stage editor saves the form', async () => {
    const NAME_FIELD = testId('field-name');
    const AGE_FIELD = testId('field-age');
    const NAME = testVariableId('name');
    const AGE = testVariableId('age');
    const localization = { defaultLocale: 'en', locales: ['en', 'es'] };
    const protocol = {
      name: 'Study',
      schemaVersion: 9,
      localization,
      assetManifest: {},
      codebook: {
        node: {},
        edge: {},
        ego: {
          variables: {
            [NAME]: { name: 'name', type: 'text', component: 'Text' },
            [AGE]: { name: 'age', type: 'number', component: 'Number' },
          },
        },
      },
      stages: [
        {
          id: testId('about'),
          type: 'EgoForm',
          label: 'About you',
          form: {
            content: {
              en: fieldBlockMarkdown(NAME_FIELD),
              es: [NAME_FIELD, AGE_FIELD].map(fieldBlockMarkdown).join('\n\n'),
            },
            fields: [
              {
                id: NAME_FIELD,
                variable: NAME,
                prompt: { en: 'What is your name?', es: '¿Cómo te llamas?' },
              },
              // English once asked it too; its form no longer does.
              {
                id: AGE_FIELD,
                variable: AGE,
                prompt: { en: 'How old are you?', es: '¿Qué edad?' },
              },
            ],
          },
        },
        createDefaultFinishSessionStage({ id: testId('finish'), localization }),
      ],
    } as unknown as CurrentProtocol;
    expect((await validateProtocol(protocol)).success).toBe(true);

    const removed = protocolOf(removeLocale(protocol, 'es'));

    const [stage] = removed.stages;
    expect(stage?.type === 'EgoForm' ? stage.form.fields : undefined).toEqual([
      { id: NAME_FIELD, variable: NAME, prompt: { en: 'What is your name?' } },
    ]);
    expect((await validateProtocol(removed)).success).toBe(true);
  });

  describe('a language whose form alone contains a field whose question is written only in that language', () => {
    const NAME_FIELD = testId('field-name');
    const AGE_FIELD = testId('field-age');
    const NAME = testVariableId('name');
    const AGE = testVariableId('age');
    const localization = { defaultLocale: 'en', locales: ['en', 'es'] };
    const protocol = {
      name: 'Study',
      schemaVersion: 9,
      localization,
      assetManifest: {},
      codebook: {
        node: {},
        edge: {},
        ego: {
          variables: {
            [NAME]: { name: 'name', type: 'text', component: 'Text' },
            [AGE]: { name: 'age', type: 'number', component: 'Number' },
          },
        },
      },
      stages: [
        {
          id: testId('about'),
          type: 'EgoForm',
          label: 'About you',
          form: {
            content: {
              en: fieldBlockMarkdown(NAME_FIELD),
              es: [AGE_FIELD, NAME_FIELD].map(fieldBlockMarkdown).join('\n\n'),
            },
            fields: [
              // Only the Spanish form asks it, and only in Spanish.
              { id: AGE_FIELD, variable: AGE, prompt: { es: '¿Qué edad?' } },
              {
                id: NAME_FIELD,
                variable: NAME,
                prompt: { en: 'What is your name?', es: '¿Cómo te llamas?' },
              },
            ],
          },
        },
        createDefaultFinishSessionStage({ id: testId('finish'), localization }),
      ],
    } as unknown as CurrentProtocol;

    it('is removed with that field, whose question is left in no text', async () => {
      expect((await validateProtocol(protocol)).success).toBe(true);

      const removed = protocolOf(removeLocale(protocol, 'es'));

      const [stage] = removed.stages;
      expect(stage?.type === 'EgoForm' ? stage.form.fields : undefined).toEqual(
        [
          {
            id: NAME_FIELD,
            variable: NAME,
            prompt: { en: 'What is your name?' },
          },
        ],
      );
      expect((await validateProtocol(removed)).success).toBe(true);
    });

    it('strands the question in a stage open in an editor whose form asks for the field in another language too', () => {
      // The editor's English form now asks for the age too, unsaved.
      const [stage] = protocol.stages;
      if (stage?.type !== 'EgoForm') throw new Error('The stage is a form.');
      const open = {
        ...stage,
        form: {
          ...stage.form,
          content: {
            ...stage.form.content,
            en: [NAME_FIELD, AGE_FIELD].map(fieldBlockMarkdown).join('\n\n'),
          },
        },
      };
      const texts = collectLocalizedStrings({ ...protocol, stages: [open] });
      expect(
        getLocaleRemovalImpact(texts, 'es', undefined, () =>
          localeRemoval(protocol, 'es', { index: 0, stage: open }),
        ).strandedStrings.map(({ path }) => path),
      ).toEqual([['stages', 0, 'form', 'fields', 0, 'prompt']]);
    });

    it('names the field that it removes, which only the Spanish form places', () => {
      const texts = collectLocalizedStrings(protocol);
      expect(
        getLocaleRemovalImpact(texts, 'es', undefined, () =>
          localeRemoval(protocol, 'es'),
        ).removedFields,
      ).toEqual([
        { form: ['stages', 0, 'form'], fieldId: AGE_FIELD, variable: AGE },
      ]);
      // Without the protocol, what the removal deletes cannot be read.
      expect(getLocaleRemovalImpact(texts, 'es').removedFields).toEqual([]);
    });

    it('removes no field that the open stage editor places in another language too', () => {
      const [stage] = protocol.stages;
      if (stage?.type !== 'EgoForm') throw new Error('The stage is a form.');
      const open = {
        ...stage,
        form: {
          ...stage.form,
          content: {
            ...stage.form.content,
            en: [NAME_FIELD, AGE_FIELD].map(fieldBlockMarkdown).join('\n\n'),
          },
        },
      };
      const texts = [
        ...collectLocalizedStrings(protocol),
        ...collectLocalizedStrings({ ...protocol, stages: [open] }),
      ];
      expect(
        getLocaleRemovalImpact(texts, 'es', undefined, () =>
          localeRemoval(protocol, 'es', { index: 0, stage: open }),
        ).removedFields,
      ).toEqual([]);
    });

    it('does not work out the removal when every language places the same fields', () => {
      const [stage] = protocol.stages;
      if (stage?.type !== 'EgoForm') throw new Error('The stage is a form.');
      const same = {
        ...stage,
        form: {
          content: {
            en: [AGE_FIELD, NAME_FIELD].map(fieldBlockMarkdown).join('\n\n'),
            es: stage.form.content.es,
          },
          fields: stage.form.fields.map((field) => ({
            ...field,
            prompt: { en: 'A question', ...field.prompt },
          })),
        },
      };
      const texts = collectLocalizedStrings({ ...protocol, stages: [same] });
      expect(
        getLocaleRemovalImpact(texts, 'es', undefined, () => {
          throw new Error('The removal is not worked out.');
        }).removedFields,
      ).toEqual([]);
    });

    it('strands no text, as the Languages page counts it', () => {
      const texts = collectLocalizedStrings(protocol);
      expect(
        getLocaleRemovalImpact(texts, 'es', undefined, () =>
          localeRemoval(protocol, 'es'),
        ).strandedStrings,
      ).toEqual([]);
      // Read without the protocol, the question has no other translation.
      expect(
        getLocaleRemovalImpact(texts, 'es').strandedStrings.map(
          ({ path }) => path,
        ),
      ).toEqual([['stages', 0, 'form', 'fields', 0, 'prompt']]);
    });
  });

  it('refuses a language the protocol does not declare', () => {
    expect(removeLocale(bilingual(), 'de')).toEqual({
      ok: false,
      reason: 'not-declared',
    });
  });
});

describe('rewriteLocalizedStrings', () => {
  const stageFields = () => ({
    stages: [
      {
        type: 'Information',
        label: 'Welcome',
        content: { en: '# Hello', fr: '# Bonjour' },
        interviewScript: 'fr',
      },
    ],
  });

  it('rewrites the texts of part of a protocol, and nothing else', () => {
    expect(rewriteLocalizedStrings(stageFields(), withoutLocale('fr'))).toEqual(
      {
        stages: [
          {
            type: 'Information',
            label: 'Welcome',
            content: { en: '# Hello' },
            interviewScript: 'fr',
          },
        ],
      },
    );
  });

  it('moves translations written in one language to another, keeping their order', () => {
    const [stage] = rewriteLocalizedStrings(
      {
        stages: [
          {
            type: 'Information',
            label: 'Welcome',
            content: { en: '# Hello', fr: '# Bonjour' },
          },
        ],
      },
      movedLocale('en', 'es'),
    ).stages;

    expect(Object.entries(stage?.content ?? {})).toEqual([
      ['es', '# Hello'],
      ['fr', '# Bonjour'],
    ]);
    expect(stage?.label).toBe('Welcome');
  });

  it('answers with the same document when nothing changes', () => {
    const fields = stageFields();
    expect(rewriteLocalizedStrings(fields, withoutLocale('de'))).toBe(fields);
  });
});

describe('setDefaultLocale', () => {
  it('makes a declared language the default without reordering the others', () => {
    expect(
      protocolOf(setDefaultLocale(bilingual(), 'fr')).localization,
    ).toEqual({ defaultLocale: 'fr', locales: ['en', 'fr'] });
  });

  it('refuses a language the protocol does not declare', () => {
    expect(setDefaultLocale(bilingual(), 'de')).toEqual({
      ok: false,
      reason: 'not-declared',
    });
  });
});

// Japanese is a language Network Canvas has no wording in, and has no closely
// related language that it does have wording in, so a protocol
// whose default language it is names a fallback language.
describe('the fallback language', () => {
  const withJapanese = () => protocolOf(addLocales(bilingual(), ['ja']));
  const japaneseDefault = () =>
    protocolOf(setDefaultLocale(withJapanese(), 'ja'));
  const fallingBackToSpanish = () =>
    protocolOf(setFallbackLocale(japaneseDefault(), 'es'));

  it('is not chosen for the researcher when the default language comes to need one', () => {
    expect(japaneseDefault().localization).toEqual({
      defaultLocale: 'ja',
      locales: ['en', 'fr', 'ja'],
    });
  });

  it('is named by the researcher, and need not be a language the protocol declares', () => {
    expect(fallingBackToSpanish().localization).toEqual({
      defaultLocale: 'ja',
      locales: ['en', 'fr', 'ja'],
      fallbackLocale: 'es',
    });
  });

  it('can be changed to another language Network Canvas has wording in', () => {
    expect(
      protocolOf(setFallbackLocale(fallingBackToSpanish(), 'fr')).localization
        .fallbackLocale,
    ).toBe('fr');
  });

  it.each(['ja', 'es-MX', 'ko', ''])(
    'is refused when it is not a language Network Canvas has wording in (%s)',
    (locale) => {
      expect(setFallbackLocale(japaneseDefault(), locale)).toEqual({
        ok: false,
        reason: 'not-fallback-choice',
      });
    },
  );

  it('is refused while the default language is one Network Canvas has wording in', () => {
    expect(setFallbackLocale(withJapanese(), 'es')).toEqual({
      ok: false,
      reason: 'not-fallback-choice',
    });
  });

  it('is kept when languages are added and removed', () => {
    const added = protocolOf(addLocales(fallingBackToSpanish(), ['de']));
    expect(added.localization.fallbackLocale).toBe('es');
    expect(
      protocolOf(removeLocale(added, 'de')).localization.fallbackLocale,
    ).toBe('es');
  });

  it('is kept when another language Network Canvas has no wording in becomes the default', () => {
    const withKorean = protocolOf(addLocales(fallingBackToSpanish(), ['ko']));
    expect(protocolOf(setDefaultLocale(withKorean, 'ko')).localization).toEqual(
      {
        defaultLocale: 'ko',
        locales: ['en', 'fr', 'ja', 'ko'],
        fallbackLocale: 'es',
      },
    );
  });

  it('goes when a language Network Canvas has wording in becomes the default', async () => {
    const english = protocolOf(setDefaultLocale(fallingBackToSpanish(), 'en'));
    expect(english.localization).toEqual({
      defaultLocale: 'en',
      locales: ['en', 'fr', 'ja'],
    });
    expect((await validateProtocol(english, { draft: true })).success).toBe(
      true,
    );
  });

  it('goes when the default language is corrected to one Network Canvas has wording in', () => {
    expect(
      protocolOf(changeLocale(fallingBackToSpanish(), 'ja', 'de')).localization,
    ).toEqual({ defaultLocale: 'de', locales: ['en', 'fr', 'de'] });
  });

  it('is not chosen when the default language is corrected to one Network Canvas has no wording in', () => {
    expect(
      protocolOf(changeLocale(bilingual(), 'en', 'en-GB')).localization,
    ).toEqual({ defaultLocale: 'en-GB', locales: ['en-GB', 'fr'] });
  });
});

describe('changeLocale', () => {
  it('records a language\u2019s text as another language in a single step', async () => {
    const protocol = protocolOf(changeLocale(monolingual(), 'en', 'es'));

    expect(protocol.localization).toEqual({
      defaultLocale: 'es',
      locales: ['es'],
    });
    expect(textOf(protocol)).toEqual({
      stage: 'Welcome',
      title: { es: '# Hello' },
      options: [{ es: 'Close' }, { es: 'Distant' }],
    });
    expect((await validateProtocol(protocol)).success).toBe(true);
  });

  it('canonicalizes the tag it is given', () => {
    expect(
      protocolOf(changeLocale(monolingual(), 'en', ' PT-br ')).localization,
    ).toEqual({ defaultLocale: 'pt-BR', locales: ['pt-BR'] });
  });

  it('moves one language of several without touching the others or the default', () => {
    const protocol = protocolOf(changeLocale(bilingual(), 'fr', 'de'));

    expect(protocol.localization).toEqual({
      defaultLocale: 'en',
      locales: ['en', 'de'],
    });
    expect(textOf(protocol).stage).toBe('Welcome');
    expect(textOf(protocol).title).toEqual({ en: '# Hello', de: '# Bonjour' });
    expect(textOf(protocol).options).toEqual([
      { en: 'Close', de: 'Proche' },
      { en: 'Distant' },
    ]);
  });

  it('moves the default with the language it names', () => {
    const protocol = protocolOf(changeLocale(bilingual(), 'en', 'es'));

    expect(protocol.localization).toEqual({
      defaultLocale: 'es',
      locales: ['es', 'fr'],
    });
  });

  it('refuses a language the protocol does not declare', () => {
    expect(changeLocale(bilingual(), 'de', 'es')).toEqual({
      ok: false,
      reason: 'not-declared',
    });
  });

  it('never merges a language into one the protocol already has', () => {
    expect(changeLocale(bilingual(), 'en', 'fr')).toEqual({
      ok: false,
      reason: 'already-declared',
    });
    expect(changeLocale(bilingual(), 'en', 'FR')).toEqual({
      ok: false,
      reason: 'already-declared',
    });
  });

  it('refuses to change a language to itself', () => {
    expect(changeLocale(bilingual(), 'en', 'en')).toEqual({
      ok: false,
      reason: 'already-declared',
    });
  });

  it.each(['und', 'und-Latn', 'not a tag', ''])(
    'refuses %j, which names no language',
    (tag) => {
      expect(changeLocale(monolingual(), 'en', tag)).toEqual({
        ok: false,
        reason: 'invalid-tag',
      });
    },
  );
});

describe('setTranslation', () => {
  const distantLabel = [
    'codebook',
    'node',
    NODE_TYPE,
    'variables',
    VARIABLE,
    'options',
    1,
    'label',
  ];

  it('writes one translation and keeps every other one', async () => {
    const protocol = protocolOf(
      setTranslation(bilingual(), distantLabel, 'fr', 'Lointain'),
    );

    expect(textOf(protocol)).toEqual({
      ...textOf(bilingual()),
      options: [
        { en: 'Close', fr: 'Proche' },
        { en: 'Distant', fr: 'Lointain' },
      ],
    });
    expect(protocol.localization).toEqual(bilingual().localization);
    expect((await validateProtocol(protocol)).success).toBe(true);
  });

  it('stores the text escaped as message syntax, as the stage editors do', () => {
    const text = "Don't {skip} this";
    const protocol = protocolOf(
      setTranslation(bilingual(), ['stages', 0, 'content'], 'fr', text),
    );
    const stored = textOf(protocol).title?.fr;

    expect(stored).toBe(escapeMessageText(text));
    expect(messageText(stored ?? '')).toBe(text);
  });

  it('refuses a path where the protocol holds no participant-facing text', () => {
    for (const path of [
      ['stages', 0, 'nonexistent'],
      ['stages', 0],
      ['stages', 0, 'label'],
      ['stages', '0', 'content'],
      ['stages', 0, 'content', 'en'],
      [],
    ]) {
      expect(setTranslation(bilingual(), path, 'fr', 'Bonjour')).toEqual({
        ok: false,
        reason: 'not-localized-string',
      });
    }
  });

  it('refuses a language the protocol does not declare', () => {
    expect(setTranslation(bilingual(), distantLabel, 'de', 'Fern')).toEqual({
      ok: false,
      reason: 'not-declared',
    });
  });

  it('refuses blank text', () => {
    for (const text of ['', '   ', '\n\t', '\u200B\u00AD']) {
      expect(setTranslation(bilingual(), distantLabel, 'fr', text)).toEqual({
        ok: false,
        reason: 'blank-text',
      });
    }
  });
});

describe('text Network Canvas supplies, when a language is corrected or the default changes', () => {
  it('becomes the supplied text of the corrected language, as when an English protocol migrated from schema 8 is really German', async () => {
    const protocol = protocolOf(changeLocale(withSuppliedFinish(), 'en', 'de'));
    expect(protocol.stages.at(-1)).toMatchObject({
      // The stage's name is not translated, so it stays as it was.
      label: DEFAULT_FINISH_SESSION_TEXT.en.label,
      content: { de: DEFAULT_FINISH_SESSION_TEXT.de.content },
      finishedContent: { de: DEFAULT_FINISH_SESSION_TEXT.de.finishedContent },
    });
    const pedigree = protocolOf(changeLocale(withPedigree(), 'en', 'de'));
    expect(labelsOf(pedigree, 'node', RELATIVE, SEX)).toEqual(
      PEDIGREE_SEX_ASSIGNED_AT_BIRTH.map((value) => ({
        de: suppliedOptionLabel('pedigreeSexAssignedAtBirth', value, 'de'),
      })),
    );
    expect(labelsOf(pedigree, 'edge', FAMILY, REL_TYPE)).toEqual(
      PEDIGREE_RELATIONSHIP_KINDS.map((value) => ({
        de: suppliedOptionLabel('pedigreeRelationship', value, 'de'),
      })),
    );
    expect((await validateProtocol(protocol)).success).toBe(true);
  });

  it('moves what the researcher wrote unchanged, and gives what is still Network Canvas’s the corrected language’s wording', () => {
    const reworded = withPedigree((value) =>
      value === 'intersex'
        ? { en: 'Intersex or variation of sex' }
        : suppliedOptionLabels('pedigreeSexAssignedAtBirth', value, {
            defaultLocale: 'en',
            locales: ['en'],
          }),
    );
    const protocol = protocolOf(changeLocale(reworded, 'en', 'de'));
    expect(labelsOf(protocol, 'node', RELATIVE, SEX)).toEqual(
      PEDIGREE_SEX_ASSIGNED_AT_BIRTH.map((value) => ({
        de:
          value === 'intersex'
            ? 'Intersex or variation of sex'
            : suppliedOptionLabel('pedigreeSexAssignedAtBirth', value, 'de'),
      })),
    );
  });

  it('changes nothing but the default when the default changes, and nothing but the removed translations when a language is removed', () => {
    // A protocol whose French lacks the supplied labels, as when a researcher
    // cleared them: neither operation adds a language, so neither fills them.
    const english = withPedigree();
    const french: CurrentProtocol = {
      ...english,
      localization: { defaultLocale: 'en', locales: ['en', 'fr', 'de'] },
    };
    // The fixture's stage holds Network Canvas's own wording, which a stored
    // protocol does not: each result is compared with the fixture as stored.
    const stored = withoutSuppliedWording(french);
    const frenchDefault = protocolOf(setDefaultLocale(french, 'fr'));
    expect(frenchDefault.codebook).toEqual(french.codebook);
    expect(frenchDefault.stages).toEqual(stored.stages);
    const withoutGerman = protocolOf(removeLocale(french, 'de'));
    expect(withoutGerman.codebook).toEqual(french.codebook);
    expect(withoutGerman.stages).toEqual(stored.stages);
  });

  it('leaves a new default language with no built-in labels without them, and still fills in a language added later', () => {
    const withHungarian = protocolOf(addLocales(withPedigree(), ['hu']));
    const huDefault = protocolOf(setDefaultLocale(withHungarian, 'hu'));
    expect(labelsOf(huDefault, 'node', RELATIVE, SEX)).toEqual(
      PEDIGREE_SEX_ASSIGNED_AT_BIRTH.map((value) => ({
        en: suppliedOptionLabel('pedigreeSexAssignedAtBirth', value, 'en'),
      })),
    );
    const withGerman = protocolOf(addLocales(huDefault, ['de']));
    expect(labelsOf(withGerman, 'node', RELATIVE, SEX)).toEqual(
      PEDIGREE_SEX_ASSIGNED_AT_BIRTH.map((value) => ({
        en: suppliedOptionLabel('pedigreeSexAssignedAtBirth', value, 'en'),
        de: suppliedOptionLabel('pedigreeSexAssignedAtBirth', value, 'de'),
      })),
    );
  });
});

describe('the starting label of a node type', () => {
  const labelOf = (protocol: CurrentProtocol) =>
    protocol.codebook.node?.[NODE_TYPE]?.label;

  it('gains Network Canvas’s wording in each new language that it is supplied in', async () => {
    const protocol = protocolOf(addLocales(monolingual(), ['fr', 'ja']));

    expect(labelOf(protocol)).toEqual(startingLabel(['en', 'fr']));
    expect(Object.keys(labelOf(protocol) ?? {})).toEqual(['en', 'fr']);
    expect((await validateProtocol(protocol)).success).toBe(true);
  });

  it('becomes the starting label of the corrected language', () => {
    expect(
      labelOf(protocolOf(changeLocale(monolingual(), 'en', 'de'))),
    ).toEqual(startingLabel(['de']));
  });

  it('keeps the researcher’s own wording where they have reworded it', () => {
    const protocol = monolingual();
    const person = protocol.codebook.node?.[NODE_TYPE];
    if (person === undefined) throw new Error('No node type');
    person.label = { en: 'Someone' };

    expect(labelOf(protocolOf(addLocales(protocol, ['fr'])))).toEqual({
      en: 'Someone',
      ...startingLabel(['fr']),
    });
    expect(labelOf(protocolOf(changeLocale(protocol, 'en', 'de')))).toEqual({
      de: 'Someone',
    });
  });
});

describe('a roster stage’s supplied panel title', () => {
  const withRoster = (panelTitle?: Record<string, string>): CurrentProtocol =>
    ({
      ...monolingual(),
      stages: [
        {
          id: createProtocolObjectId(),
          type: 'NameGeneratorRoster',
          label: 'Services',
          subject: { entity: 'node', types: [NODE_TYPE] },
          dataSource: 'roster',
          ...(panelTitle === undefined ? {} : { panelTitle }),
          prompts: [
            { id: createProtocolObjectId(), text: { en: 'Which services?' } },
          ],
        },
      ],
    }) as unknown as CurrentProtocol;
  const panelTitleOf = (protocol: CurrentProtocol) =>
    (protocol.stages[0] as { panelTitle?: unknown }).panelTitle;
  /** The panel title the interview shows: the protocol's, or Network Canvas's. */
  const shownPanelTitle = (protocol: CurrentProtocol) =>
    panelTitleOf(withSuppliedWording(protocol));

  it('is written into no language, and reads in a new or corrected one as Network Canvas words it', () => {
    const french = protocolOf(addLocales(withRoster(), ['fr']));
    expect(panelTitleOf(french)).toBeUndefined();
    expect(shownPanelTitle(french)).toEqual({
      en: 'Available to add',
      fr: 'Éléments disponibles',
    });

    const german = protocolOf(changeLocale(withRoster(), 'en', 'de'));
    expect(panelTitleOf(german)).toBeUndefined();
    expect(shownPanelTitle(german)).toEqual({ de: 'Zum Hinzufügen verfügbar' });
  });

  it('keeps the researcher’s own wording in a new language, which reads Network Canvas’s beside it', () => {
    const added = protocolOf(
      addLocales(withRoster({ en: 'Services' }), ['fr', 'ja']),
    );
    expect(panelTitleOf(added)).toEqual({ en: 'Services' });
    expect(shownPanelTitle(added)).toEqual({
      en: 'Services',
      fr: 'Éléments disponibles',
    });
  });

  // Network Canvas has no wording in this language, so the researcher writes
  // it; until then the protocol can't be downloaded.
  it('is left for the researcher to write when the protocol’s only language is corrected to one Network Canvas has no wording in', () => {
    const corrected = protocolOf(changeLocale(withRoster(), 'en', 'hu'));
    expect(panelTitleOf(corrected)).toBeUndefined();
    expect(shownPanelTitle(corrected) ?? {}).toEqual({});
  });
});

describe('the interview’s shared words', () => {
  const withBack = (back?: Record<string, string>): CurrentProtocol =>
    ({
      ...monolingual(),
      ...(back === undefined
        ? {}
        : { interfaceText: { navigation: { back } } }),
    }) as unknown as CurrentProtocol;
  const backOf = (protocol: CurrentProtocol) =>
    protocol.interfaceText?.navigation?.back;
  /** The Back button text the interview shows. */
  const shownBackOf = (protocol: CurrentProtocol) =>
    withSuppliedWording(protocol).interfaceText?.navigation?.back;

  it('are written into no language, and read in a new or corrected one as Network Canvas words them', () => {
    const french = protocolOf(addLocales(withBack(), ['fr']));
    expect(backOf(french)).toBeUndefined();
    expect(shownBackOf(french)).toEqual({ en: 'Back', fr: 'Retour' });

    const german = protocolOf(changeLocale(withBack(), 'en', 'de'));
    expect(backOf(german)).toBeUndefined();
    expect(shownBackOf(german)).toEqual({ de: 'Zurück' });
  });

  it('keep the researcher’s rewording in a new language, which reads Network Canvas’s beside it', () => {
    const added = protocolOf(addLocales(withBack({ en: 'Previous' }), ['fr']));
    expect(backOf(added)).toEqual({ en: 'Previous' });
    expect(shownBackOf(added)).toEqual({ en: 'Previous', fr: 'Retour' });
  });

  it('keep the researcher’s own words when their language is corrected to one Network Canvas has no wording in', () => {
    const reworded = {
      ...monolingual(),
      interfaceText: { navigation: { continue: { en: 'Next' } } },
    } as unknown as CurrentProtocol;
    const corrected = protocolOf(changeLocale(reworded, 'en', 'hu'));
    expect(corrected.interfaceText?.navigation).toEqual({
      continue: { hu: 'Next' },
    });
    expect(shownBackOf(corrected) ?? {}).toEqual({});
  });

  it('gain nothing in a new language Network Canvas has no wording in', () => {
    expect(
      backOf(protocolOf(addLocales(withBack({ en: 'Previous' }), ['ja']))),
    ).toEqual({ en: 'Previous' });
  });
});

describe('setTranslations', () => {
  const NAME_FIELD = testId('field-name');
  const AGE_FIELD = testId('field-age');
  const NAME = testVariableId('name');
  const AGE = testVariableId('age');
  const UNUSED = testId('condition/unused');
  const localization = { defaultLocale: 'en', locales: ['en', 'es'] };
  const name = fieldBlockMarkdown(NAME_FIELD);
  const age = fieldBlockMarkdown(AGE_FIELD);
  // Only the Spanish form asks the age, and only in Spanish. No text tests
  // the condition.
  const protocol = {
    name: 'Study',
    schemaVersion: 9,
    localization,
    assetManifest: {},
    codebook: {
      node: {},
      edge: {},
      ego: {
        variables: {
          [NAME]: { name: 'name', type: 'text', component: 'Text' },
          [AGE]: { name: 'age', type: 'number', component: 'Number' },
        },
      },
    },
    stages: [
      {
        id: testId('about'),
        type: 'EgoForm',
        label: 'About you',
        conditions: {
          [UNUSED]: {
            rules: [
              {
                id: testId('rule/unused'),
                type: 'ego',
                options: { attribute: NAME, operator: 'EXACTLY', value: 'Sam' },
              },
            ],
          },
        },
        form: {
          content: { en: name, es: [name, age].join('\n\n') },
          fields: [
            {
              id: NAME_FIELD,
              variable: NAME,
              prompt: { en: 'What is your name?', es: '¿Cómo te llamas?' },
            },
            { id: AGE_FIELD, variable: AGE, prompt: { es: '¿Qué edad?' } },
          ],
        },
      },
      createDefaultFinishSessionStage({ id: testId('finish'), localization }),
    ],
  } as unknown as CurrentProtocol;

  it('saves a stage as the stage editor does: a question that no form asks goes, even its last translation, and so does a condition that nothing tests', async () => {
    expect((await validateProtocol(protocol)).success).toBe(true);

    const saved = protocolOf(
      setTranslations(protocol, {
        definitions: [],
        updates: [
          {
            path: ['stages', 0, 'form', 'content'],
            value: { en: name, es: name },
          },
        ],
      }),
    );

    const [stage] = saved.stages;
    expect(stage?.type === 'EgoForm' ? stage.form.fields : undefined).toEqual([
      {
        id: NAME_FIELD,
        variable: NAME,
        prompt: { en: 'What is your name?', es: '¿Cómo te llamas?' },
      },
    ]);
    expect(stage && 'conditions' in stage).toBe(false);
    expect((await validateProtocol(saved)).success).toBe(true);
  });

  it('keeps the conditions and functions that a node type’s label and dynamic attributes read, and removes only those that nothing reads', () => {
    const PERSON = testTypeId('person');
    const NICKNAME = testVariableId('nickname');
    const KNOWN = testId('condition/known');
    const INITIALS = testId('function/initials');
    const GREETING = testId('dynamic/greeting');
    const STRAY = testId('condition/stray');
    const known = dynamicValueNameFor({
      kind: 'condition',
      conditionId: KNOWN,
    });
    const initials = dynamicValueNameFor({ kind: 'function', id: INITIALS });
    const nickname = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: NICKNAME,
    });
    const rule = (id: string) => ({
      id,
      type: 'node',
      options: { type: PERSON, attribute: NICKNAME, operator: 'EXISTS' },
    });
    const withPerson = {
      ...protocol,
      codebook: {
        ...protocol.codebook,
        node: {
          [PERSON]: {
            name: 'Person',
            color: 'node-color-seq-1',
            shape: { default: 'circle' },
            variables: {
              [NICKNAME]: { name: 'nickname', type: 'text', component: 'Text' },
            },
            label: {
              en: `{${known}, select, true {{${nickname}}} other {Someone}}`,
            },
            dynamicAttributes: {
              [GREETING]: {
                name: 'Greeting',
                type: 'text',
                value: { value: initials },
              },
            },
            conditions: {
              [KNOWN]: { about: 'node', rules: [rule(testId('rule/known'))] },
              [STRAY]: { about: 'node', rules: [rule(testId('rule/stray'))] },
            },
            functions: {
              [INITIALS]: { function: 'initials', from: { value: nickname } },
            },
          },
        },
      },
    } as unknown as CurrentProtocol;

    const saved = protocolOf(
      setTranslations(withPerson, {
        definitions: [],
        updates: [
          {
            path: ['codebook', 'node', PERSON, 'label'],
            value: {
              en: `{${known}, select, true {{${nickname}}} other {Someone}}`,
              es: `{${known}, select, true {{${nickname}}} other {Alguien}}`,
            },
          },
        ],
      }),
    );

    const person = saved.codebook.node?.[PERSON];
    expect(Object.keys(person?.conditions ?? {})).toEqual([KNOWN]);
    expect(Object.keys(person?.functions ?? {})).toEqual([INITIALS]);
    expect(person?.dynamicAttributes).toEqual(
      withPerson.codebook.node?.[PERSON]?.dynamicAttributes,
    );
  });
});
