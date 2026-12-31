import { describe, expect, it } from 'vitest';

import {
  attributeName,
  nodeTypeFixture,
} from '@codaco/protocol-validation/testing';

import type { SectionDoc } from '../../sections/apply.ts';
import {
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '../../sections/protocolSections.ts';
import { sectionId } from '../../sections/taxonomy.ts';
import { testId, testTypeId, testVariableId } from '../../testing/testId.ts';
import { planDeleteEntityType } from '../codebookPlans.ts';

const COLLEAGUE = testTypeId('colleague');
const KNOWS = testTypeId('knows');
const DEPARTMENT = testVariableId('department');
const DURATION = testVariableId('duration');
const FUNCTION = testId('function');
const READER = sectionId({ kind: 'stage', stageId: testId('reader') });

const TYPES = {
  node: sectionId({ kind: 'codebookNode', typeId: COLLEAGUE }),
  edge: sectionId({ kind: 'codebookEdge', typeId: KNOWS }),
};

/** Two types whose own Label and dynamic attributes read their attributes. */
const documentsWith = (functions?: SectionDoc): Record<string, SectionDoc> => ({
  [SETTINGS_SECTION]: {
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
  },
  [STAGE_ORDER_SECTION]: {
    stages: functions === undefined ? [] : [testId('reader')],
  },
  [TYPES.node]: {
    ...nodeTypeFixture({
      name: 'Colleague',
      variables: { [DEPARTMENT]: { name: 'department', type: 'text' } },
    }),
    label: { en: `{${attributeName('node', DEPARTMENT)}}` },
    dynamicAttributes: {
      [testId('unit')]: {
        name: 'unit',
        type: 'text',
        value: { value: attributeName('node', DEPARTMENT) },
      },
    },
  },
  [TYPES.edge]: {
    name: 'Knows',
    color: 'edge-color-seq-1',
    variables: { [DURATION]: { name: 'duration', type: 'number' } },
    dynamicAttributes: {
      [testId('years')]: {
        name: 'years',
        type: 'number',
        value: { value: attributeName('edge', DURATION) },
      },
    },
  },
  ...(functions === undefined
    ? {}
    : {
        [READER]: {
          id: testId('reader'),
          type: 'Sociogram',
          label: 'Reader',
          subject: { entity: 'node', types: [testTypeId('person')] },
          functions,
          prompts: [],
          filter: {
            rules: [
              {
                type: 'function',
                id: testId('rule'),
                options: { function: FUNCTION, operator: 'EXACTLY', value: 3 },
              },
            ],
          },
        },
      }),
});

const planDeletion = (
  documents: Record<string, SectionDoc>,
  entity: 'node' | 'edge',
) =>
  planDeleteEntityType(
    { documents, access: { callerHolds: () => true, blockedBy: () => [] } },
    entity,
    entity === 'node' ? COLLEAGUE : KNOWS,
  );

// A function that a filter compares can read what belongs to any type, so a
// stage of one type can use another type that it does not name.
describe('deleting a type that only functions read', () => {
  it.each([
    [
      'node' as const,
      {
        function: 'firstLetters',
        from: { value: attributeName('node', DEPARTMENT) },
        count: { number: 1 },
      },
      ['from', 'value'],
    ],
    [
      'edge' as const,
      {
        function: 'add',
        values: [{ value: attributeName('edge', DURATION) }, { number: 1 }],
      },
      ['values', 0, 'value'],
    ],
  ])(
    'is refused while the filter of a stage reads an attribute of the %s type',
    (entity, use, path) => {
      expect(planDeletion(documentsWith({ [FUNCTION]: use }), entity)).toEqual({
        status: 'referenced',
        remaining: [
          { sectionId: READER, path: ['functions', FUNCTION, ...path] },
        ],
      });
    },
  );

  it.each(['node', 'edge'] as const)(
    'removes the %s type when only its own Label and dynamic attributes read it',
    (entity) => {
      expect(planDeletion(documentsWith(), entity)).toEqual({
        status: 'ok',
        writes: [[TYPES[entity], undefined]],
      });
    },
  );
});
