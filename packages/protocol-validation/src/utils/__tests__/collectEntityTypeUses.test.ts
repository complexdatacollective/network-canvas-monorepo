import { describe, expect, it } from 'vitest';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds.ts';
import {
  KNOWS,
  PERSON,
  problemsOf,
  protocolWithDefinitions,
  sumOf,
} from '../../schemas/9/__tests__/codebookFixtures.ts';
import { attributeName, dynamicAttributeName } from '../../testing/fixtures.ts';
import {
  collectEntityAttributeReferences,
  collectEntityTypeReferences,
  collectEntityTypeUses,
  entityTypeWithAttributes,
} from '../collectEntityAttributeReferences.ts';
import { createBaseProtocol, localized } from '../test-utils.ts';

const COLLEAGUE = testTypeId('colleague');
const DEPARTMENT = testVariableId('department');
const DURATION = testVariableId('duration');
const YEARS = testId('years');
const UNIT = testId('unit');
const FUNCTION = testId('function');

/** What a function reads that belongs to a type the stage does not name. */
const READS = [
  {
    what: 'an attribute of an edge type',
    owner: { entity: 'edge', typeId: KNOWS },
    use: sumOf(attributeName('edge', DURATION)),
    compared: { operator: 'GREATER_THAN', value: 3 },
  },
  {
    what: 'a dynamic attribute of an edge type',
    owner: { entity: 'edge', typeId: KNOWS },
    use: sumOf(dynamicAttributeName('edge', YEARS)),
    compared: { operator: 'GREATER_THAN', value: 3 },
  },
  {
    what: 'an attribute of another node type',
    owner: { entity: 'node', typeId: COLLEAGUE },
    use: {
      function: 'firstLetters',
      from: { value: attributeName('node', DEPARTMENT) },
      count: { number: 1 },
    },
    compared: { operator: 'EXACTLY', value: 'A' },
  },
  {
    what: 'a dynamic attribute of another node type',
    owner: { entity: 'node', typeId: COLLEAGUE },
    use: {
      function: 'firstLetters',
      from: {
        value: dynamicAttributeName('node', UNIT),
      },
      count: { number: 1 },
    },
    compared: { operator: 'EXACTLY', value: 'A' },
  },
] as const;

type Read = (typeof READS)[number];

const filterOf = ({ compared }: Read) => ({
  rules: [
    {
      type: 'function',
      id: testId('rule'),
      options: { function: FUNCTION, ...compared },
    },
  ],
});

const [nameGenerator] = createBaseProtocol().stages;

/** A stage of Person with each kind of filter that can compare a function. */
const SITES: Readonly<Record<string, (read: Read) => Record<string, unknown>>> =
  {
    'a stage filter': (read) => ({
      id: testId('sociogram'),
      type: 'Sociogram',
      label: 'Map',
      subject: { entity: 'node', types: ['person'] },
      layout: 'layoutPosition',
      background: { concentricCircles: 4 },
      prompts: [{ id: testId('prompt'), text: localized('Place them') }],
      filter: filterOf(read),
    }),
    'a side panel filter': (read) => ({
      ...nameGenerator,
      panels: [
        {
          id: testId('panel'),
          title: localized('People you named'),
          dataSource: 'existing',
          filter: filterOf(read),
        },
      ],
    }),
    'a preset filter': (read) => ({
      id: testId('narrative'),
      type: 'Narrative',
      label: 'Story',
      subject: { entity: 'node', types: ['person'] },
      background: { concentricCircles: 4 },
      presets: [
        {
          id: testId('preset'),
          label: localized('Everyone'),
          layout: 'layoutPosition',
          filter: filterOf(read),
        },
      ],
    }),
  };

const protocolReading = (site: string, read: Read) => {
  const protocol = protocolWithDefinitions({
    knows: {
      dynamicAttributes: {
        [YEARS]: {
          name: 'Years',
          type: 'number',
          value: { value: attributeName('edge', DURATION) },
        },
      },
    },
    stages: [{ ...SITES[site]?.(read), functions: { [FUNCTION]: read.use } }],
  });
  const types: Record<string, object | undefined> = protocol.codebook.node;
  types[COLLEAGUE] = {
    ...types[COLLEAGUE],
    dynamicAttributes: {
      [UNIT]: {
        name: 'Unit',
        type: 'text',
        value: { value: attributeName('node', DEPARTMENT) },
      },
    },
  };
  return protocol;
};

const usesOf = (
  protocol: unknown,
  { entity, typeId }: Readonly<{ entity: string; typeId: string }>,
) =>
  collectEntityTypeUses(protocol)
    .filter((use) => use.entity === entity && use.typeId === typeId)
    .map(({ path }) => path.join('.'));

const CASES = Object.keys(SITES).flatMap((site) =>
  // A side panel lists nodes, so its filter reads no edge.
  READS.filter(
    ({ owner }) => site !== 'a side panel filter' || owner.entity === 'node',
  ).map((read) => ({ site, what: read.what, read })),
);

describe('collectEntityTypeUses', () => {
  it.each(CASES)(
    'finds $what that a function in $site reads',
    ({ site, read }) => {
      const protocol = protocolReading(site, read);
      expect(problemsOf(protocol)).toEqual([]);

      expect(usesOf(protocol, read.owner)).toEqual([
        expect.stringMatching(`^stages\\.0\\.functions\\.${FUNCTION}\\.`),
      ]);
      // The stage only reads the type: it does not create or show it.
      expect(
        collectEntityTypeReferences(protocol).filter(
          ({ typeId }) => typeId === read.owner.typeId,
        ),
      ).toEqual([]);
    },
  );

  it.each(CASES)(
    'finds $what in $site after the type has been removed',
    ({ site, read }) => {
      const { entity, typeId } = read.owner;
      const protocol = protocolReading(site, read);
      const types: Record<string, unknown> = protocol.codebook[entity];
      const type = entityTypeWithAttributes(entity, typeId, types[typeId]);
      delete types[typeId];
      expect(problemsOf(protocol)).not.toEqual([]);

      expect(
        collectEntityTypeUses(protocol, type)
          .filter((use) => use.typeId === typeId)
          .map(({ path }) => path.slice(0, 4)),
      ).toEqual([['stages', 0, 'functions', FUNCTION]]);
      // Without the type, nothing says whose attribute the function read.
      expect(usesOf(protocol, read.owner)).toEqual([]);
    },
  );

  // A stage that only counts the edges of a type is found, so the type cannot
  // be deleted, which would leave a count of the edges of every type.
  it('finds an edge type that only Number of edges names', () => {
    const FRIENDS = testId('friends');
    const EVERY = testId('every edge');
    const counting = {
      [FRIENDS]: { function: 'numberOfEdges', about: 'node', edgeType: KNOWS },
      [EVERY]: { function: 'numberOfEdges', about: 'node' },
    };
    const protocol = protocolWithDefinitions({
      person: { functions: counting },
      stages: [{ ...nameGenerator, functions: counting }],
    });
    expect(problemsOf(protocol)).toEqual([]);
    expect(usesOf(protocol, { entity: 'edge', typeId: KNOWS })).toEqual([
      `codebook.node.${PERSON}.functions.${FRIENDS}.edgeType`,
      `stages.0.functions.${FRIENDS}.edgeType`,
    ]);

    const types: Record<string, unknown> = protocol.codebook.edge;
    delete types[KNOWS];
    expect(problemsOf(protocol).map(({ path }) => path)).toEqual(
      expect.arrayContaining([
        `codebook.node.${PERSON}.functions.${FRIENDS}.edgeType`,
        `stages.0.functions.${FRIENDS}.edgeType`,
      ]),
    );
  });

  it('leaves out what a type’s own Label and definitions read', () => {
    const NAME = testVariableId('name');
    const protocol = protocolWithDefinitions({
      person: { label: localized(`{${attributeName('node', NAME)}}`) },
      knows: {
        dynamicAttributes: {
          [YEARS]: {
            name: 'Years',
            type: 'number',
            value: { value: attributeName('edge', DURATION) },
          },
        },
      },
      stages: [],
    });
    expect(
      collectEntityAttributeReferences(protocol).map(
        ({ variableId }) => variableId,
      ),
    ).toEqual(expect.arrayContaining([DURATION, NAME]));

    expect(collectEntityTypeUses(protocol)).toEqual([]);
  });

  it('lists text that reads two attributes of one type once', () => {
    const names = [DURATION, testVariableId('closeness')].map(
      (id) => `{${attributeName('edge', id)}}`,
    );
    const protocol = protocolWithDefinitions({
      stages: [
        {
          ...nameGenerator,
          prompts: [{ id: testId('prompt'), text: localized(names.join(' ')) }],
        },
      ],
    });

    expect(usesOf(protocol, { entity: 'edge', typeId: KNOWS })).toEqual([
      'stages.0.prompts.0.text.en',
    ]);
  });
});

describe('the owner of an attribute that a function in a rule reads', () => {
  const subjectsOf = (protocol: unknown, id: string) =>
    collectEntityAttributeReferences(protocol)
      .filter(
        ({ path, variableId }) => path[0] === 'stages' && variableId === id,
      )
      .map(({ subject }) => subject);

  it.each([
    [READS[0], DURATION, { entity: 'edge', type: KNOWS }],
    [READS[2], DEPARTMENT, { entity: 'node', type: COLLEAGUE }],
  ] as const)(
    'is the type that has it, not the stage’s: $what',
    (read, id, owner) => {
      const protocol = protocolReading('a stage filter', read);
      expect(subjectsOf(protocol, id)).toEqual([owner]);

      const types: Record<string, unknown> = protocol.codebook[owner.entity];
      delete types[owner.type];
      expect(subjectsOf(protocol, id)).toEqual([undefined]);
    },
  );

  it('is the stage’s type where that type has it, even if another has the same id', () => {
    const protocol = protocolReading('a stage filter', READS[2]);
    const { node } = protocol.codebook;
    const types: Record<string, { variables?: unknown } | undefined> = node;
    const variables = types[COLLEAGUE]?.variables;
    types[PERSON] = { ...types[PERSON], variables };
    expect(subjectsOf(protocol, DEPARTMENT)).toEqual([
      { entity: 'node', type: PERSON },
    ]);

    // Of two other types that have it, neither can be told to be the owner.
    types[testTypeId('other')] = { variables };
    types[PERSON] = { ...types[PERSON], variables: {} };
    expect(subjectsOf(protocol, DEPARTMENT)).toEqual([undefined]);
  });

  it('is the stage’s type where there is no codebook to ask', () => {
    const { stages } = protocolReading('a stage filter', READS[2]);
    expect(subjectsOf({ stages }, DEPARTMENT)).toEqual([
      { entity: 'node', type: PERSON },
    ]);
  });
});
