import { describe, expect, it } from 'vitest';

import { getAllVariablesByUUID } from '@codaco/protocol-builder-core/derived/usage';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  collectEntityTypeUses,
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import {
  attributeName,
  conditionName,
  functionName,
  nodeTypeFixture,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation/testing';
import development from '@codaco/protocols/development';

import { enIntl } from '../../testing/i18n.ts';
import type { EntityRef } from '../codebookLinks.ts';
import {
  entityPropertiesOf,
  entityWithUsageOf,
  getUsageAsStageMeta,
  layoutsWithUsageOf,
} from '../codebookUsage.ts';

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

/**
 * A protocol of these parts. Some have an id that the schema refuses (see the
 * dotted ids below), so none is checked against it.
 */
const protocolWith = (parts: {
  codebook: Record<string, unknown>;
  stages: readonly unknown[];
}) =>
  ({
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    name: 'test',
    ...parts,
  }) as unknown as CurrentProtocol;

const { codebook } = protocolWith({
  codebook: {
    ego: {
      variables: {
        1: { name: 'name', type: 'text' },
      },
    },
    node: {
      person: withDefaultNodeLabel({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          2: { name: 'name', type: 'text' as const },
        },
      }),
    },
    edge: {
      friend: {
        name: 'Friend',
        color: 'edge-color-seq-1',
        variables: {
          3: { name: 'name', type: 'text' },
        },
      },
    },
  },
  stages: [],
});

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

  const mockVariableMetaByIndex = getAllVariablesByUUID(codebook);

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

  const mockVariableMetaByIndex = getAllVariablesByUUID(codebook);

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
      const mockVariableMetaByIndex = getAllVariablesByUUID(codebook);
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
    const mockVariableMetaByIndex = getAllVariablesByUUID(codebook);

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
// an entry. The same reference walk simultaneously drives `variableUsageOf` — so a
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
      getAllVariablesByUUID(codebook),
      [hit],
    );

    expect(result).toHaveLength(1);
    expect(result[0]?.label).toBeTruthy();
  });

  it('does not add the fallback when the hits were described', () => {
    expect(
      getUsageAsStageMeta(
        [{ label: 'foo', id: 'abcd' }],
        getAllVariablesByUUID(codebook),
        [at('stages', 0, 'prompts', 0, 'variable')],
      ),
    ).toEqual([{ label: 'foo', id: 'abcd' }]);
  });
});

// The acceptance criterion "in-use status and Used In content cannot disagree",
// asserted end to end over real shipped content rather than a fixture written
// to suit it: `entityPropertiesOf` is what the Codebook table renders, and it
// derives `inUse` (which disables the delete button) and `usage` (the "Used In"
// cell) from the same index by two different routes.
//
// Not vacuous: on the pre-fix code the development protocol's person.last_name
// is in use via `binSortOrder`/`bucketSortOrder` alone, and this fails with an
// empty usage array for it.
describe('Codebook in-use status and Used In content agree', () => {
  it('gives every in-use variable in the development protocol somewhere to point at', () => {
    const protocol = CurrentProtocolSchema.parse(development);
    const { node = {}, edge = {}, ego } = protocol.codebook;

    const subjects: EntityRef[] = [
      ...Object.keys(node).map((type) => ({ entity: 'node' as const, type })),
      ...Object.keys(edge).map((type) => ({ entity: 'edge' as const, type })),
      ...(ego ? [{ entity: 'ego' as const }] : []),
    ];

    const disagreements: string[] = [];
    let inUseCount = 0;

    for (const subject of subjects) {
      const properties = entityPropertiesOf(protocol, subject, enIntl);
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
    const protocol = protocolWith({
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
    });

    const properties = entityPropertiesOf(
      protocol,
      {
        entity: 'node',
        type: 'person',
      },
      enIntl,
    );

    expect(properties?.variables['target.id']?.inUse).toBe(true);
    expect(properties?.variables['target.id']?.usage).toEqual([
      { label: 'Used as validation for “Owner”' },
    ]);
  });

  it('names the node type of a shape-mapping reference whose type id contains a dot', () => {
    const protocol = protocolWith({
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
    });

    const properties = entityPropertiesOf(
      protocol,
      {
        entity: 'node',
        type: 'person.v2',
      },
      enIntl,
    );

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

  const protocol = protocolWith({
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
  });

  const usageOf = (subject: EntityRef, variableId: string) =>
    entityPropertiesOf(protocol, subject, enIntl)?.variables[
      variableId
    ]?.usage?.map(({ label }) => label);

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
    const countingCodebook: Codebook = {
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
      codebook: countingCodebook,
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
        countingCodebook,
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

describe('entityWithUsageOf()', () => {
  const PERSON = testTypeId('person');
  const PLACE = testTypeId('place');
  const WORKS_AT = testTypeId('works at');
  const protocol = protocolWith({
    codebook: {
      node: {
        [PERSON]: withDefaultNodeLabel({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
        }),
      },
      edge: {
        [WORKS_AT]: {
          name: 'Works at',
          color: 'edge-color-seq-1',
          endpointRules: [{ sourceType: PERSON, targetType: PERSON }],
        },
      },
    },
    stages: [],
  });

  it('says where a type is used', () => {
    expect(entityWithUsageOf(protocol, PERSON, enIntl)).toEqual({
      inUse: true,
      usage: [{ label: 'Used in the allowed connections of “Works at”' }],
    });
  });

  it('says that a type that nothing names is not used', () => {
    expect(entityWithUsageOf(protocol, PLACE, enIntl)).toEqual({
      inUse: false,
      usage: [],
    });
  });
});

// A function that a filter compares can read what belongs to any type, so a
// stage of one type can use another type that it does not name.
describe('entityWithUsageOf() for a type that is not named', () => {
  const PERSON = testTypeId('person');
  const COLLEAGUE = testTypeId('colleague');
  const KNOWS = testTypeId('knows');
  const DEPARTMENT = testVariableId('department');
  const DURATION = testVariableId('duration');
  const READER = testId('reader');
  const FUNCTION = testId('function');

  const types = {
    node: {
      [PERSON]: nodeTypeFixture({ name: 'Person' }),
      [COLLEAGUE]: {
        ...nodeTypeFixture({
          name: 'Colleague',
          variables: { [DEPARTMENT]: { name: 'department', type: 'text' } },
        }),
        label: { en: `{${attributeName('node', DEPARTMENT)}}` },
      },
    },
    edge: {
      [KNOWS]: {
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
    },
  };

  it.each([
    [
      'node',
      COLLEAGUE,
      {
        function: 'firstLetters',
        from: { value: attributeName('node', DEPARTMENT) },
        count: { number: 1 },
      },
    ],
    [
      'edge',
      KNOWS,
      {
        function: 'add',
        values: [{ value: attributeName('edge', DURATION) }, { number: 1 }],
      },
    ],
  ])(
    'names the stage whose filter compares a function of an attribute of the %s type',
    (_entity, type, use) => {
      const stage = {
        id: READER,
        type: 'Sociogram',
        label: 'Reader',
        subject: { entity: 'node', types: [PERSON] },
        functions: { [FUNCTION]: use },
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
      };
      expect(
        entityWithUsageOf(
          protocolWith({ codebook: types, stages: [stage] }),
          type,
          enIntl,
        ),
      ).toMatchObject({
        inUse: true,
        usage: [{ id: READER, label: 'Reader' }],
      });
    },
  );

  it.each([
    ['Label', COLLEAGUE],
    ['dynamic attribute', KNOWS],
  ])(
    'says that a type is not used when only its own %s reads its attributes',
    (_reader, type) => {
      expect(
        entityWithUsageOf(
          protocolWith({ codebook: types, stages: [] }),
          type,
          enIntl,
        ),
      ).toEqual({ inUse: false, usage: [] });
    },
  );
});

describe('layoutsWithUsageOf()', () => {
  it('names the stages and the node types of each layout of the development protocol', () => {
    const protocol = CurrentProtocolSchema.parse(development);
    const stages = new Map<string, string>(
      protocol.stages.map(({ id, label }) => [id, label] as const),
    );
    const layouts = layoutsWithUsageOf(protocol, enIntl);

    expect(layouts.map(({ id }) => id)).toEqual(
      Object.keys(protocol.codebook.layouts ?? {}),
    );
    const uses = layouts.flatMap(({ setBy, readBy, namedByRules }) => [
      ...setBy,
      ...readBy,
      ...namedByRules,
    ]);
    expect(uses.length).toBeGreaterThan(0);
    for (const { id, label } of uses) expect(stages.get(id ?? '')).toBe(label);
    const typeNames = Object.values(protocol.codebook.node ?? {}).map(
      ({ name }) => name,
    );
    for (const { name } of layouts.flatMap(({ nodeTypes }) => nodeTypes)) {
      expect(typeNames).toContain(name);
    }
  });
});
