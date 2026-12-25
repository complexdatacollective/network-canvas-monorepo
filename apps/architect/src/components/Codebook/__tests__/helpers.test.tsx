import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  type Codebook,
  collectEntityTypeUses,
} from '@codaco/protocol-validation';
import {
  attributeName,
  conditionName,
  functionName,
  nodeTypeFixture,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation/testing';
import { getMockState } from '~/__tests__/helpers';
import type { RootState } from '~/ducks/modules/root';

import { getAllVariablesByUUID } from '../../../selectors/codebook';
import { getEntityProperties, getUsageAsStageMeta } from '../helpers';

/** A reference hit, as the protocol-validation collectors emit them. */
const at = (...path: (string | number)[]) => ({ path });

// Every validation rule that holds a reference to another variable. A variable
// referenced via any of these should be reported as "used as validation for X".
const variableReferenceValidations = [
  'sameAs',
  'differentFrom',
  'greaterThanVariable',
  'lessThanVariable',
  'greaterThanOrEqualToVariable',
  'lessThanOrEqualToVariable',
] as const;

const state = {
  protocol: {
    present: {
      codebook: {
        ego: {
          variables: {
            1: {
              name: 'name',
              type: 'text' as const,
            },
          },
        },
        node: {
          person: withDefaultNodeLabel({
            name: 'Person',
            color: 'node-color-seq-1' as const,
            shape: { default: 'circle' as const },
            variables: {
              2: {
                name: 'name',
                type: 'text' as const,
              },
            },
          }),
        },
        edge: {
          friend: {
            name: 'Friend',
            color: 'edge-color-seq-1' as const,
            variables: {
              3: {
                name: 'name',
                type: 'text' as const,
              },
            },
          },
        },
      },
      stages: [
        { label: { en: 'foo' }, id: 'abcd', other: 'ignored' },
        { label: { en: 'bar' }, id: 'efgh', other: 'ignored' },
        { label: { en: 'bazz' }, id: 'ijkl', other: 'ignored' },
      ],
    },
  },
};

it('getUsageAsStageMeta() produces stage links for stage-scoped paths', () => {
  const usage = [
    at('stages', 0, 'foo', 'bar'),
    at('stages', 0, 'foo', 'bar', 'bazz'),
    at('stages', 1, 'foo', 'bar', 'bazz'),
  ];

  const mockStageMetaByIndex = [
    { label: 'foo', id: 'abcd' },
    { label: 'bar', id: 'efgh' },
    { label: 'bazz', id: 'ijkl' },
  ];

  const mockVariableMetaByIndex = getAllVariablesByUUID(
    state.protocol.present.codebook,
  );

  const expectedResult = [
    { label: 'foo', id: 'abcd' },
    { label: 'bar', id: 'efgh' },
  ];
  expect(
    getUsageAsStageMeta(mockStageMetaByIndex, mockVariableMetaByIndex, usage),
  ).toEqual(expectedResult);
});

it('getUsageAsStageMeta() describes type-reference hits (e.g. a composer edge type)', () => {
  // Node/edge type usage comes from collectEntityTypeUses, whose hits
  // carry a path array of exactly the same shape as the attribute collector's.
  const usage = [
    at('stages', 1, 'edges', 0, 'subject', 'type'),
    at('stages', 2, 'subject', 'type'),
  ];

  const mockStageMetaByIndex = [
    { label: 'foo', id: 'abcd' },
    { label: 'bar', id: 'efgh' },
    { label: 'bazz', id: 'ijkl' },
  ];

  const mockVariableMetaByIndex = getAllVariablesByUUID(
    state.protocol.present.codebook,
  );

  expect(
    getUsageAsStageMeta(mockStageMetaByIndex, mockVariableMetaByIndex, usage),
  ).toEqual([
    { label: 'bar', id: 'efgh' },
    { label: 'bazz', id: 'ijkl' },
  ]);
});

describe('getUsageAsStageMeta() with codebook validation references', () => {
  it.each(variableReferenceValidations)(
    'labels a variable referenced via validation.%s',
    (validationKey) => {
      const mockVariableMetaByIndex = getAllVariablesByUUID(
        state.protocol.present.codebook,
      );
      const usage = [
        at(
          'codebook',
          'node',
          'person',
          'variables',
          '2',
          'validation',
          validationKey,
        ),
      ];

      expect(getUsageAsStageMeta([], mockVariableMetaByIndex, usage)).toEqual([
        { label: 'Used as validation for “name”' },
      ]);
    },
  );

  it('labels an ego variable referenced via validation, which has no type segment', () => {
    const mockVariableMetaByIndex = getAllVariablesByUUID(
      state.protocol.present.codebook,
    );

    expect(
      getUsageAsStageMeta([], mockVariableMetaByIndex, [
        at('codebook', 'ego', 'variables', '1', 'validation', 'sameAs'),
      ]),
    ).toEqual([{ label: 'Used as validation for “name”' }]);
  });
});

describe('getUsageAsStageMeta() with endpoint rule references', () => {
  it('names the edge type whose allowed connections name a node type', () => {
    expect(
      getUsageAsStageMeta(
        [],
        {},
        [at('codebook', 'edge', 'worksAt', 'endpointRules', 0, 'targetType')],
        {
          node: {},
          edge: { worksAt: { name: 'Works at', color: 'edge-color-seq-1' } },
        },
      ),
    ).toEqual([{ label: 'Used in the allowed connections of “Works at”' }]);
  });
});

// A hit sitting somewhere this function has no wording for must still produce
// an entry. The same reference walk simultaneously drives `getIsUsed` — so a
// dropped hit is a row that says "In use — cannot be deleted" beside a blank
// "Used In" cell, which is the report in #1392.
describe('getUsageAsStageMeta() is total', () => {
  it.each([
    ['a hit rooted somewhere new', at('assetManifest', 'roster', 'columns', 0)],
    [
      'a codebook hit at an undescribed location',
      at('codebook', 'node', 'person', 'icon'),
    ],
    ['a stage index with no meta', at('stages', 99, 'prompts', 0, 'variable')],
  ])('returns an entry for %s', (_label, hit) => {
    const result = getUsageAsStageMeta(
      [{ label: 'foo', id: 'abcd' }],
      getAllVariablesByUUID(state.protocol.present.codebook),
      [hit],
    );

    expect(result).toHaveLength(1);
    expect(result[0]?.label).toBeTruthy();
  });

  it('does not add the fallback when the hits were described', () => {
    expect(
      getUsageAsStageMeta(
        [{ label: 'foo', id: 'abcd' }],
        getAllVariablesByUUID(state.protocol.present.codebook),
        [at('stages', 0, 'prompts', 0, 'variable')],
      ),
    ).toEqual([{ label: 'foo', id: 'abcd' }]);
  });
});

// The acceptance criterion "in-use status and Used In content cannot disagree",
// asserted end to end over real shipped content rather than a fixture written
// to suit it: `getEntityProperties` is what the Codebook table renders, and it
// derives `inUse` (which disables the delete button) and `usage` (the "Used In"
// cell) from the same index by two different routes.
//
// Not vacuous: on the pre-fix code the development protocol's person.last_name
// is in use via `binSortOrder`/`bucketSortOrder` alone, and this fails with an
// empty usage array for it.
describe('Codebook in-use status and Used In content agree', () => {
  const loadDevelopmentProtocolState = (): RootState => {
    const thisDir = dirname(fileURLToPath(import.meta.url));
    const protocol: unknown = JSON.parse(
      readFileSync(
        join(
          thisDir,
          '../../../../../../packages/protocols/development/protocol.json',
        ),
        'utf-8',
      ),
    );
    return getMockState({
      activeProtocol: { present: protocol },
    }) as unknown as RootState;
  };

  it('gives every in-use variable in the development protocol somewhere to point at', () => {
    const testState = loadDevelopmentProtocolState();
    const protocol = testState.activeProtocol.present as unknown as {
      codebook: {
        node?: Record<string, unknown>;
        edge?: Record<string, unknown>;
        ego?: unknown;
      };
    };

    const subjects: { entity: 'node' | 'edge' | 'ego'; type?: string }[] = [
      ...Object.keys(protocol.codebook.node ?? {}).map((type) => ({
        entity: 'node' as const,
        type,
      })),
      ...Object.keys(protocol.codebook.edge ?? {}).map((type) => ({
        entity: 'edge' as const,
        type,
      })),
      ...(protocol.codebook.ego ? [{ entity: 'ego' as const }] : []),
    ];

    const disagreements: string[] = [];
    let inUseCount = 0;

    for (const subject of subjects) {
      const properties = getEntityProperties(testState, subject);
      if (!properties) continue;
      for (const [id, variable] of Object.entries(properties.variables)) {
        if (!variable.inUse) continue;
        inUseCount += 1;
        if (!variable.usage || variable.usage.length === 0) {
          disagreements.push(
            `${subject.entity}/${subject.type ?? 'ego'}/${id}`,
          );
        }
      }
    }

    // Guards the assertion against a protocol that happens to use nothing.
    expect(inUseCount).toBeGreaterThan(20);
    expect(disagreements).toEqual([]);
  });
});

// A schema 9 codebook record key is a UUID (`EntityTypeIdSchema` for node and
// edge types, `VariableIdSchema` for variables), so a valid protocol has no
// dot inside one. These keys have one anyway, to show that the display does
// not depend on that: joining a reference path into a dotted string and
// splitting it apart again cannot round-trip a dotted key, and the display
// used to read the first fragment of the id and, finding no codebook entry
// for it, name the reference site "unknown". Reading the collector's own path
// array names it.
describe('Codebook usage labels survive a dot inside a codebook record key', () => {
  it('names the owning variable of a validation reference whose id contains a dot', () => {
    const testState = getMockState({
      activeProtocol: {
        present: {
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          name: 'test',
          codebook: {
            node: {
              person: withDefaultNodeLabel({
                name: 'Person',
                color: 'node-color-seq-1',
                shape: { default: 'circle' },
                variables: {
                  'owner.id': {
                    name: 'Owner',
                    type: 'number',
                    validation: { sameAs: 'target.id' },
                  },
                  'target.id': {
                    name: 'Target',
                    type: 'number',
                  },
                },
              }),
            },
          },
          stages: [],
        },
      },
    }) as unknown as RootState;

    const properties = getEntityProperties(testState, {
      entity: 'node',
      type: 'person',
    });

    expect(properties?.variables['target.id']?.inUse).toBe(true);
    expect(properties?.variables['target.id']?.usage).toEqual([
      { label: 'Used as validation for “Owner”' },
    ]);
  });

  it('names the node type of a shape-mapping reference whose type id contains a dot', () => {
    const testState = getMockState({
      activeProtocol: {
        present: {
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          name: 'test',
          codebook: {
            node: {
              'person.v2': withDefaultNodeLabel({
                name: 'Person',
                color: 'node-color-seq-1',
                shape: {
                  default: 'circle',
                  dynamic: {
                    variable: 'category',
                    type: 'discrete',
                    map: [{ value: 'a', shape: 'square' }],
                  },
                },
                variables: {
                  category: {
                    name: 'Category',
                    type: 'categorical',
                    options: [{ label: { en: 'A' }, value: 'a' }],
                  },
                },
              }),
            },
          },
          stages: [],
        },
      },
    }) as unknown as RootState;

    const properties = getEntityProperties(testState, {
      entity: 'node',
      type: 'person.v2',
    });

    expect(properties?.variables.category?.inUse).toBe(true);
    expect(properties?.variables.category?.usage).toEqual([
      { label: 'Used in shape settings for “Person”' },
    ]);
  });
});

// A node type's label and the dynamic attributes read attributes, directly or
// through a condition or a function of their owner. An attribute that one of
// them reads is in use there, and the Used In cell names which one, rather
// than "Used elsewhere in this protocol".
describe('Used In names the label or dynamic attribute that uses an attribute', () => {
  const PERSON = testTypeId('person');
  const NICKNAME = testVariableId('nickname');
  const MOOD = testVariableId('mood');
  const SHY = testVariableId('shy');
  const EGO_NICKNAME = testVariableId('ego nickname');
  const EGO_NAMED = testVariableId('ego named');
  const EGO_LEFT = testVariableId('ego left');
  const IS_NAMED = testId('dynamic attribute/is named');
  const HAS_NICKNAME = testId('condition/has nickname');
  const INITIAL = testId('dynamic attribute/initial');
  const GREETING = testId('dynamic attribute/greeting');
  const FIRST_LETTER = testId('function/first letter');
  const IS_SHY = testId('condition/is shy');
  const STAGE = testId('stage/name generator');

  const testState = getMockState({
    activeProtocol: {
      present: {
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        name: 'test',
        codebook: {
          ego: {
            variables: {
              [EGO_NICKNAME]: { name: 'ego_nickname', type: 'text' },
              [EGO_NAMED]: { name: 'ego_named', type: 'text' },
              [EGO_LEFT]: { name: 'ego_left', type: 'text' },
            },
            functions: {
              [testId('function/unused')]: {
                function: 'initials',
                from: { value: attributeName('ego', EGO_LEFT) },
              },
            },
            dynamicAttributes: {
              [GREETING]: {
                name: 'greeting',
                type: 'text',
                value: { value: attributeName('ego', EGO_NICKNAME) },
              },
            },
          },
          node: {
            [PERSON]: {
              name: 'Person',
              color: 'node-color-seq-1',
              shape: { default: 'circle' },
              variables: {
                [NICKNAME]: { name: 'nickname', type: 'text' },
                [MOOD]: { name: 'mood', type: 'text' },
                [SHY]: { name: 'shy', type: 'boolean' },
              },
              label: {
                en: `{${conditionName(IS_SHY)}, select, true {Quiet} other {{${attributeName('node', MOOD)}}}}`,
              },
              conditions: {
                [IS_SHY]: {
                  about: 'node',
                  rules: [
                    {
                      type: 'node',
                      id: testId('rule/shy'),
                      options: {
                        type: PERSON,
                        attribute: SHY,
                        operator: 'EXACTLY',
                        value: true,
                      },
                    },
                  ],
                },
              },
              functions: {
                [FIRST_LETTER]: {
                  function: 'firstLetters',
                  from: { value: attributeName('node', NICKNAME) },
                  count: { number: 1 },
                },
              },
              dynamicAttributes: {
                [INITIAL]: {
                  name: 'Initial',
                  type: 'text',
                  value: {
                    value: functionName(FIRST_LETTER),
                  },
                },
              },
            },
          },
          interview: {
            dynamicAttributes: {
              [IS_NAMED]: {
                name: 'is named',
                type: 'boolean',
                conditionId: HAS_NICKNAME,
              },
            },
            conditions: {
              [HAS_NICKNAME]: {
                rules: [
                  {
                    type: 'ego',
                    id: testId('rule/has nickname'),
                    options: { attribute: EGO_NAMED, operator: 'EXISTS' },
                  },
                ],
              },
            },
          },
        },
        stages: [
          {
            id: STAGE,
            type: 'NameGenerator',
            label: 'Names',
            subject: { entity: 'node', types: [PERSON] },
            form: { title: { en: 'Add' }, fields: [] },
            prompts: [
              {
                id: testId('prompt/1'),
                text: { en: `Who is {${attributeName('node', MOOD)}}?` },
              },
            ],
          },
        ],
      },
    },
  }) as unknown as RootState;

  const usageOf = (
    subject: Parameters<typeof getEntityProperties>[1],
    variableId: string,
  ) =>
    getEntityProperties(testState, subject)?.variables[variableId]?.usage?.map(
      ({ label }) => label,
    );

  it('names the label, for an attribute that it chooses its wording by through a condition', () => {
    expect(usageOf({ entity: 'node', type: PERSON }, SHY)).toEqual([
      'Used in the label of “Person”',
    ]);
  });

  it('names a dynamic attribute that shows the attribute through a function', () => {
    expect(usageOf({ entity: 'node', type: PERSON }, NICKNAME)).toEqual([
      'Used in the dynamic attribute “Initial” of “Person”',
    ]);
  });

  it('names a stage and a dynamic attribute that count the edges of an edge type', () => {
    const KNOWS = testTypeId('knows');
    const TIES = testId('dynamic attribute/ties');
    const EDGES = testId('function/edges');
    const codebook: Codebook = {
      node: {
        [PERSON]: nodeTypeFixture({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          functions: {
            [EDGES]: {
              function: 'numberOfEdges',
              about: 'node',
              edgeType: KNOWS,
            },
          },
          dynamicAttributes: {
            [TIES]: {
              name: 'Ties',
              type: 'number',
              value: { value: functionName(EDGES) },
            },
          },
        }),
      },
      edge: { [KNOWS]: { name: 'knows', color: 'edge-color-seq-1' } },
    };
    const hits = collectEntityTypeUses({
      codebook,
      stages: [
        {
          functions: {
            [EDGES]: {
              function: 'numberOfEdges',
              about: 'node',
              edgeType: KNOWS,
            },
          },
        },
      ],
    }).filter(({ typeId }) => typeId === KNOWS);
    expect(
      getUsageAsStageMeta(
        [{ label: 'Names', id: STAGE }],
        {},
        hits,
        codebook,
      ).map(({ label }) => label),
    ).toEqual(['Names', 'Used in the dynamic attribute “Ties” of “Person”']);
  });

  it('names both a stage and the label when both use the attribute', () => {
    expect(usageOf({ entity: 'node', type: PERSON }, MOOD)).toEqual([
      'Names',
      'Used in the label of “Person”',
    ]);
  });

  it('names the ego’s dynamic attribute', () => {
    expect(usageOf({ entity: 'ego' }, EGO_NICKNAME)).toEqual([
      'Used in the ego’s dynamic attribute “greeting”',
    ]);
  });

  it('says that the attribute is used elsewhere, for a function that nothing uses', () => {
    expect(usageOf({ entity: 'ego' }, EGO_LEFT)).toEqual([
      'Used elsewhere in this protocol',
    ]);
  });

  it('names the interview’s dynamic attribute, which reads the attribute through its rules', () => {
    expect(usageOf({ entity: 'ego' }, EGO_NAMED)).toEqual([
      'Used in the interview’s dynamic attribute “is named”',
    ]);
  });
});
