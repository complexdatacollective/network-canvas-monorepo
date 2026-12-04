import { describe, expect, it } from 'vitest';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds.ts';
import { dynamicValueNameFor } from '../../schemas/9/dynamic-values.ts';
import { ProtocolStructureSchema } from '../../schemas/9/protocol-structure.ts';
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
const TITLE = testId('title');

const nodeValue = (variableId: string) =>
  dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId });

/** The id that the rewrite gives each type and variable. */
const renamedId = (id: string) => testId(`renamed ${id}`);

/**
 * A protocol whose person type has a Label of its own with inline logic, a
 * dynamic attribute, and a function that reads the person's name, and whose
 * one stage counts the people.
 */
const protocol = () => ({
  codebook: {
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
          en: `{${nodeValue(CATEGORY)}, select, missing {{${nodeValue(NAME)}} ⭐} other {{${nodeValue(NAME)}}}}`,
          fr: `{${nodeValue(NAME)}}`,
        },
        dynamicAttributes: {
          [TITLE]: { name: 'Title', text: { en: `Dr {${nodeValue(NAME)}}` } },
        },
        functions: {
          [INITIALS]: {
            function: 'initials',
            from: { value: nodeValue(NAME) },
          },
          [LETTERS]: {
            function: 'firstLetters',
            from: { value: nodeValue(NAME) },
            count: { value: nodeValue(AGE) },
          },
        },
      },
    },
  },
  stages: [
    {
      id: testId('stage'),
      type: 'Information',
      label: { en: 'Welcome' },
      functions: {
        [PEOPLE]: { function: 'numberOfNodes', nodeType: PERSON },
      },
    },
  ],
});

describe('rewriteCodebookIds and a codebook entity type’s definitions', () => {
  it('finds the attributes that the Label and a dynamic attribute show, and that a function reads', () => {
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
        [`codebook.node.${PERSON}.dynamicAttributes.${TITLE}.text.en`, NAME],
        [`codebook.node.${PERSON}.functions.${INITIALS}.from.value`, NAME],
        [`codebook.node.${PERSON}.functions.${LETTERS}.from.value`, NAME],
        [`codebook.node.${PERSON}.functions.${LETTERS}.count.value`, AGE],
      ]),
    );
  });

  it('renames the attributes that the Label and a dynamic attribute show, the attribute that a function reads, and the node type that a function counts', () => {
    const copy = protocol();
    rewriteCodebookIds(ProtocolStructureSchema, copy, {
      typeId: renamedId,
      variableId: renamedId,
    });
    const renamed = copy as unknown as {
      codebook: { node: Record<string, Record<string, unknown>> };
      stages: { functions: Record<string, unknown> }[];
    };
    const name = nodeValue(renamedId(NAME));
    const person = renamed.codebook.node[renamedId(PERSON)];
    expect(person?.label).toEqual({
      en: `{${nodeValue(renamedId(CATEGORY))}, select, missing {{${name}} ⭐} other {{${name}}}}`,
      fr: `{${name}}`,
    });
    expect(person?.dynamicAttributes).toEqual({
      [TITLE]: { name: 'Title', text: { en: `Dr {${name}}` } },
    });
    expect(person?.functions).toEqual({
      [INITIALS]: { function: 'initials', from: { value: name } },
      [LETTERS]: {
        function: 'firstLetters',
        from: { value: name },
        count: { value: nodeValue(renamedId(AGE)) },
      },
    });
    expect(renamed.stages[0]?.functions).toEqual({
      [PEOPLE]: { function: 'numberOfNodes', nodeType: renamedId(PERSON) },
    });
  });
});
