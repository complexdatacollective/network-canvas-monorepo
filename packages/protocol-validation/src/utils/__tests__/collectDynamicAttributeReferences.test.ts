import { describe, expect, it } from 'vitest';

import { testId, testVariableId } from '../../__tests__/testIds.ts';
import {
  KNOWS,
  PERSON,
  problemsOf,
  protocolWithDefinitions,
} from '../../schemas/9/__tests__/codebookFixtures.ts';
import {
  dynamicValueNameFor,
  optionCaseKey,
} from '../../schemas/9/dynamic-value-names.ts';
import {
  collectDynamicAttributeReferences,
  collectEntityAttributeReferences,
} from '../collectEntityAttributeReferences.ts';
import { createBaseProtocol, localized } from '../test-utils.ts';
import { validateEntityAttributeReferences } from '../validateEntityAttributeReferences.ts';

const TITLE = testId('title');
const GROUP = testId('group');
const LENGTH = testId('length');
const WAVE = testId('wave');
const CONDITION = testId('condition');
const LETTERS = testId('letters');
const CHILD = testId('child');

const nodeTitle = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: TITLE,
});
const group = dynamicValueNameFor({
  kind: 'interviewDynamicAttribute',
  id: GROUP,
});
const wave = dynamicValueNameFor({
  kind: 'interviewDynamicAttribute',
  id: WAVE,
});

const [stage] = createBaseProtocol().stages;

const protocol = () =>
  protocolWithDefinitions({
    person: {
      dynamicAttributes: {
        [TITLE]: {
          name: 'Title',
          type: 'text',
          value: {
            value: dynamicValueNameFor({
              kind: 'attribute',
              role: 'node',
              variableId: testVariableId('name'),
            }),
          },
        },
      },
    },
    knows: {
      dynamicAttributes: {
        [LENGTH]: { name: 'Length', type: 'number', value: { value: wave } },
      },
    },
    interview: {
      dynamicAttributes: {
        [WAVE]: { name: 'Wave', type: 'number', value: { number: 1 } },
        [GROUP]: {
          name: 'Group',
          type: 'categorical',
          options: [
            { id: CHILD, value: 'child', label: localized('Child') },
            { id: testId('adult'), value: 'adult', label: localized('Adult') },
          ],
          value: {
            cases: [
              { conditionId: CONDITION, when: 'met', value: { option: CHILD } },
            ],
          },
        },
      },
      conditions: {
        [CONDITION]: {
          rules: [
            {
              type: 'interview',
              id: testId('wave rule'),
              options: { attribute: WAVE, operator: 'EXISTS' },
            },
          ],
        },
      },
    },
    stages: [
      {
        ...stage,
        functions: {
          [LETTERS]: {
            function: 'firstLetters',
            from: { value: nodeTitle },
            count: { number: 1 },
          },
        },
        skipLogic: {
          action: 'SKIP',
          filter: {
            rules: [
              {
                type: 'edge',
                id: testId('edge rule'),
                options: { type: KNOWS, attribute: LENGTH, operator: 'EXISTS' },
              },
            ],
          },
        },
        prompts: [
          {
            id: testId('prompt'),
            text: localized(
              `Who{${group}, select, missing {} ${optionCaseKey(CHILD)} { is young} other {}}?`,
            ),
          },
        ],
      },
    ],
  });

describe('collectDynamicAttributeReferences', () => {
  it('finds a dynamic attribute in rules, text, functions and other dynamic attributes, with its owner', () => {
    expect(problemsOf(protocol())).toEqual([]);
    const found = collectDynamicAttributeReferences(protocol()).map(
      ({ path, ...hit }) => ({ path: path.join('.'), ...hit }),
    );
    const interview = { entity: 'interview' };
    expect(found).toHaveLength(5);
    expect(found).toEqual(
      expect.arrayContaining([
        {
          path: `codebook.edge.${KNOWS}.dynamicAttributes.${LENGTH}.value.value`,
          dynamicAttributeId: WAVE,
          owner: interview,
          inMessage: { name: wave, optionIds: [] },
          asName: true,
        },
        {
          path: `codebook.interview.conditions.${CONDITION}.rules.0.options.attribute`,
          dynamicAttributeId: WAVE,
          owner: interview,
        },
        {
          path: 'stages.0.skipLogic.filter.rules.0.options.attribute',
          dynamicAttributeId: LENGTH,
          owner: { entity: 'edge', type: KNOWS },
        },
        {
          path: 'stages.0.prompts.0.text.en',
          dynamicAttributeId: GROUP,
          owner: interview,
          inMessage: { name: group, optionIds: [CHILD] },
        },
        {
          path: `stages.0.functions.${LETTERS}.from.value`,
          dynamicAttributeId: TITLE,
          owner: { entity: 'node', type: PERSON },
          inMessage: { name: nodeTitle, optionIds: [] },
          asName: true,
        },
      ]),
    );
  });

  it('is kept apart from the uses of attributes, so that none is reported as a missing attribute', () => {
    const attributes = collectEntityAttributeReferences(protocol()).map(
      ({ variableId }) => variableId,
    );
    expect(attributes).toContain(testVariableId('name'));
    for (const id of [TITLE, GROUP, LENGTH, WAVE]) {
      expect(attributes).not.toContain(id);
    }
    expect(
      validateEntityAttributeReferences(
        protocol() as unknown as Parameters<
          typeof validateEntityAttributeReferences
        >[0],
      ),
    ).toEqual([]);
  });
});

describe('a dynamic attribute that a sort rule sorts by', () => {
  const sort = (property: string, extra = {}) => ({
    id: testId('sort'),
    property,
    direction: 'asc',
    ...extra,
  });
  const subject = { entity: 'node', types: [PERSON] };

  it.each([
    [
      'a bin',
      {
        type: 'OrdinalBin',
        subject,
        prompts: [{ id: testId('p'), binSortOrder: [sort(TITLE)] }],
      },
      'prompts.0.binSortOrder.0.property',
    ],
    [
      'a Sociogram',
      {
        type: 'Sociogram',
        subject,
        prompts: [
          { id: testId('p'), sortOrder: [sort(TITLE, { type: PERSON })] },
        ],
      },
      'prompts.0.sortOrder.0.property',
    ],
    [
      // Refused, but still a use of the dynamic attribute, and not one of an
      // attribute that does not exist.
      'a roster',
      {
        type: 'NameGeneratorRoster',
        subject,
        sortOptions: { sortOrder: [sort(TITLE)] },
      },
      'sortOptions.sortOrder.0.property',
    ],
  ])('is in use on %s, with its owner', (_, sorted, path) => {
    const { codebook } = protocol();
    const document = {
      codebook,
      stages: [{ id: testId('sorted'), label: 'Sorted', ...sorted }],
    };
    expect(
      collectDynamicAttributeReferences(document)
        .filter((hit) => hit.path[0] === 'stages')
        .map((hit) => ({ ...hit, path: hit.path.join('.') })),
    ).toEqual([
      {
        path: `stages.0.${path}`,
        dynamicAttributeId: TITLE,
        owner: { entity: 'node', type: PERSON },
      },
    ]);
    expect(
      collectEntityAttributeReferences(document).map(
        ({ variableId }) => variableId,
      ),
    ).not.toContain(TITLE);
  });
});

describe('a form field that is not finished', () => {
  it('reads what its question shows before its input control is chosen', () => {
    const { codebook } = protocol();
    const composer = (field: Record<string, unknown>) => ({
      codebook,
      stages: [
        {
          id: testId('composer'),
          type: 'NetworkComposer',
          nodes: [
            {
              id: testId('entry'),
              subject: { entity: 'node', type: PERSON },
              form: { fields: [{ id: testId('field'), ...field }] },
            },
          ],
        },
      ],
    });
    const usesIn = (field: Record<string, unknown>) =>
      collectDynamicAttributeReferences(composer(field)).filter(
        ({ path }) => path[0] === 'stages',
      );
    const label = localized(`About {${wave}}`);

    expect(usesIn({ label })).toEqual([
      expect.objectContaining({ dynamicAttributeId: WAVE }),
    ]);
    expect(usesIn({ label, component: 'Text' })).toHaveLength(1);
    expect(usesIn({ label: localized('About them') })).toEqual([]);
  });
});
