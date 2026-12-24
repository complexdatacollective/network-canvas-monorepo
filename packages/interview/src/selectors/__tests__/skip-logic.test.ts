import { describe, expect, it } from 'vitest';

import {
  type StageSubject,
  asEntityAttributeReference,
  dynamicValueNameFor,
  type Filter,
  type Functions,
  type SkipLogic,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import {
  buildStageAvailabilityMap,
  getLastAvailableAuthoredStageIndex,
  type RoutableProtocol,
  resolveArrivalStep,
} from '../skip-logic';

const PERSON = testTypeId('person');
const FRIEND = testTypeId('friend');
const CLOSE = testVariableId('close');
const WORK = testVariableId('work');
const AGE = testVariableId('age');

const network: NcNetwork = {
  ego: {
    [entityPrimaryKeyProperty]: 'ego',
    [entityAttributesProperty]: {},
  },
  nodes: [],
  edges: [],
};

const alwaysSkipped = (destination?: SkipLogic['destination']): SkipLogic => ({
  action: 'SKIP',
  filter: { join: 'AND', rules: [] },
  ...(destination ? { destination } : {}),
});

const stage = (id: string, skipLogic?: SkipLogic) => ({
  id,
  ...(skipLogic ? { skipLogic } : {}),
});

const finishStage = () => ({ id: 'finish', type: 'FinishSession' });

const availabilityOf = (
  stages: RoutableProtocol['stages'],
  on: NcNetwork,
  codebook: RoutableProtocol['codebook'] = {},
  today = '2026-12-24',
) => buildStageAvailabilityMap({ stages, codebook }, on, today);

const lastAvailableOf = (stages: RoutableProtocol['stages'], on: NcNetwork) =>
  getLastAvailableAuthoredStageIndex(
    { stages, codebook: {} },
    on,
    '2026-12-24',
  );

// A census asks its prompts about this edge type. A Dyad or Tie Strength
// census reads the prompt's node types, and a One-to-Many census reads its
// focal and listed node types.
const censusPromptsFor = (types: readonly string[]) => [
  {
    id: 'census-prompt',
    createEdge: FRIEND,
    nodeTypes: types,
    focalTypes: types,
    listedTypes: types,
  },
];

describe('buildStageAvailabilityMap', () => {
  it('does not activate a destination while its owning stage remains visible', () => {
    const destination = { type: 'stage' as const, stageId: 's3' };
    const availability = availabilityOf(
      [
        stage('s0'),
        stage('s1', {
          action: 'SHOW',
          filter: { join: 'AND', rules: [] },
          destination,
        }),
        stage('s2'),
        stage('s3'),
        finishStage(),
      ],
      network,
    );

    expect(availability).toEqual({
      0: { kind: 'available' },
      1: { kind: 'available' },
      2: { kind: 'available' },
      3: { kind: 'available' },
      4: { kind: 'available' },
    });
  });

  it('preserves legacy one-screen skip behavior without a destination', () => {
    const availability = availabilityOf(
      [stage('s0'), stage('s1', alwaysSkipped()), stage('s2'), finishStage()],
      network,
    );

    expect(availability).toEqual({
      0: { kind: 'available' },
      1: { kind: 'local-skip' },
      2: { kind: 'available' },
      3: { kind: 'available' },
    });
  });

  it('marks the screens before a stage destination as bypassed', () => {
    const destination = { type: 'stage' as const, stageId: 's4' };
    const availability = availabilityOf(
      [
        stage('s0'),
        stage('s1', alwaysSkipped(destination)),
        stage('s2'),
        stage('s3'),
        stage('s4'),
        finishStage(),
      ],
      network,
    );

    expect(availability[1]).toEqual({
      kind: 'local-skip',
      destination,
    });
    expect(availability[2]).toEqual({
      kind: 'bypassed',
      by: { stageId: 's1', stageIndex: 1, destination },
    });
    expect(availability[3]).toEqual(availability[2]);
    expect(availability[4]).toEqual({ kind: 'available' });
  });

  it('maps a finish destination to the finish stage', () => {
    const destination = { type: 'finish' as const };
    const availability = availabilityOf(
      [
        stage('s0', alwaysSkipped(destination)),
        stage('s1'),
        stage('s2'),
        finishStage(),
      ],
      network,
    );

    expect(availability[0]).toEqual({
      kind: 'local-skip',
      destination,
    });
    expect(availability[1]?.kind).toBe('bypassed');
    expect(availability[2]?.kind).toBe('bypassed');
    expect(availability[3]).toEqual({ kind: 'available' });
  });

  it('does not activate skip rules on screens bypassed by an earlier jump', () => {
    const firstDestination = { type: 'stage' as const, stageId: 's3' };
    const availability = availabilityOf(
      [
        stage('s0', alwaysSkipped(firstDestination)),
        stage('s1', alwaysSkipped({ type: 'finish' })),
        stage('s2'),
        stage('s3'),
        finishStage(),
      ],
      network,
    );

    expect(availability[1]).toEqual({
      kind: 'bypassed',
      by: {
        stageId: 's0',
        stageIndex: 0,
        destination: firstDestination,
      },
    });
    expect(availability[3]).toEqual({ kind: 'available' });
  });

  it('evaluates a hidden destination and continues along its route', () => {
    const firstDestination = { type: 'stage' as const, stageId: 's2' };
    const chainedDestination = { type: 'stage' as const, stageId: 's4' };
    const availability = availabilityOf(
      [
        stage('s0', alwaysSkipped(firstDestination)),
        stage('s1'),
        stage('s2', alwaysSkipped(chainedDestination)),
        stage('s3'),
        stage('s4'),
        finishStage(),
      ],
      network,
    );

    expect(availability[1]?.kind).toBe('bypassed');
    expect(availability[2]).toEqual({
      kind: 'local-skip',
      destination: chainedDestination,
    });
    expect(availability[3]).toEqual({
      kind: 'bypassed',
      by: {
        stageId: 's2',
        stageIndex: 2,
        destination: chainedDestination,
      },
    });
    expect(availability[4]).toEqual({ kind: 'available' });
  });

  it('ignores invalid non-forward destinations defensively', () => {
    const availability = availabilityOf(
      [
        stage('s0'),
        stage('s1', alwaysSkipped({ type: 'stage', stageId: 'missing-stage' })),
        finishStage(),
      ],
      network,
    );

    expect(availability[1]?.kind).toBe('local-skip');
    expect(availability[2]).toEqual({ kind: 'available' });
  });

  it('a skip logic rule naming a layout still counts nodes by stored position', () => {
    const showWhenPlaced: SkipLogic = {
      action: 'SHOW',
      filter: {
        join: 'AND',
        rules: [
          {
            id: testId('placed-rule'),
            type: 'node',
            options: {
              type: PERSON,
              attribute: asEntityAttributeReference(CLOSE),
              operator: 'EXISTS',
            },
          },
        ],
      },
    };
    const stages = [stage('s0'), stage('s1', showWhenPlaced), finishStage()];
    const person = (
      attributes: NcNetwork['nodes'][number][typeof entityAttributesProperty],
    ) => ({
      [entityPrimaryKeyProperty]: 'a',
      type: PERSON,
      [entityAttributesProperty]: attributes,
    });

    expect(
      availabilityOf(stages, {
        ...network,
        nodes: [person({ [CLOSE]: { x: 0.25, y: 0.75 } })],
      })[1],
    ).toEqual({ kind: 'available' });
    expect(
      availabilityOf(stages, {
        ...network,
        nodes: [person({})],
      })[1]?.kind,
    ).toBe('local-skip');
  });

  describe('stages with nothing to ask about', () => {
    const node = (id: string, type = PERSON, attributes = {}) => ({
      [entityPrimaryKeyProperty]: id,
      type,
      [entityAttributesProperty]: attributes,
    });
    const edge = (id: string, from: string, to: string, type = FRIEND) => ({
      [entityPrimaryKeyProperty]: id,
      type,
      from,
      to,
      [entityAttributesProperty]: {},
    });
    const withEntities = (
      nodes: NcNetwork['nodes'],
      edges: NcNetwork['edges'] = [],
    ): NcNetwork => ({ ...network, nodes, edges });
    const personSubject: StageSubject = { entity: 'node', types: [PERSON] };
    const nodeStage = (id: string, type: string) => ({
      id,
      type,
      subject: personSubject,
      prompts: censusPromptsFor([PERSON]),
    });
    const friendSubject: StageSubject = { entity: 'edge', type: FRIEND };
    const edgeForm = (id: string) => ({
      id,
      type: 'AlterEdgeForm',
      subject: friendSubject,
    });
    const kinds = (
      stages: RoutableProtocol['stages'],
      on: NcNetwork,
      codebook: RoutableProtocol['codebook'] = {},
    ) =>
      Object.values(availabilityOf(stages, on, codebook)).map(
        (availability) => availability.kind,
      );

    it('takes a form with no one to ask about off the route', () => {
      const stages = [
        stage('s0'),
        nodeStage('form', 'AlterForm'),
        edgeForm('edge-form'),
        finishStage(),
      ];

      expect(kinds(stages, network)).toEqual([
        'available',
        'empty',
        'empty',
        'available',
      ]);
      expect(
        kinds(
          stages,
          withEntities([node('a'), node('b')], [edge('e', 'a', 'b')]),
        ),
      ).toEqual(['available', 'available', 'available', 'available']);
    });

    it('a single-type stage with no nodes of its type is skipped', () => {
      const PET = testTypeId('pet');
      const stages = [nodeStage('form', 'AlterForm'), finishStage()];

      expect(
        kinds(stages, withEntities([node('rex', PET), node('tom', PET)])),
      ).toEqual(['empty', 'available']);
      expect(
        kinds(stages, withEntities([node('rex', PET), node('alex')])),
      ).toEqual(['available', 'available']);
    });

    describe('a stage listing several node types', () => {
      const PET = testTypeId('pet');
      const peopleAndPets: StageSubject = {
        entity: 'node',
        types: [PERSON, PET],
      };
      const severalTypeStage = (id: string, type: string) => ({
        id,
        type,
        subject: peopleAndPets,
        prompts: censusPromptsFor([PERSON, PET]),
      });

      it('keeps a form whose only nodes are of its second type', () => {
        const stages = [severalTypeStage('form', 'AlterForm'), finishStage()];

        expect(kinds(stages, withEntities([node('rex', PET)]))).toEqual([
          'available',
          'available',
        ]);
        expect(
          kinds(stages, withEntities([node('home', testTypeId('place'))])),
        ).toEqual(['empty', 'available']);
      });

      it('counts nodes of every listed type towards a census pair', () => {
        const stages = [severalTypeStage('dyads', 'DyadCensus'), finishStage()];

        expect(
          kinds(stages, withEntities([node('alex'), node('rex', PET)])),
        ).toEqual(['available', 'available']);
        expect(kinds(stages, withEntities([node('rex', PET)]))).toEqual([
          'empty',
          'available',
        ]);
      });

      it('keeps a Sociogram whose only node is of its second type', () => {
        const stages = [severalTypeStage('map', 'Sociogram'), finishStage()];

        expect(kinds(stages, withEntities([node('rex', PET)]))).toEqual([
          'available',
          'available',
        ]);
        expect(
          kinds(stages, withEntities([node('home', testTypeId('place'))])),
        ).toEqual(['empty', 'available']);
      });

      it('shows a Narrative whose only placed node is of its second type', () => {
        const stages = [
          {
            ...severalTypeStage('story', 'Narrative'),
            presets: [{ layout: CLOSE }],
          },
          finishStage(),
        ];

        expect(
          kinds(
            stages,
            withEntities([
              node('alex'),
              node('rex', PET, { [CLOSE]: { x: 0.5, y: 0.5 } }),
            ]),
          ),
        ).toEqual(['available', 'available']);
      });

      it('a census whose rules allow no pair is skipped', () => {
        const ownsPet = {
          edge: {
            [FRIEND]: {
              directed: true as const,
              endpointRules: [{ sourceType: PERSON, targetType: PET }],
            },
          },
        };
        const stages = [
          severalTypeStage('dyads', 'DyadCensus'),
          severalTypeStage('strength', 'TieStrengthCensus'),
          severalTypeStage('focal', 'OneToManyDyadCensus'),
          finishStage(),
        ];

        expect(
          kinds(stages, withEntities([node('alex'), node('sam')]), ownsPet),
        ).toEqual(['empty', 'empty', 'empty', 'available']);
        expect(
          kinds(
            stages,
            withEntities([node('rex', PET), node('alex')]),
            ownsPet,
          ),
        ).toEqual(['available', 'available', 'available', 'available']);
      });

      it('takes a One-to-Many census off the route while no node of its focal types has somebody to be asked about', () => {
        const stages = [
          {
            ...severalTypeStage('focal', 'OneToManyDyadCensus'),
            prompts: [
              {
                id: 'pets',
                createEdge: FRIEND,
                focalTypes: [PET],
                listedTypes: [PERSON, PET],
              },
            ],
          },
          finishStage(),
        ];

        // Two people could be asked about each other, but no pet is focal.
        expect(
          kinds(stages, withEntities([node('alex'), node('sam')])),
        ).toEqual(['empty', 'available']);
        expect(
          kinds(stages, withEntities([node('alex'), node('rex', PET)])),
        ).toEqual(['available', 'available']);
      });

      it('takes a One-to-Many census off the route while no node of its listed types can be asked about', () => {
        const stages = [
          {
            ...severalTypeStage('focal', 'OneToManyDyadCensus'),
            prompts: [
              {
                id: 'pets',
                createEdge: FRIEND,
                focalTypes: [PERSON],
                listedTypes: [PET],
              },
            ],
          },
          finishStage(),
        ];

        // Two people could be asked about each other, but only pets are listed.
        expect(
          kinds(stages, withEntities([node('alex'), node('sam')])),
        ).toEqual(['empty', 'available']);
        expect(
          kinds(stages, withEntities([node('alex'), node('rex', PET)])),
        ).toEqual(['available', 'available']);
      });

      it.each(['first', 'second'] as const)(
        'keeps a census whose %s prompt has no pair while its other prompt has one',
        (emptyPosition) => {
          const OWNS = testTypeId('owns');
          const rules = {
            edge: {
              [OWNS]: {
                directed: true as const,
                endpointRules: [{ sourceType: PERSON, targetType: PET }],
              },
              [FRIEND]: {},
            },
          };
          const types = [PERSON, PET];
          const empty = {
            id: 'owns-prompt',
            createEdge: OWNS,
            nodeTypes: types,
            focalTypes: types,
            listedTypes: types,
          };
          const withPairs = {
            id: 'friend-prompt',
            createEdge: FRIEND,
            nodeTypes: types,
            focalTypes: types,
            listedTypes: types,
          };
          const prompts =
            emptyPosition === 'first' ? [empty, withPairs] : [withPairs, empty];
          const twoPromptStage = (id: string, type: string) => ({
            ...severalTypeStage(id, type),
            prompts,
          });
          const stages = [
            twoPromptStage('dyads', 'DyadCensus'),
            twoPromptStage('strength', 'TieStrengthCensus'),
            twoPromptStage('focal', 'OneToManyDyadCensus'),
            finishStage(),
          ];

          // Only people: no one owns a pet, but two people can be friends.
          expect(
            kinds(stages, withEntities([node('alex'), node('sam')]), rules),
          ).toEqual(['available', 'available', 'available', 'available']);
        },
      );

      it.each(['DyadCensus', 'TieStrengthCensus'] as const)(
        "asks each %s prompt only about the nodes of the prompt's own node types",
        (type) => {
          const prompt = (id: string, nodeTypes: string[]) => ({
            id,
            createEdge: FRIEND,
            nodeTypes,
          });
          const stages = [
            {
              id: 'census',
              type,
              prompts: [prompt('people', [PERSON]), prompt('pets', [PET])],
            },
            finishStage(),
          ];

          // One person and one pet: neither prompt has a pair.
          expect(
            kinds(stages, withEntities([node('alex'), node('rex', PET)])),
          ).toEqual(['empty', 'available']);
          expect(
            kinds(
              stages,
              withEntities([node('alex'), node('rex', PET), node('tom', PET)]),
            ),
          ).toEqual(['available', 'available']);
        },
      );
    });

    it('takes a census off the route until there is a pair to ask about', () => {
      const stages = [
        nodeStage('dyads', 'DyadCensus'),
        nodeStage('strength', 'TieStrengthCensus'),
        finishStage(),
      ];

      expect(kinds(stages, withEntities([node('a')]))).toEqual([
        'empty',
        'empty',
        'available',
      ]);
      expect(kinds(stages, withEntities([node('a'), node('b')]))).toEqual([
        'available',
        'available',
        'available',
      ]);
    });

    it.each([
      ['CategoricalBin', 1],
      ['OrdinalBin', 1],
      ['Geospatial', 1],
      ['Sociogram', 1],
      ['OneToManyDyadCensus', 2],
    ] as const)(
      'takes a %s off the route until it shows %i people',
      (type, needed) => {
        const stages = [nodeStage('stage', type), finishStage()];
        const people = [node('a'), node('b')].slice(0, needed);

        expect(kinds(stages, withEntities(people.slice(1)))).toEqual([
          'empty',
          'available',
        ]);
        expect(kinds(stages, withEntities(people))).toEqual([
          'available',
          'available',
        ]);
      },
    );

    it('takes a Narrative off the route until someone is placed in one of its layouts', () => {
      const stages = [
        {
          ...nodeStage('story', 'Narrative'),
          presets: [{ layout: CLOSE }, { layout: WORK }],
        },
        finishStage(),
      ];

      expect(
        kinds(
          stages,
          withEntities([node('a'), node('b', PERSON, { [CLOSE]: null })]),
        ),
      ).toEqual(['empty', 'available']);
      expect(
        kinds(
          stages,
          withEntities([node('a', PERSON, { [WORK]: { x: 0.5, y: 0.5 } })]),
        ),
      ).toEqual(['available', 'available']);
    });

    it('takes a Narrative off the route when the only placed node is of a type it does not list', () => {
      const stages = [
        {
          ...nodeStage('story', 'Narrative'),
          presets: [{ layout: CLOSE }],
        },
        finishStage(),
      ];

      expect(
        kinds(
          stages,
          withEntities([
            node('a'),
            node('rex', testTypeId('pet'), { [CLOSE]: { x: 0.5, y: 0.5 } }),
          ]),
        ),
      ).toEqual(['empty', 'available']);
    });

    it('takes a Narrative off the route when every preset’s own filter leaves no one placed in its layout', () => {
      const onlyAged = (age: number): Filter => ({
        rules: [
          {
            id: testId(`aged-${age}`),
            type: 'node' as const,
            options: {
              type: PERSON,
              attribute: asEntityAttributeReference(AGE),
              operator: 'EXACTLY' as const,
              value: age,
            },
          },
        ],
      });
      const placed = { x: 0.5, y: 0.5 };
      const stages = [
        {
          ...nodeStage('story', 'Narrative'),
          presets: [
            { layout: CLOSE, filter: onlyAged(30) },
            { layout: WORK, filter: onlyAged(40) },
          ],
        },
        finishStage(),
      ];

      // Each person is placed in a layout, but in the one whose filter
      // leaves them out.
      expect(
        kinds(
          stages,
          withEntities([
            node('a', PERSON, { [AGE]: 40, [CLOSE]: placed }),
            node('b', PERSON, { [AGE]: 30, [WORK]: placed }),
          ]),
        ),
      ).toEqual(['empty', 'available']);
      // One preset's filter leaves someone its layout places.
      expect(
        kinds(
          stages,
          withEntities([
            node('a', PERSON, { [AGE]: 40, [CLOSE]: placed }),
            node('b', PERSON, { [AGE]: 40, [WORK]: placed }),
          ]),
        ),
      ).toEqual(['available', 'available']);
    });

    it('keeps a Narrative the participant can draw on when it shows no one', () => {
      expect(
        kinds(
          [
            {
              ...nodeStage('story', 'Narrative'),
              behaviours: { freeDraw: true },
            },
            finishStage(),
          ],
          network,
        ),
      ).toEqual(['available', 'available']);
    });

    it.each([
      'NameGenerator',
      'NameGeneratorQuickAdd',
      'NameGeneratorRoster',
      'NetworkComposer',
    ])('keeps a %s, which adds people, when there is no one yet', (type) => {
      expect(kinds([nodeStage('stage', type), finishStage()], network)).toEqual(
        ['available', 'available'],
      );
    });

    it('counts only the subjects the stage shows', () => {
      const stages = [
        {
          ...nodeStage('form', 'AlterForm'),
          filter: {
            join: 'AND',
            rules: [
              {
                id: testId('close'),
                type: 'node',
                options: {
                  type: PERSON,
                  attribute: asEntityAttributeReference(CLOSE),
                  operator: 'EXACTLY',
                  value: true,
                },
              },
            ],
          } satisfies Filter,
        },
        finishStage(),
      ];

      expect(
        kinds(
          stages,
          withEntities([
            node('a', PERSON, { [CLOSE]: false }),
            node('p', 'pet'),
          ]),
        ),
      ).toEqual(['empty', 'available']);
      expect(
        kinds(stages, withEntities([node('a', PERSON, { [CLOSE]: true })])),
      ).toEqual(['available', 'available']);
    });

    it('leaves a stage its own skip logic hides as a local skip', () => {
      expect(
        kinds(
          [{ ...nodeStage('form', 'AlterForm'), skipLogic: alwaysSkipped() }],
          network,
        ),
      ).toEqual(['local-skip']);
    });
  });
});

describe('getLastAvailableAuthoredStageIndex', () => {
  it('returns the final authored stage on a route without skips', () => {
    expect(
      lastAvailableOf(
        [stage('s0'), stage('s1'), stage('s2'), finishStage()],
        network,
      ),
    ).toBe(2);
  });

  it('returns the last active stage before a targeted jump to finish', () => {
    expect(
      lastAvailableOf(
        [
          stage('s0'),
          stage('s1', alwaysSkipped({ type: 'finish' })),
          stage('s2'),
          stage('s3'),
          finishStage(),
        ],
        network,
      ),
    ).toBe(0);
  });

  it('returns undefined when the active route has no authored stage', () => {
    expect(
      lastAvailableOf(
        [
          stage('s0', alwaysSkipped({ type: 'finish' })),
          stage('s1'),
          stage('s2'),
          finishStage(),
        ],
        network,
      ),
    ).toBeUndefined();
  });
});

describe('what skip logic compares', () => {
  const PLACE = testTypeId('place');
  const PEOPLE = testId('function people');
  const PLACES = testId('function places');
  const EVERYONE = testId('function everyone');
  const SIZE = testId('dynamic size');
  const YEARS = testId('function years');
  const BORN = testVariableId('born');
  const nodes = (people: number, places: number): NcNetwork => ({
    ...network,
    nodes: [...Array(people + places).keys()].map((index) => ({
      [entityPrimaryKeyProperty]: `${index}`,
      type: index < people ? PERSON : PLACE,
      [entityAttributesProperty]: {},
    })),
  });
  const COUNTS: Functions = {
    [PEOPLE]: { function: 'numberOfNodes', nodeType: PERSON },
    [PLACES]: { function: 'numberOfNodes', nodeType: PLACE },
    [EVERYONE]: {
      function: 'add',
      values: [
        { value: dynamicValueNameFor({ kind: 'function', id: PEOPLE }) },
        { value: dynamicValueNameFor({ kind: 'function', id: PLACES }) },
      ],
    },
  };

  it('reads a dynamic attribute of the interview: the number of people and places together', () => {
    const codebook: RoutableProtocol['codebook'] = {
      interview: {
        functions: COUNTS,
        dynamicAttributes: {
          [SIZE]: {
            name: 'network_size',
            type: 'number',
            value: {
              value: dynamicValueNameFor({ kind: 'function', id: EVERYONE }),
            },
          },
        },
      },
    };
    const stages = [
      stage('s0'),
      stage('s1', {
        action: 'SKIP',
        filter: {
          rules: [
            {
              type: 'interview',
              id: testId('rule size'),
              options: { attribute: SIZE, operator: 'GREATER_THAN', value: 3 },
            },
          ],
        },
      }),
      finishStage(),
    ];
    expect(availabilityOf(stages, nodes(2, 1), codebook)[1]?.kind).toBe(
      'available',
    );
    expect(availabilityOf(stages, nodes(2, 2), codebook)[1]?.kind).toBe(
      'local-skip',
    );
  });

  it('reads a function that the stage gives its own skip logic', () => {
    const stages = [
      {
        ...stage('s0', {
          action: 'SKIP',
          filter: {
            rules: [
              {
                type: 'function',
                id: testId('rule everyone'),
                options: {
                  function: EVERYONE,
                  operator: 'GREATER_THAN',
                  value: 3,
                },
              },
            ],
          },
        }),
        functions: COUNTS,
      },
      finishStage(),
    ];
    expect(availabilityOf(stages, nodes(2, 1))[0]?.kind).toBe('available');
    expect(availabilityOf(stages, nodes(2, 2))[0]?.kind).toBe('local-skip');
  });

  it('counts the years since an answer to the date it is given', () => {
    const stages = [
      {
        ...stage('s0', {
          action: 'SKIP',
          filter: {
            rules: [
              {
                type: 'function',
                id: testId('rule years'),
                options: {
                  function: YEARS,
                  operator: 'LESS_THAN',
                  value: 18,
                },
              },
            ],
          },
        }),
        functions: {
          [YEARS]: {
            function: 'yearsSince',
            date: {
              value: dynamicValueNameFor({
                kind: 'attribute',
                role: 'ego',
                variableId: BORN,
              }),
            },
          },
        } satisfies Functions,
      },
      finishStage(),
    ];
    const codebook = {
      ego: { variables: { [BORN]: { name: 'born', type: 'datetime' } } },
    } as const;
    const answered: NcNetwork = {
      ...network,
      ego: {
        ...network.ego,
        [entityAttributesProperty]: { [BORN]: '2008-12-25' },
      },
    };
    const on = (today: string) =>
      availabilityOf(stages, answered, codebook, today)[0]?.kind;
    expect(on('2026-12-24')).toBe('local-skip');
    expect(on('2026-12-25')).toBe('available');
  });
});

describe('resolveArrivalStep', () => {
  it('stays at a step on the route', () => {
    expect(
      resolveArrivalStep({
        step: 2,
        navigation: {
          currentAvailability: { kind: 'available' },
          isCurrentStepValid: true,
          previousValidStageIndex: 1,
          nextValidStageIndex: 3,
        },
      }),
    ).toBe(2);
  });

  it('advances when the entry screen is unavailable and there is no earlier available screen', () => {
    expect(
      resolveArrivalStep({
        step: 0,
        navigation: {
          currentAvailability: { kind: 'local-skip' },
          isCurrentStepValid: false,
          previousValidStageIndex: 0,
          nextValidStageIndex: 1,
        },
      }),
    ).toBe(1);
  });

  it('returns to the earlier available screen when one exists', () => {
    expect(
      resolveArrivalStep({
        step: 3,
        navigation: {
          currentAvailability: { kind: 'local-skip' },
          isCurrentStepValid: false,
          previousValidStageIndex: 1,
          nextValidStageIndex: 4,
        },
      }),
    ).toBe(1);
  });

  it('follows a local skip destination forward when an earlier stage exists', () => {
    expect(
      resolveArrivalStep({
        step: 1,
        navigation: {
          currentAvailability: {
            kind: 'local-skip',
            destination: { type: 'finish' },
          },
          isCurrentStepValid: false,
          previousValidStageIndex: 0,
          nextValidStageIndex: 4,
        },
      }),
    ).toBe(4);
  });

  it('follows the active route forward from a bypassed stage', () => {
    expect(
      resolveArrivalStep({
        step: 2,
        navigation: {
          currentAvailability: {
            kind: 'bypassed',
            by: {
              stageId: 's1',
              stageIndex: 1,
              destination: { type: 'stage', stageId: 's4' },
            },
          },
          isCurrentStepValid: false,
          previousValidStageIndex: 0,
          nextValidStageIndex: 4,
        },
      }),
    ).toBe(4);
  });

  it('moves forward from a stage with nothing to ask about', () => {
    expect(
      resolveArrivalStep({
        step: 2,
        navigation: {
          currentAvailability: { kind: 'empty' },
          isCurrentStepValid: false,
          previousValidStageIndex: 0,
          nextValidStageIndex: 3,
        },
      }),
    ).toBe(3);
  });

  it('stays, rather than reach the end that may not be entered', () => {
    const navigation = {
      currentAvailability: {
        kind: 'local-skip',
        destination: { type: 'finish' },
      },
      isCurrentStepValid: false,
      previousValidStageIndex: 0,
      nextValidStageIndex: 4,
    } as const;
    expect(resolveArrivalStep({ step: 1, navigation, end: 4 })).toBe(1);
    expect(resolveArrivalStep({ step: 1, navigation, end: 5 })).toBe(4);
  });
});
