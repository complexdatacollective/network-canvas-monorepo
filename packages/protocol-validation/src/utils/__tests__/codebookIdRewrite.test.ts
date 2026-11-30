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
const INITIALS = testId('initials');
const PEOPLE = testId('people');

const nodeValue = (variableId: string) =>
  dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId });

/** The id that the rewrite gives each type and variable. */
const renamedId = (id: string) => testId(`renamed ${id}`);

/**
 * A protocol whose person type has a Label written once for every
 * language, and a function that reads the person's name, and whose one
 * stage counts the people.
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
        },
        label: {
          logic: 'answers',
          value: nodeValue(CATEGORY),
          missing: { everyLanguage: `{${nodeValue(NAME)}} ⭐` },
          answers: [],
          other: { everyLanguage: `{${nodeValue(NAME)}}` },
        },
        functions: {
          [INITIALS]: { function: 'initials', value: nodeValue(NAME) },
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
  it('finds the attributes that a version written once for every language shows, and that a function reads', () => {
    const hits = [
      ...walkSchemaReferences(ProtocolStructureSchema, protocol()),
    ].filter(isAttributeHit);
    expect(
      hits.map(({ path, variableId }) => [path.join('.'), variableId]),
    ).toEqual(
      expect.arrayContaining([
        [`codebook.node.${PERSON}.label.missing.everyLanguage`, NAME],
        [`codebook.node.${PERSON}.label.other.everyLanguage`, NAME],
        [`codebook.node.${PERSON}.functions.${INITIALS}.value`, NAME],
      ]),
    );
  });

  it('renames the attribute in a version written once for every language, the attribute that a function reads, and the node type that a function counts', () => {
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
      logic: 'answers',
      value: nodeValue(renamedId(CATEGORY)),
      missing: { everyLanguage: `{${name}} ⭐` },
      answers: [],
      other: { everyLanguage: `{${name}}` },
    });
    expect(person?.functions).toEqual({
      [INITIALS]: { function: 'initials', value: name },
    });
    expect(renamed.stages[0]?.functions).toEqual({
      [PEOPLE]: { function: 'numberOfNodes', nodeType: renamedId(PERSON) },
    });
  });
});
