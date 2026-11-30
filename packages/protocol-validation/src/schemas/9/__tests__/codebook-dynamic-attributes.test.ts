import { describe, expect, it } from 'vitest';

import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import { testId, testVariableId } from '../../../__tests__/testIds.ts';
import { collectLocalizedStrings } from '../../../utils/collectLocalizedStrings.ts';
import {
  CodebookDynamicAttributeSchema,
  codebookDefinitionsOf,
  codebookTextOf,
  DynamicAttributeSchema,
  dynamicAttributeMayShow,
  dynamicAttributesShownBy,
  dynamicAttributeValueNames,
  dynamicAttributeWordingNames,
  isDefaultNodeLabel,
  LABEL_DEFINITION_KEY,
  LabelSchema,
  valueNamesReadThrough,
} from '../dynamic-attributes.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import { PERSON, protocolWithDefinitions } from './codebookFixtures.ts';

const NICKNAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('nickname'),
});
const LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });
const PRONOUN = testId('pronoun');
const TITLE = testId('title');
const INITIALS = testId('initials');
const KNOWN = testId('known');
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
const known = dynamicValueNameFor({ kind: 'condition', conditionId: KNOWN });

describe('a node type’s Label', () => {
  it('is the default Label, or text of its own', () => {
    expect(LabelSchema.parse('default')).toBe('default');
    expect(LabelSchema.parse({ en: `**{${NICKNAME}}** 🌟` })).toEqual({
      en: `**{${NICKNAME}}** 🌟`,
    });
    expect(LabelSchema.safeParse('custom').success).toBe(false);
  });

  it('is one line of text, which may contain inline logic', () => {
    expect(
      LabelSchema.safeParse({
        en: `{${known}, select, true {{${NICKNAME}}} other {Someone}}`,
      }).success,
    ).toBe(true);
    expect(
      parseIssues(LabelSchema.safeParse({ en: 'Some\none' })).map(
        ({ message }) => message,
      ),
    ).toContain('This wording cannot contain a line break.');
    expect(
      parseIssues(LabelSchema.safeParse({ en: ' ' })).map(
        ({ message }) => message,
      ),
    ).toContain('This wording cannot be blank.');
  });

  it('is the default when it is absent or `default`', () => {
    expect(isDefaultNodeLabel({})).toBe(true);
    expect(isDefaultNodeLabel({ label: 'default' })).toBe(true);
    expect(isDefaultNodeLabel({ label: { en: 'Someone' } })).toBe(false);
    expect(isDefaultNodeLabel(undefined)).toBe(true);
  });

  it('is found as text only when it is the node type’s own', () => {
    const texts = (label: unknown) =>
      collectLocalizedStrings(
        protocolWithDefinitions({ person: { label } }),
      ).filter(
        ({ path }) => path.join('.') === `codebook.node.${PERSON}.label`,
      );
    expect(texts('default')).toEqual([]);
    expect(texts({ en: 'Someone' })).toMatchObject([
      {
        value: { en: 'Someone' },
        format: 'markdown',
        lines: 'single',
        dynamicValues: 'codebookDefinition',
        place: { kind: 'text', owner: ['codebook', 'node', PERSON] },
      },
    ]);
  });
});

describe('a codebook dynamic attribute', () => {
  it('is a name and one line of text', () => {
    expect(
      CodebookDynamicAttributeSchema.safeParse({
        name: 'Pronoun',
        text: { en: 'they', fr: 'iel' },
      }).success,
    ).toBe(true);
    expect(
      CodebookDynamicAttributeSchema.safeParse({ text: { en: 'they' } })
        .success,
    ).toBe(false);
    expect(
      parseIssues(
        CodebookDynamicAttributeSchema.safeParse({
          name: 'Pronoun',
          logic: 'conditions',
          text: { en: 'they' },
        }),
      ),
    ).toEqual([{ path: '', code: 'unrecognized_keys', keys: ['logic'] }]);
  });

  it('has text in each language, with inline logic of its own in each', () => {
    expect(
      CodebookDynamicAttributeSchema.safeParse({
        name: 'Pronoun',
        text: {
          en: `{${known}, select, true {you} other {they}}`,
          fr: `{${known}, select, false {iel} other {vous}}`,
        },
      }).success,
    ).toBe(true);
  });

  it('is not a stage’s own dynamic attribute, whose logic has kinds (LEGACY(W3-E))', () => {
    const participant = {
      logic: 'participant',
      participant: { en: 'you' },
      otherwise: { en: 'they' },
    };
    expect(DynamicAttributeSchema.safeParse(participant).success).toBe(true);
    expect(
      DynamicAttributeSchema.safeParse({ name: 'Pronoun', text: { en: 'a' } })
        .success,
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
    const label = { en: `{${pronoun}}` };
    const definitions = codebookDefinitionsOf({
      label,
      dynamicAttributes: { [PRONOUN]: { name: 'Pronoun', text: {} } },
    });
    expect(definitions).toEqual({
      [PRONOUN]: { name: 'Pronoun', text: {} },
      [LABEL_DEFINITION_KEY]: label,
    });
    expect(codebookDefinitionsOf(undefined)).toEqual({});
  });

  it('each have the text of a dynamic attribute, or of a node type’s own Label', () => {
    expect(codebookTextOf({ name: 'Pronoun', text: { en: 'they' } })).toEqual({
      en: 'they',
    });
    expect(codebookTextOf({ en: 'Someone' })).toEqual({ en: 'Someone' });
    expect(codebookTextOf('default')).toEqual({});
    expect(codebookTextOf(undefined)).toEqual({});
  });

  it('read every name that their text uses, in every language, its inline logic included', () => {
    const definition = {
      name: 'Pronoun',
      text: {
        en: `{${known}, select, true {{${NICKNAME}}} other {they}}`,
        fr: `{${initials}}`,
      },
    };
    expect(dynamicAttributeWordingNames(definition)).toEqual([
      known,
      NICKNAME,
      initials,
    ]);
    expect(dynamicAttributeValueNames(definition)).toEqual([
      known,
      NICKNAME,
      initials,
    ]);
    // The default Label reads nothing of its node type's own.
    expect(dynamicAttributeValueNames('default')).toEqual([]);
  });

  it('show each other by the role of their own entity, and through the parameters of their functions', () => {
    const definitions = {
      [LABEL_DEFINITION_KEY]: { en: `{${pronoun}}` },
      [PRONOUN]: { name: 'Pronoun', text: { en: `{${initials}}` } },
      [TITLE]: { name: 'Title', text: { en: `Dear {${NICKNAME}}` } },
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
      [LABEL_DEFINITION_KEY]: { en: `{${initials}}` },
      [TITLE]: { name: 'Title', text: { en: `{${LABEL}}` } },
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

  it('read nothing of their own through the default Label', () => {
    expect(
      valueNamesReadThrough(
        [LABEL],
        { [LABEL_DEFINITION_KEY]: 'default' },
        owner,
      ),
    ).toEqual([]);
  });
});
