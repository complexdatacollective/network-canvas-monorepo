import { describe, expect, it } from 'vitest';

import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import { testId, testVariableId } from '../../../__tests__/testIds.ts';
import {
  CodebookDynamicAttributeSchema,
  codebookDefinitionsOf,
  DynamicAttributeSchema,
  dynamicAttributeMayShow,
  dynamicAttributesShownBy,
  dynamicAttributeWordingNames,
  getEveryLanguageWordingDescriptor,
  hasWords,
  isEveryLanguageWording,
  isInterfaceTextWording,
  LABEL_DEFINITION_KEY,
  LabelSchema,
  NUMBER_WORDING_ARGUMENTS,
  valueNamesReadThrough,
  versionWordingMessages,
  VersionWordingSchema,
} from '../dynamic-attributes.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';

const NICKNAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('nickname'),
});
const AGE = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('age'),
});
const LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });
const PRONOUN = testId('pronoun');
const TITLE = testId('title');
const INITIALS = testId('initials');
const pronoun = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: PRONOUN,
});
const title = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: TITLE,
});
const initials = dynamicValueNameFor({ kind: 'function', id: INITIALS });

describe('hasWords', () => {
  it.each([
    'Hello',
    `{${NICKNAME}} the brave`,
    'Привет',
    '你好',
    'é',
    `{${AGE}, plural, one {# child} other {# children}}`,
    `**{${NICKNAME}}** x`,
  ])('finds words in %s', (message) => {
    expect(hasWords(message)).toBe(true);
  });

  it.each([
    '',
    '🌟',
    `{${NICKNAME}} 🌟`,
    `{${initials}}.`,
    `**{${NICKNAME}}**`,
    `_{${NICKNAME}}_ 1-2`,
    '&amp; &#38;',
    `{${AGE}, plural, other {#}}`,
    "'{'",
  ])('finds no words in %s', (message) => {
    expect(hasWords(message)).toBe(false);
  });

  it('reads a message that does not parse as it is written', () => {
    expect(hasWords('{unclosed')).toBe(true);
    expect(hasWords('{1')).toBe(false);
  });
});

describe('the wording of a version', () => {
  it('is written in each language, once for every language, or as Network Canvas’s wording', () => {
    for (const wording of [
      { en: 'they', fr: 'iel' },
      { en: '' },
      { everyLanguage: `{${NICKNAME}} 🌟` },
      { everyLanguage: '' },
      { interfaceText: 'nodeNumberLabel' },
    ]) {
      expect(VersionWordingSchema.parse(wording)).toEqual(wording);
    }
  });

  it('refuses words in a version written once for every language', () => {
    expect(
      parseIssues(
        LabelSchema.safeParse({
          logic: 'same',
          wording: { everyLanguage: `Friend {${NICKNAME}}` },
        }),
      ),
    ).toEqual([
      {
        path: 'wording.everyLanguage',
        code: 'custom',
        message:
          'A version written once for every language cannot contain words. Write a version that contains words in each language.',
      },
    ]);
  });

  it('checks a version written once for every language as one translation of it', () => {
    const issues = (everyLanguage: string) =>
      parseIssues(
        LabelSchema.safeParse({ logic: 'same', wording: { everyLanguage } }),
      ).map(({ path, message }) => [path, message]);
    expect(issues('🌟\n🌟')).toEqual([
      ['wording.everyLanguage', 'This wording cannot contain a line break.'],
    ]);
    expect(issues(' ')).toEqual([
      ['wording.everyLanguage', 'This wording cannot be blank.'],
    ]);
    expect(issues(`{${NICKNAME}`)).toHaveLength(1);
  });

  it('shows no interface text but the wording for a node’s number', () => {
    expect(
      LabelSchema.safeParse({
        logic: 'same',
        wording: { interfaceText: 'loading' },
      }).success,
    ).toBe(false);
  });

  it('writes a number’s wording as a plural message, in each language or once for every language', () => {
    const number = (wording: unknown) =>
      LabelSchema.safeParse({
        logic: 'number',
        value: AGE,
        missing: { everyLanguage: '' },
        wording,
      }).success;
    expect(
      number({ en: '{count, plural, one {# child} other {# children}}' }),
    ).toBe(true);
    expect(number({ everyLanguage: '{count, plural, other {#}}' })).toBe(true);
    expect(number({ everyLanguage: '{count, plural, other {# x}}' })).toBe(
      false,
    );
    expect(number({ interfaceText: 'nodeNumberLabel' })).toBe(false);
  });

  it('is told apart by its form, and gives the messages that it contains', () => {
    expect(isEveryLanguageWording({ everyLanguage: '🌟' })).toBe(true);
    expect(isEveryLanguageWording({ en: '🌟' })).toBe(false);
    expect(isInterfaceTextWording({ interfaceText: 'nodeNumberLabel' })).toBe(
      true,
    );
    expect(isInterfaceTextWording({ en: 'Node' })).toBe(false);
    expect(versionWordingMessages({ en: 'a', fr: 'b' })).toEqual(['a', 'b']);
    expect(versionWordingMessages({ everyLanguage: '🌟' })).toEqual(['🌟']);
    expect(
      versionWordingMessages({ interfaceText: 'nodeNumberLabel' }),
    ).toEqual([]);
    expect(versionWordingMessages(undefined)).toEqual([]);
  });

  it('marks a version written once for every language, with the number of a number’s wording', () => {
    const [, everyLanguage] = VersionWordingSchema.options;
    expect(
      getEveryLanguageWordingDescriptor(everyLanguage.shape.everyLanguage),
    ).toEqual({});
    const label = LabelSchema.options.find(
      (option) => option.shape.logic.value === 'number',
    );
    const numberWording =
      label !== undefined && 'wording' in label.shape
        ? label.shape.wording
        : undefined;
    const [, numberEveryLanguage] =
      numberWording !== undefined && 'options' in numberWording
        ? numberWording.options
        : [];
    expect(
      numberEveryLanguage !== undefined && 'shape' in numberEveryLanguage
        ? getEveryLanguageWordingDescriptor(
            numberEveryLanguage.shape.everyLanguage,
          )
        : undefined,
    ).toEqual({ arguments: NUMBER_WORDING_ARGUMENTS });
    expect(
      getEveryLanguageWordingDescriptor(everyLanguage.shape.everyLanguage),
    ).toBeDefined();
    expect(getEveryLanguageWordingDescriptor(LabelSchema)).toBeUndefined();
  });
});

describe('the kinds of a Label and of a codebook dynamic attribute', () => {
  it('include one version that is the same for every entity', () => {
    expect(
      LabelSchema.safeParse({ logic: 'same', wording: { en: 'Someone' } })
        .success,
    ).toBe(true);
  });

  it('no longer include a version for the participant, which a rule asks instead', () => {
    const participant = {
      logic: 'participant',
      participant: { en: 'you' },
      otherwise: { en: 'they' },
    };
    expect(LabelSchema.safeParse(participant).success).toBe(false);
    expect(
      CodebookDynamicAttributeSchema.safeParse({
        name: 'Pronoun',
        ...participant,
      }).success,
    ).toBe(false);
    // LEGACY(W3-E): a stage's own dynamic attribute still may.
    expect(DynamicAttributeSchema.safeParse(participant).success).toBe(true);
  });

  it('name a codebook dynamic attribute, and not a Label', () => {
    expect(
      CodebookDynamicAttributeSchema.safeParse({
        logic: 'same',
        wording: { en: 'they' },
      }).success,
    ).toBe(false);
    expect(
      CodebookDynamicAttributeSchema.safeParse({
        name: 'Pronoun',
        logic: 'same',
        wording: { en: 'they' },
      }).success,
    ).toBe(true);
    expect(
      parseIssues(
        LabelSchema.safeParse({
          name: 'Label',
          logic: 'same',
          wording: { en: 'they' },
        }),
      ),
    ).toEqual([{ path: '', code: 'unrecognized_keys', keys: ['name'] }]);
  });

  it('keep a stage’s own dynamic attributes to wording in each language (LEGACY(W3-E))', () => {
    expect(
      DynamicAttributeSchema.safeParse({
        logic: 'same',
        wording: { everyLanguage: '🌟' },
      }).success,
    ).toBe(false);
  });
});

describe('the definitions of one codebook entity type', () => {
  const owner = {
    self: 'node',
    functions: {
      [INITIALS]: { function: 'initials', value: title },
    },
  } as const;

  it('are its dynamic attributes and its Label', () => {
    const label = { logic: 'same', wording: { everyLanguage: `{${pronoun}}` } };
    const definitions = codebookDefinitionsOf({
      label,
      dynamicAttributes: { [PRONOUN]: { name: 'Pronoun' } },
    });
    expect(definitions).toEqual({
      [PRONOUN]: { name: 'Pronoun' },
      [LABEL_DEFINITION_KEY]: label,
    });
    expect(codebookDefinitionsOf(undefined)).toEqual({});
  });

  it('read the names that versions show in any form', () => {
    expect(
      dynamicAttributeWordingNames({
        logic: 'conditions',
        cases: [
          {
            condition: testId('c'),
            when: 'met',
            wording: { everyLanguage: `{${pronoun}}` },
          },
        ],
        otherwise: { interfaceText: 'nodeNumberLabel' },
      }),
    ).toEqual([pronoun]);
  });

  it('show each other by the role of their own entity, and through the parameters of their functions', () => {
    const definitions = {
      [LABEL_DEFINITION_KEY]: {
        logic: 'same',
        wording: { everyLanguage: `{${pronoun}}` },
      },
      [PRONOUN]: {
        name: 'Pronoun',
        logic: 'same',
        wording: { everyLanguage: `{${initials}}` },
      },
      [TITLE]: {
        name: 'Title',
        logic: 'same',
        wording: { en: `Dear {${NICKNAME}}` },
      },
    };
    expect(
      [
        ...dynamicAttributesShownBy(LABEL_DEFINITION_KEY, definitions, owner),
      ].toSorted(),
    ).toEqual([PRONOUN, TITLE].toSorted());
    // Without its owner, a name that has a role is no stage's own.
    expect([
      ...dynamicAttributesShownBy(LABEL_DEFINITION_KEY, definitions),
    ]).toEqual([]);
    expect(
      dynamicAttributeMayShow(TITLE, LABEL_DEFINITION_KEY, definitions, owner),
    ).toBe(false);
    expect(
      dynamicAttributeMayShow(LABEL_DEFINITION_KEY, TITLE, definitions, owner),
    ).toBe(true);
    expect(
      valueNamesReadThrough([LABEL], definitions, owner).toSorted(),
    ).toEqual([initials, NICKNAME].toSorted());
  });

  it('find a definition that shows itself through the Label and a function', () => {
    const definitions = {
      [LABEL_DEFINITION_KEY]: {
        logic: 'same',
        wording: { everyLanguage: `{${initials}}` },
      },
      [TITLE]: {
        name: 'Title',
        logic: 'same',
        wording: { everyLanguage: `{${LABEL}}` },
      },
    };
    expect(dynamicAttributesShownBy(TITLE, definitions, owner).has(TITLE)).toBe(
      true,
    );
    expect(
      dynamicAttributesShownBy(LABEL_DEFINITION_KEY, definitions, owner).has(
        LABEL_DEFINITION_KEY,
      ),
    ).toBe(true);
    // Each name is read once, so a cycle ends.
    expect(valueNamesReadThrough([LABEL], definitions, owner)).toEqual([
      initials,
    ]);
  });
});
