import { describe, expect, it } from 'vitest';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds.ts';
import { ProtocolStructureSchema } from '../../schemas/9/protocol-structure.ts';
import { attributeName } from '../../testing/fixtures.ts';
import { rewriteCodebookIds } from '../codebookIdRewrite.ts';
import {
  isAttributeHit,
  walkSchemaReferences,
} from '../schemaReferenceWalk.ts';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');
const CATEGORY = testVariableId('category');
const AGE = testVariableId('age');
const INITIALS = testId('initials');
const LETTERS = testId('letters');
const PEOPLE = testId('people');
const FRIEND = testTypeId('friend');
const FRIENDS = testId('friends');
const EVERY_EDGE = testId('every edge');
const TITLE = testId('title');
const GROUP = testId('group');
const ADULT = testId('adult');
const SUM = testId('sum');

/** The id that the rewrite gives each type and variable. */
const renamedId = (id: string) => testId(`renamed ${id}`);

/**
 * A protocol whose person type has a Label of its own with conditional text,
 * a dynamic attribute with a value and one with cases, and a function that reads the person's name, and whose
 * one stage counts the people, and the edges of one type and of every type.
 */
const protocol = () => ({
  codebook: {
    edge: { [FRIEND]: { name: 'Friend', color: 'edge-color-seq-1' } },
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          [NAME]: { name: 'Name', type: 'text', component: 'Text' },
          [CATEGORY]: { name: 'Category', type: 'text', component: 'Text' },
          [AGE]: { name: 'Age', type: 'number', component: 'Number' },
        },
        label: {
          en: `{${attributeName('node', CATEGORY)}, select, missing {{${attributeName('node', NAME)}} ⭐} other {{${attributeName('node', NAME)}}}}`,
          fr: `{${attributeName('node', NAME)}}`,
        },
        dynamicAttributes: {
          [TITLE]: {
            name: 'Title',
            type: 'text',
            value: { value: attributeName('node', NAME) },
          },
          [GROUP]: {
            name: 'Group',
            type: 'text',
            value: {
              cases: [
                {
                  conditionId: ADULT,
                  when: 'met',
                  value: { value: attributeName('node', CATEGORY) },
                },
              ],
              otherwise: { value: attributeName('node', NAME) },
            },
          },
        },
        conditions: {
          [ADULT]: {
            about: 'node',
            rules: [
              {
                type: 'node',
                id: testId('age-rule'),
                options: {
                  type: PERSON,
                  attribute: AGE,
                  operator: 'GREATER_THAN',
                  value: 17,
                },
              },
              {
                type: 'node',
                id: testId('title-rule'),
                options: { type: PERSON, attribute: TITLE, operator: 'EXISTS' },
              },
            ],
          },
        },
        functions: {
          [INITIALS]: {
            function: 'initials',
            from: { value: attributeName('node', NAME) },
          },
          [LETTERS]: {
            function: 'firstLetters',
            from: { value: attributeName('node', NAME) },
            count: { value: attributeName('node', AGE) },
          },
          [SUM]: {
            function: 'add',
            values: [{ number: 1 }, { value: attributeName('node', AGE) }],
          },
        },
      },
    },
  },
  stages: [
    {
      id: testId('stage'),
      type: 'Information',
      label: 'Welcome',
      functions: {
        [PEOPLE]: { function: 'numberOfNodes', nodeType: PERSON },
        [FRIENDS]: {
          function: 'numberOfEdges',
          about: 'node',
          edgeType: FRIEND,
        },
        [EVERY_EDGE]: { function: 'numberOfEdges', about: 'node' },
      },
    },
  ],
});

describe('rewriteCodebookIds and a codebook entity type’s definitions', () => {
  it('finds the attributes that the label shows and a dynamic attribute reads, and that a function reads', () => {
    const hits = [
      ...walkSchemaReferences(ProtocolStructureSchema, protocol()),
    ].filter(isAttributeHit);
    expect(
      hits.map(({ path, variableId }) => [path.join('.'), variableId]),
    ).toEqual(
      expect.arrayContaining([
        [`codebook.node.${PERSON}.label.en`, CATEGORY],
        [`codebook.node.${PERSON}.label.en`, NAME],
        [`codebook.node.${PERSON}.label.fr`, NAME],
        [
          `codebook.node.${PERSON}.dynamicAttributes.${TITLE}.value.value`,
          NAME,
        ],
        [
          `codebook.node.${PERSON}.dynamicAttributes.${GROUP}.value.cases.0.value.value`,
          CATEGORY,
        ],
        [
          `codebook.node.${PERSON}.dynamicAttributes.${GROUP}.value.otherwise.value`,
          NAME,
        ],
        [`codebook.node.${PERSON}.functions.${SUM}.values.1.value`, AGE],
        [`codebook.node.${PERSON}.functions.${INITIALS}.from.value`, NAME],
        [`codebook.node.${PERSON}.functions.${LETTERS}.from.value`, NAME],
        [`codebook.node.${PERSON}.functions.${LETTERS}.count.value`, AGE],
      ]),
    );
  });

  it('renames the attributes that the label shows and a dynamic attribute reads, the attribute that a function reads, and the node type or edge type that a function counts', () => {
    const copy = protocol();
    rewriteCodebookIds(ProtocolStructureSchema, copy, {
      typeId: renamedId,
      variableId: renamedId,
    });
    const renamed = copy as unknown as {
      codebook: { node: Record<string, Record<string, unknown>> };
      stages: { functions: Record<string, unknown> }[];
    };
    const name = attributeName('node', renamedId(NAME));
    const person = renamed.codebook.node[renamedId(PERSON)];
    expect(person?.label).toEqual({
      en: `{${attributeName('node', renamedId(CATEGORY))}, select, missing {{${name}} ⭐} other {{${name}}}}`,
      fr: `{${name}}`,
    });
    expect(person?.dynamicAttributes).toEqual({
      [TITLE]: { name: 'Title', type: 'text', value: { value: name } },
      [GROUP]: {
        name: 'Group',
        type: 'text',
        value: {
          cases: [
            {
              conditionId: ADULT,
              when: 'met',
              value: { value: attributeName('node', renamedId(CATEGORY)) },
            },
          ],
          otherwise: { value: name },
        },
      },
    });
    // A rule keeps the id of the dynamic attribute that it names.
    expect(person?.conditions).toMatchObject({
      [ADULT]: {
        rules: [
          {
            options: {
              type: renamedId(PERSON),
              attribute: renamedId(AGE),
            },
          },
          { options: { type: renamedId(PERSON), attribute: TITLE } },
        ],
      },
    });
    expect(person?.functions).toEqual({
      [INITIALS]: { function: 'initials', from: { value: name } },
      [LETTERS]: {
        function: 'firstLetters',
        from: { value: name },
        count: { value: attributeName('node', renamedId(AGE)) },
      },
      [SUM]: {
        function: 'add',
        values: [
          { number: 1 },
          { value: attributeName('node', renamedId(AGE)) },
        ],
      },
    });
    expect(renamed.stages[0]?.functions).toEqual({
      [PEOPLE]: { function: 'numberOfNodes', nodeType: renamedId(PERSON) },
      [FRIENDS]: {
        function: 'numberOfEdges',
        about: 'node',
        edgeType: renamedId(FRIEND),
      },
      [EVERY_EDGE]: { function: 'numberOfEdges', about: 'node' },
    });
  });
});
