import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type LocalizedString,
  type SkipLogic,
  type SkipLogicDestination,
  type Stage,
  stageSchema,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';
import { validateNetworkAgainstEndpointRules } from '@codaco/protocol-validation/edge-type-rules';
import {
  NcNetworkSchema,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  StageMetadataSchema,
} from '@codaco/shared-consts';

import { generateNetwork } from '../generateNetwork.ts';
import {
  getSingleStageNodeType,
  getStageNodeTypes,
} from '../generateNetwork/subject.ts';
import { ENGLISH_FORMS } from './englishForms.ts';
import { testId } from './testId.ts';

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

const en = (text: string): LocalizedString => ({ 'en-US': text });

type ZodLiteralDef = { _zod: { def: { values: string[] } } };
type ZodOptionShape = { shape: { type: ZodLiteralDef } };

/**
 * Extract all stage type literals from the protocol validation schema
 * at runtime, so this test automatically breaks when new stage types
 * are added to the schema but not handled by generateNetwork.
 */
function getAllStageTypes(): string[] {
  const options = (stageSchema as unknown as { options: ZodOptionShape[] })
    .options;
  return options.map((s) => {
    const value = s.shape.type._zod.def.values[0];
    if (!value) throw new Error('Could not extract stage type from schema');
    return value;
  });
}

/**
 * A codebook whose node types each have the starting Label, as every node
 * type of a protocol has a Label.
 */
function makeCodebook(overrides?: Partial<Codebook>): Codebook {
  const codebook: Codebook = {
    node: {
      'node-type-1': {
        color: 'node-color-seq-1',
        variables: {
          'var-name': {
            name: 'Name',
            type: 'text',
          },
        },
      },
    },
    edge: {
      'edge-type-1': {
        color: 'edge-color-seq-1',
        variables: {},
      },
    },
    ...overrides,
  };
  return {
    ...codebook,
    node: Object.fromEntries(
      Object.entries(codebook.node ?? {}).map(([id, definition]) => [
        id,
        withDefaultNodeLabel(definition),
      ]),
    ),
  };
}

function makeNameGeneratorStage(overrides?: Record<string, unknown>): Stage {
  return {
    id: 'stage-ng',
    label: 'Name Generator',
    type: 'NameGenerator',
    minNodesNotice: en(
      '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
    ),
    maxNodesNotice: en(
      'You have completed this task. Click the next arrow to continue.',
    ),
    subject: { entity: 'node', types: ['node-type-1'] },
    prompts: [{ id: 'prompt-ng', text: en('Add people') }],
    behaviours: { minNodes: 5, maxNodes: 8 },
    ...overrides,
  } as Stage;
}

function makeRosterStage(overrides?: Record<string, unknown>): Stage {
  return {
    id: 'stage-ngr',
    label: 'Roster',
    type: 'NameGeneratorRoster',
    allAddedNotice: en('There is nothing left to add from this list.'),
    minNodesNotice: en(
      '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
    ),
    maxNodesNotice: en(
      'You have completed this task. Click the next arrow to continue.',
    ),
    subject: { entity: 'node', types: ['node-type-1'] },
    dataSource: 'roster-asset',
    columnMapping: [{ column: 'Name', variable: 'var-name' }],
    prompts: [{ id: 'prompt-ngr', text: en('Pick people') }],
    behaviours: { minNodes: 1, maxNodes: 8 },
    ...overrides,
  } as Stage;
}

const ROSTER_UID_PREFIX = 'roster-row-';

function rosterNameFor(primaryKey: string): string {
  return `Roster person ${primaryKey.slice(ROSTER_UID_PREFIX.length)}`;
}

function isRosterUid(primaryKey: string): boolean {
  return primaryKey.startsWith(ROSTER_UID_PREFIX);
}

function makeRosterPool(count: number): NcNode[] {
  return Array.from({ length: count }, (_, i) => {
    const primaryKey = `${ROSTER_UID_PREFIX}${i}`;
    return {
      [entityPrimaryKeyProperty]: primaryKey,
      type: 'node-type-1',
      [entityAttributesProperty]: { 'var-name': rosterNameFor(primaryKey) },
    } as NcNode;
  });
}

function uniquePrimaryKeys(network: { nodes: NcNode[] }): number {
  return new Set(network.nodes.map((n) => n[entityPrimaryKeyProperty])).size;
}

function stripUnstableIds(network: { nodes: NcNode[]; edges: unknown[] }) {
  return {
    nodes: network.nodes.map((n) => ({
      ...n,
      [entityPrimaryKeyProperty]: isRosterUid(n[entityPrimaryKeyProperty])
        ? n[entityPrimaryKeyProperty]
        : 'fabricated',
    })),
    edgeCount: network.edges.length,
  };
}

function makeDyadCensusStage(overrides?: Record<string, unknown>): Stage {
  return {
    id: 'stage-dc',
    label: 'Dyad Census',
    type: 'DyadCensus',
    prompts: [
      {
        id: 'prompt-dc-1',
        text: en('Pair 1'),
        createEdge: 'edge-type-1',
        nodeTypes: ['node-type-1'],
      },
      {
        id: 'prompt-dc-2',
        text: en('Pair 2'),
        createEdge: 'edge-type-1',
        nodeTypes: ['node-type-1'],
      },
    ],
    ...overrides,
  } as Stage;
}

function makeTieStrengthCensusStage(
  overrides?: Record<string, unknown>,
): Stage {
  return {
    id: 'stage-tsc',
    label: 'Tie Strength',
    type: 'TieStrengthCensus',
    prompts: [
      {
        id: 'prompt-tsc',
        text: en('Strength'),
        createEdge: 'edge-type-1',
        nodeTypes: ['node-type-1'],
      },
    ],
    ...overrides,
  } as Stage;
}

function makeFamilyPedigreeStage(overrides?: Record<string, unknown>): Stage {
  return {
    id: 'stage-fp',
    label: 'Family',
    type: 'FamilyPedigree',
    subject: { entity: 'node', types: ['node-type-1'] },
    prompt: en('Tell us about your family'),
    nodeConfiguration: {
      nameAttribute: 'var-name',
      genderIdentity: { attribute: 'var-gender', terms: [] },
      sexAssignedAtBirthAttribute: 'var-sex',
      egoAttribute: 'var-ego',
    },
    edgeConfiguration: {
      type: 'edge-type-1',
      kindAttribute: 'var-kind',
      gestationalCarrierAttribute: 'var-gestational',
      currentPartnerAttribute: 'var-partner',
    },
    ...overrides,
  } as unknown as Stage;
}

function makeInformationStage(id: string, skipLogic?: SkipLogic): Stage {
  return {
    id: testId(id),
    label: id,
    type: 'Information',
    content: en(`# ${id}`),
    skipLogic,
  } as Stage;
}

function makeTypedNameGeneratorStage(id: string, nodeType: string): Stage {
  return makeNameGeneratorStage({
    id: testId(id),
    label: id,
    subject: { entity: 'node', types: [nodeType] },
    prompts: [{ id: testId(`${id}-prompt`), text: id }],
    behaviours: { minNodes: 2, maxNodes: 2 },
  });
}

function makeHiddenSkipLogic(
  destination?: SkipLogicDestination,
  action: SkipLogic['action'] = 'SKIP',
): SkipLogic {
  return {
    action,
    filter: {
      rules: [
        {
          id: testId(`${action.toLowerCase()}-consent-rule`),
          type: 'ego',
          options: {
            attribute: asEntityAttributeReference('consent'),
            operator: action === 'SKIP' ? 'NOT_EXISTS' : 'EXISTS',
          },
        },
      ],
    },
    destination:
      destination?.type === 'stage'
        ? { ...destination, stageId: testId(destination.stageId) }
        : destination,
  };
}

function makeSkipRoutingCodebook(): Codebook {
  const nodeDefinition: NonNullable<Codebook['node']>[string] = {
    color: 'node-color-seq-1',
    variables: {
      'var-name': { name: 'Name', type: 'text' },
    },
  };

  return makeCodebook({
    ego: {
      variables: {
        consent: {
          name: 'Consent',
          type: 'boolean',
        },
      },
    },
    node: {
      bypassed: {
        ...nodeDefinition,
        variables: {
          ...nodeDefinition.variables,
          blocked: {
            name: 'Blocked',
            type: 'text',
            validation: { required: true, minLength: 10, maxLength: 5 },
          },
        },
      },
      destination: nodeDefinition,
      final: nodeDefinition,
    },
  });
}

describe('generateNetwork', () => {
  it('emits canonical sparse attributes for unanswered roster values', () => {
    const codebook = makeCodebook({
      node: {
        'node-type-1': {
          color: 'node-color-seq-1',
          variables: {
            'var-name': {
              name: 'Name',
              type: 'text',
            },
            'var-nickname': {
              name: 'Nickname',
              type: 'text',
            },
          },
        },
      },
    });
    const row = makeRosterPool(1)[0]!;
    Reflect.set(row[entityAttributesProperty], 'var-nickname', null);

    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook,
      stages: [makeRosterStage({ behaviours: { minNodes: 1, maxNodes: 1 } })],
      externalData: { 'stage-ngr': [row] },
      seed: 42,
    });

    expect(network.nodes[0]![entityAttributesProperty]).not.toHaveProperty(
      'var-nickname',
    );
    expect(NcNetworkSchema.parse(network)).toStrictEqual(network);
  });

  it('writes Sociogram highlights only when the prompt collects them', () => {
    const codebook = makeCodebook({
      node: {
        'node-type-1': {
          color: 'node-color-seq-1',
          variables: {
            'var-name': {
              name: 'Name',
              type: 'text',
            },
            'highlighted': {
              name: 'Highlighted',
              type: 'boolean',
            },
          },
        },
      },
    });
    const generator = makeNameGeneratorStage({
      form: {
        fields: [
          {
            id: 'field-1',
            variable: 'var-name',
            prompt: 'What is their name?',
          },
        ],
      },
      behaviours: { minNodes: 3, maxNodes: 3 },
    });
    const sociogram = {
      id: 'stage-sociogram',
      type: 'Sociogram',
      label: 'Support network',
      subject: { entity: 'node', types: ['node-type-1'] },
      layout: 'var-layout',
      prompts: [
        { id: 'prompt-place', text: 'Place people' },
        {
          id: 'prompt-highlight',
          text: 'Who supports you?',
          highlight: [
            { id: 'entry', type: 'node-type-1', variable: 'highlighted' },
          ],
        },
      ],
    } as unknown as Stage;

    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook,
      stages: [generator, sociogram],
      seed: 42,
      config: { sociogramHighlightProbability: 1 },
    });

    expect(network.nodes).toHaveLength(3);
    for (const node of network.nodes) {
      expect(node[entityAttributesProperty]['var-name']).toBeDefined();
      expect(node[entityAttributesProperty].highlighted).toBe(true);
    }
  });

  it("highlight prompts write only their entry's variable", () => {
    const codebook = makeCodebook({
      node: {
        'node-type-1': {
          name: 'Person',
          color: 'node-color-seq-1',
          variables: {
            'var-name': { name: 'Name', type: 'text' },
            'trusted': { name: 'Trusted', type: 'boolean' },
          },
        },
        'node-type-2': {
          name: 'Place',
          color: 'node-color-seq-2',
          variables: {
            'var-name': { name: 'Name', type: 'text' },
            'visited': { name: 'Visited', type: 'boolean' },
          },
        },
      },
    });
    const generatorOf = (type: string) =>
      makeNameGeneratorStage({
        id: `stage-ng-${type}`,
        subject: { entity: 'node', types: [type] },
        prompts: [{ id: `prompt-${type}`, text: en('Name them') }],
        behaviours: { minNodes: 2, maxNodes: 2 },
      });
    const sociogram = {
      id: 'stage-sociogram',
      type: 'Sociogram',
      label: 'People and places',
      subject: { entity: 'node', types: ['node-type-1', 'node-type-2'] },
      layout: 'var-layout',
      prompts: [
        { id: 'prompt-place', text: 'Place everyone' },
        {
          id: 'prompt-highlight',
          text: 'Tap who you trust and where you have been',
          highlight: [
            { id: 'entry-1', type: 'node-type-1', variable: 'trusted' },
            { id: 'entry-2', type: 'node-type-2', variable: 'visited' },
          ],
        },
      ],
    } as unknown as Stage;

    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook,
      stages: [
        generatorOf('node-type-1'),
        generatorOf('node-type-2'),
        sociogram,
      ],
      seed: 42,
      config: { sociogramHighlightProbability: 1 },
    });

    const ofType = (type: string) =>
      network.nodes.filter((node) => node.type === type);
    expect(ofType('node-type-1')).toHaveLength(2);
    expect(ofType('node-type-2')).toHaveLength(2);
    for (const node of ofType('node-type-1')) {
      expect(node[entityAttributesProperty].trusted).toBe(true);
      expect(node[entityAttributesProperty]).not.toHaveProperty('visited');
    }
    for (const node of ofType('node-type-2')) {
      expect(node[entityAttributesProperty].visited).toBe(true);
      expect(node[entityAttributesProperty]).not.toHaveProperty('trusted');
    }
  });

  describe('targeted skip destinations', () => {
    it('still analyses a hidden stage when skip logic is disabled', () => {
      const stages = [
        {
          ...makeTypedNameGeneratorStage('visible', 'bypassed'),
          skipLogic: makeHiddenSkipLogic(),
        } as Stage,
      ];

      expect(() =>
        generateNetwork({
          ...ENGLISH_FORMS,
          codebook: makeSkipRoutingCodebook(),
          stages,
          seed: 42,
        }),
      ).toThrow(/minLength 10 exceeds maxLength 5/);
    });

    it('preserves the legacy one-stage skip when destination is absent', () => {
      const stages = [
        makeTypedNameGeneratorStage('skipped', 'bypassed'),
        makeTypedNameGeneratorStage('next', 'destination'),
      ];
      stages[0] = {
        ...stages[0]!,
        skipLogic: makeHiddenSkipLogic(),
      } as Stage;

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeSkipRoutingCodebook(),
        stages,
        seed: 42,
        respectSkipLogicAndFiltering: true,
      });

      expect(network.nodes).toHaveLength(2);
      expect(network.nodes.every((node) => node.type === 'destination')).toBe(
        true,
      );
    });

    it('jumps over intermediate stages to a forward stage destination', () => {
      const stages = [
        makeInformationStage(
          'source',
          makeHiddenSkipLogic({ type: 'stage', stageId: 'target' }),
        ),
        makeTypedNameGeneratorStage('middle', 'bypassed'),
        makeTypedNameGeneratorStage('target', 'destination'),
      ];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeSkipRoutingCodebook(),
        stages,
        seed: 42,
        respectSkipLogicAndFiltering: true,
      });

      expect(network.nodes).toHaveLength(2);
      expect(network.nodes.every((node) => node.type === 'destination')).toBe(
        true,
      );
    });

    it('stops generation at a finish destination', () => {
      const stages = [
        makeInformationStage(
          'source',
          makeHiddenSkipLogic({ type: 'finish' }, 'SHOW'),
        ),
        makeTypedNameGeneratorStage('unreachable', 'bypassed'),
      ];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeSkipRoutingCodebook(),
        stages,
        seed: 42,
        respectSkipLogicAndFiltering: true,
      });

      expect(network.nodes).toHaveLength(0);
    });

    it('evaluates a hidden destination and follows its chained destination', () => {
      const stages = [
        makeInformationStage(
          'source',
          makeHiddenSkipLogic({ type: 'stage', stageId: 'second-source' }),
        ),
        makeTypedNameGeneratorStage('first-middle', 'bypassed'),
        makeInformationStage(
          'second-source',
          makeHiddenSkipLogic({ type: 'stage', stageId: 'target' }),
        ),
        makeTypedNameGeneratorStage('second-middle', 'bypassed'),
        makeTypedNameGeneratorStage('target', 'final'),
      ];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeSkipRoutingCodebook(),
        stages,
        seed: 42,
        respectSkipLogicAndFiltering: true,
      });

      expect(network.nodes).toHaveLength(2);
      expect(network.nodes.every((node) => node.type === 'final')).toBe(true);
    });

    it('does not activate skip logic on a bypassed stage', () => {
      const stages = [
        makeInformationStage(
          'source',
          makeHiddenSkipLogic({ type: 'stage', stageId: 'target' }),
        ),
        makeInformationStage(
          'bypassed-finish',
          makeHiddenSkipLogic({ type: 'finish' }),
        ),
        makeTypedNameGeneratorStage('target', 'destination'),
      ];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeSkipRoutingCodebook(),
        stages,
        seed: 42,
        respectSkipLogicAndFiltering: true,
      });

      expect(network.nodes).toHaveLength(2);
      expect(network.nodes.every((node) => node.type === 'destination')).toBe(
        true,
      );
    });
  });

  describe('FamilyPedigree stage', () => {
    it('adds no people or relationships, since the participant draws them', () => {
      const codebook = makeCodebook();
      const stages = [makeFamilyPedigreeStage()];

      const { network, stageMetadata } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
      });

      expect(network.nodes).toHaveLength(0);
      expect(network.edges).toHaveLength(0);
      expect(stageMetadata).toBeNull();
    });
  });

  describe('all node types match codebook', () => {
    it('should never produce nodes with type "person" or "Unknown"', () => {
      const codebook = makeCodebook();
      const stages: Stage[] = [
        {
          id: 'stage-ng',
          label: 'Name Generator',
          type: 'NameGenerator',
          minNodesNotice: en(
            '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
          ),
          maxNodesNotice: en(
            'You have completed this task. Click the next arrow to continue.',
          ),
          subject: { entity: 'node', types: ['node-type-1'] },
          prompts: [{ id: 'prompt-1', text: en('Add people') }],
          behaviours: { minNodes: 2, maxNodes: 5 },
        } as Stage,
        makeFamilyPedigreeStage(),
      ];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
      });

      for (const node of network.nodes) {
        expect(node.type).not.toBe('person');
        expect(node.type).not.toBe('Unknown');
        expect(node.type).toBe('node-type-1');
      }
    });
  });

  describe('name generator node bounds', () => {
    it('does not throw when minNodes exceeds the default maxNodes and maxNodes is omitted', () => {
      const codebook = makeCodebook();
      const stages = [makeNameGeneratorStage({ behaviours: { minNodes: 9 } })];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
      });

      expect(network.nodes.length).toBeGreaterThanOrEqual(9);
      for (const node of network.nodes) {
        expect(node.type).toBe('node-type-1');
      }
    });

    it('does not throw when minNodes exceeds an explicit smaller maxNodes', () => {
      const codebook = makeCodebook();
      const stages = [
        makeNameGeneratorStage({ behaviours: { minNodes: 6, maxNodes: 3 } }),
      ];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
      });

      expect(network.nodes.length).toBeGreaterThanOrEqual(6);
    });
  });

  describe('stageMetadata schema compliance', () => {
    it('DyadCensus writes [promptIndex, fromId, toId, answer] tuples keyed by stage step', () => {
      const codebook = makeCodebook();
      const stages = [makeNameGeneratorStage(), makeDyadCensusStage()];

      const { stageMetadata, network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
      });

      expect(stageMetadata).not.toBeNull();
      const meta = stageMetadata?.[1];
      expect(Array.isArray(meta)).toBe(true);

      const nodeIds = new Set(
        network.nodes.map((n) => n[entityPrimaryKeyProperty]),
      );
      const promptCount = 2;

      for (const tuple of meta as unknown[][]) {
        expect(tuple).toHaveLength(4);
        expect(typeof tuple[0]).toBe('number');
        expect(tuple[0] as number).toBeGreaterThanOrEqual(0);
        expect(tuple[0] as number).toBeLessThan(promptCount);
        expect(nodeIds.has(tuple[1] as string)).toBe(true);
        expect(nodeIds.has(tuple[2] as string)).toBe(true);
        expect(typeof tuple[3]).toBe('boolean');
      }

      // Both answers, as DyadCensus records them: a connected pair writes
      // `true` beside its edge and an unconnected one writes `false`.
      const answers = (meta as unknown[][]).map((tuple) => tuple[3]);
      expect(answers).toContain(true);
      expect(answers).toContain(false);

      expect(StageMetadataSchema.safeParse(stageMetadata).success).toBe(true);
    });

    it('TieStrengthCensus writes negatives only, as its interface does', () => {
      const codebook = makeCodebook();
      const stages = [makeNameGeneratorStage(), makeTieStrengthCensusStage()];

      const { stageMetadata, network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
      });

      const meta = stageMetadata?.[1];
      expect(Array.isArray(meta)).toBe(true);

      const nodeIds = new Set(
        network.nodes.map((n) => n[entityPrimaryKeyProperty]),
      );

      for (const tuple of meta as unknown[][]) {
        expect(tuple).toHaveLength(4);
        expect(typeof tuple[0]).toBe('number');
        expect(nodeIds.has(tuple[1] as string)).toBe(true);
        expect(nodeIds.has(tuple[2] as string)).toBe(true);
        expect(tuple[3]).toBe(false);
      }

      expect(StageMetadataSchema.safeParse(stageMetadata).success).toBe(true);
    });

    it('mixed protocol with FamilyPedigree + DyadCensus produces schema-valid metadata', () => {
      const codebook = makeCodebook();
      const stages = [
        makeNameGeneratorStage(),
        makeDyadCensusStage(),
        makeFamilyPedigreeStage({ id: 'stage-fp-2' }),
      ];

      const { stageMetadata } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
      });

      const result = StageMetadataSchema.safeParse(stageMetadata);
      expect(result.success).toBe(true);
      expect(stageMetadata?.[2]).toBeUndefined();
    });
  });

  describe('inProgressStageIndex option', () => {
    function makeBinCodebook(): Codebook {
      return makeCodebook({
        node: {
          'node-type-1': {
            color: 'node-color-seq-1',
            variables: {
              'var-name': {
                name: 'Name',
                type: 'text',
              },
              'var-ordinal': {
                name: 'Closeness',
                type: 'ordinal',
                options: [
                  {
                    id: testId('generateNetwork/option-1'),
                    label: en('Low'),
                    value: 1,
                  },
                  {
                    id: testId('generateNetwork/option-2'),
                    label: en('Mid'),
                    value: 2,
                  },
                  {
                    id: testId('generateNetwork/option-3'),
                    label: en('High'),
                    value: 3,
                  },
                ],
              },
              'var-cat': {
                name: 'Group',
                type: 'categorical',
                options: [
                  {
                    id: testId('generateNetwork/option-4'),
                    label: en('A'),
                    value: 'a',
                  },
                  {
                    id: testId('generateNetwork/option-5'),
                    label: en('B'),
                    value: 'b',
                  },
                ],
              },
              'var-other': {
                name: 'Other group',
                type: 'text',
              },
            },
          },
        },
      });
    }

    function makeOrdinalBinStage(): Stage {
      return {
        id: 'stage-ob',
        label: 'Ordinal Bin',
        type: 'OrdinalBin',
        subject: { entity: 'node', types: ['node-type-1'] },
        prompts: [
          {
            id: 'prompt-ob',
            text: en('How close?'),
            variable: 'var-ordinal',
          },
        ],
      } as Stage;
    }

    function makeCategoricalBinStage(): Stage {
      return {
        id: 'stage-cb',
        label: 'Categorical Bin',
        type: 'CategoricalBin',
        subject: { entity: 'node', types: ['node-type-1'] },
        prompts: [
          {
            id: 'prompt-cb',
            text: en('Which group?'),
            variable: 'var-cat',
            otherVariable: 'var-other',
          },
        ],
      } as Stage;
    }

    it('leaves every node placed when the option is not set', () => {
      const codebook = makeBinCodebook();
      const stages = [makeNameGeneratorStage(), makeOrdinalBinStage()];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
      });

      expect(network.nodes.length).toBeGreaterThan(0);
      for (const node of network.nodes) {
        expect(node[entityAttributesProperty]).toHaveProperty('var-ordinal');
      }
    });

    it('clears the prompt variable on roughly half the nodes of an in-progress OrdinalBin', () => {
      const codebook = makeBinCodebook();
      const stages = [makeNameGeneratorStage(), makeOrdinalBinStage()];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
        inProgressStageIndex: 1,
      });

      const nodeCount = network.nodes.length;
      const unplaced = network.nodes.filter(
        (n) => !('var-ordinal' in n[entityAttributesProperty]),
      );
      const placed = network.nodes.filter(
        (n) => 'var-ordinal' in n[entityAttributesProperty],
      );

      expect(unplaced.length).toBe(Math.max(1, Math.floor(nodeCount / 2)));
      expect(placed.length).toBeGreaterThan(0);

      const optionValues = new Set([1, 2, 3]);
      for (const node of placed) {
        expect(
          optionValues.has(
            node[entityAttributesProperty]['var-ordinal'] as number,
          ),
        ).toBe(true);
      }
    });

    it('clears both the prompt variable and otherVariable of an in-progress CategoricalBin', () => {
      const codebook = makeBinCodebook();
      const stages = [makeNameGeneratorStage(), makeCategoricalBinStage()];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
        inProgressStageIndex: 1,
      });

      const uncategorised = network.nodes.filter(
        (n) => !('var-cat' in n[entityAttributesProperty]),
      );
      expect(uncategorised.length).toBeGreaterThan(0);

      for (const node of uncategorised) {
        expect(node[entityAttributesProperty]).not.toHaveProperty('var-other');
      }
    });

    it('clears the layout of an in-progress Sociogram', () => {
      const codebook = makeCodebook();
      const stages = [
        makeNameGeneratorStage(),
        {
          id: 'stage-soc',
          label: 'Sociogram',
          type: 'Sociogram',
          subject: { entity: 'node', types: ['node-type-1'] },
          layout: 'var-layout',
          prompts: [{ id: 'prompt-soc', text: en('Place people') }],
        } as Stage,
      ];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
        inProgressStageIndex: 1,
      });

      const unplaced = network.nodes.filter(
        (n) => !('var-layout' in n[entityAttributesProperty]),
      );
      expect(unplaced.length).toBe(
        Math.max(1, Math.floor(network.nodes.length / 2)),
      );
    });

    it('has no effect when the in-progress stage is not interaction-driven', () => {
      const codebook = makeBinCodebook();
      const stages = [makeNameGeneratorStage(), makeOrdinalBinStage()];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
        inProgressStageIndex: 0,
      });

      for (const node of network.nodes) {
        expect(node[entityAttributesProperty]).toHaveProperty('var-ordinal');
      }
    });

    it('ignores an out-of-range stage index', () => {
      const codebook = makeBinCodebook();
      const stages = [makeNameGeneratorStage(), makeOrdinalBinStage()];

      const attributesOf = (inProgressStageIndex?: number) =>
        generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages,
          seed: 42,
          inProgressStageIndex,
        }).network.nodes.map((node) => node[entityAttributesProperty]);

      expect(attributesOf(99)).toEqual(attributesOf(undefined));
    });

    // markStageInProgress runs on the stage being edited, so in Architect
    // previews its prompts are the most likely to be half-built.
    it('does not throw when an in-progress Sociogram prompt lacks layout', () => {
      const codebook = makeCodebook();
      const stages = [
        makeNameGeneratorStage(),
        {
          id: 'stage-soc-draft',
          label: 'Sociogram',
          type: 'Sociogram',
          subject: { entity: 'node', types: ['node-type-1'] },
          prompts: [{ id: 'prompt-soc', text: 'Place people' }],
        } as unknown as Stage,
      ];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
        inProgressStageIndex: 1,
      });

      for (const node of network.nodes) {
        expect(node[entityAttributesProperty]).not.toHaveProperty('undefined');
      }
    });

    it('never writes an "undefined" key when an in-progress OrdinalBin prompt lacks a variable', () => {
      const codebook = makeBinCodebook();
      const stages = [
        makeNameGeneratorStage(),
        {
          id: 'stage-ob-draft',
          label: 'Ordinal Bin',
          type: 'OrdinalBin',
          subject: { entity: 'node', types: ['node-type-1'] },
          prompts: [{ id: 'prompt-ob', text: 'How close?' }],
        } as unknown as Stage,
      ];

      let result: ReturnType<typeof generateNetwork> | undefined;
      expect(() => {
        result = generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages,
          seed: 42,
          inProgressStageIndex: 1,
        });
      }).not.toThrow();

      for (const node of result!.network.nodes) {
        expect(node[entityAttributesProperty]).not.toHaveProperty('undefined');
      }
    });

    // A draft stage can carry a `subject` key whose value is unset (Architect's
    // in-memory draft state), which passes an `'subject' in stage` type check
    // but would throw on a direct `.entity` dereference.
    it('does not throw when an in-progress OrdinalBin has an unset subject', () => {
      const codebook = makeBinCodebook();
      const stages = [
        makeNameGeneratorStage(),
        {
          id: 'stage-ob-draft',
          label: 'Ordinal Bin',
          type: 'OrdinalBin',
          subject: undefined,
          prompts: [
            { id: 'prompt-ob', text: 'How close?', variable: 'var-ordinal' },
          ],
        } as unknown as Stage,
      ];

      let result: ReturnType<typeof generateNetwork> | undefined;
      expect(() => {
        result = generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages,
          seed: 42,
          inProgressStageIndex: 1,
        });
      }).not.toThrow();

      for (const node of result!.network.nodes) {
        expect(node[entityAttributesProperty]).not.toHaveProperty('undefined');
      }
    });
  });

  describe('roster-backed generation', () => {
    describe('a roster stores only the attributes of its column mapping', () => {
      // Name, Age and Nickname, of which the roster maps only the Name and
      // Age columns. The interview stores no other column on the person
      // (`applyColumnMapping`).
      const codebook = makeCodebook({
        node: {
          'node-type-1': {
            color: 'node-color-seq-1',
            variables: {
              'var-name': { name: 'Name', type: 'text' },
              'var-age': { name: 'Age', type: 'number' },
              'var-nick': { name: 'Nickname', type: 'text' },
            },
          },
        },
      });
      const stage = makeRosterStage({
        columnMapping: [
          { column: 'Name', variable: 'var-name' },
          { column: 'Age', variable: 'var-age' },
        ],
        behaviours: { minNodes: 3, maxNodes: 3 },
      });

      it('gives a person added from a row the row values only', () => {
        // The rows have a value for Name only, so the people have no Age
        // either: the interview stores nothing for an empty column.
        for (let seed = 1; seed <= 20; seed++) {
          const { network } = generateNetwork({
            ...ENGLISH_FORMS,
            codebook,
            stages: [stage],
            seed,
            externalData: { 'stage-ngr': makeRosterPool(5) },
          });

          expect(network.nodes).toHaveLength(3);
          for (const node of network.nodes) {
            expect(node[entityAttributesProperty]).toEqual({
              'var-name': rosterNameFor(node[entityPrimaryKeyProperty]),
            });
          }
        }
      });

      it('keeps the row value of each mapped attribute', () => {
        const rows = makeRosterPool(3).map((row, index) => ({
          ...row,
          [entityAttributesProperty]: {
            ...row[entityAttributesProperty],
            'var-age': 40 + index,
          },
        }));
        const { network } = generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages: [stage],
          seed: 3,
          externalData: { 'stage-ngr': rows },
        });

        expect(network.nodes).toHaveLength(3);
        for (const node of network.nodes) {
          const row = rows.find(
            (candidate) =>
              candidate[entityPrimaryKeyProperty] ===
              node[entityPrimaryKeyProperty],
          );
          expect(node[entityAttributesProperty]).toEqual(
            row?.[entityAttributesProperty],
          );
        }
      });

      it('draws only the mapped attributes for a person it makes up without rows', () => {
        for (let seed = 1; seed <= 20; seed++) {
          const { network } = generateNetwork({
            ...ENGLISH_FORMS,
            codebook,
            stages: [stage],
            seed,
          });

          expect(network.nodes).toHaveLength(3);
          for (const node of network.nodes) {
            const attributes = node[entityAttributesProperty];
            expect(Object.keys(attributes).toSorted()).toEqual([
              'var-age',
              'var-name',
            ]);
            expect(typeof attributes['var-name']).toBe('string');
            expect(typeof attributes['var-age']).toBe('number');
          }
        }
      });

      it('gives a roster without a mapping no attributes', () => {
        // The interview reads a roster without a mapping as mapping no
        // column (`parseExternalNetworkAsset`).
        const unmapped = makeRosterStage({
          columnMapping: undefined,
          behaviours: { minNodes: 2, maxNodes: 2 },
        });
        const { network } = generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages: [unmapped],
          seed: 5,
        });

        expect(network.nodes).toHaveLength(2);
        for (const node of network.nodes) {
          expect(node[entityAttributesProperty]).toEqual({});
        }
      });

      it('leaves an unmapped attribute to a later form', () => {
        const asksNickname = {
          id: 'stage-af',
          label: 'Alter Form',
          type: 'AlterForm',
          subject: { entity: 'node', types: ['node-type-1'] },
          form: {
            fields: [
              { id: 'field-nick', variable: 'var-nick', prompt: 'Nickname' },
            ],
          },
        } as unknown as Stage;
        const { network } = generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages: [stage, asksNickname],
          seed: 9,
          externalData: { 'stage-ngr': makeRosterPool(5) },
        });

        expect(network.nodes).toHaveLength(3);
        for (const node of network.nodes) {
          const attributes = node[entityAttributesProperty];
          expect(Object.keys(attributes).toSorted()).toEqual([
            'var-name',
            'var-nick',
          ]);
        }
      });
    });

    it('draws every node on a roster stage from the roster, keeping ids and values', () => {
      const stage = makeRosterStage({
        behaviours: { minNodes: 3, maxNodes: 3 },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        externalData: { 'stage-ngr': makeRosterPool(5) },
      });

      expect(network.nodes).toHaveLength(3);
      for (const node of network.nodes) {
        expect(isRosterUid(node[entityPrimaryKeyProperty])).toBe(true);
        expect(node[entityAttributesProperty]['var-name']).toBe(
          rosterNameFor(node[entityPrimaryKeyProperty]),
        );
      }
    });

    it('never draws the same roster row twice across prompts', () => {
      const stage = makeRosterStage({
        prompts: [
          { id: 'prompt-1', text: 'Prompt one' },
          { id: 'prompt-2', text: 'Prompt two' },
        ],
        behaviours: { minNodes: 4, maxNodes: 8 },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 7,
        externalData: { 'stage-ngr': makeRosterPool(10) },
      });

      expect(network.nodes.length).toBeGreaterThan(1);
      expect(uniquePrimaryKeys(network)).toBe(network.nodes.length);
      expect(network.nodes.length).toBeLessThanOrEqual(8);
    });

    it('never draws the same roster row twice across stages sharing a roster', () => {
      const pool = makeRosterPool(4);
      const stages = [
        makeRosterStage({
          id: 'stage-a',
          behaviours: { minNodes: 2, maxNodes: 2 },
        }),
        makeRosterStage({
          id: 'stage-b',
          behaviours: { minNodes: 2, maxNodes: 2 },
        }),
      ];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages,
        seed: 42,
        externalData: { 'stage-a': pool, 'stage-b': pool },
      });

      expect(network.nodes).toHaveLength(4);
      expect(uniquePrimaryKeys(network)).toBe(4);
    });

    it('stops at the roster size on a roster stage, even below minNodes', () => {
      const stage = makeRosterStage({
        behaviours: { minNodes: 5, maxNodes: 8 },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        externalData: { 'stage-ngr': makeRosterPool(2) },
      });

      expect(network.nodes).toHaveLength(2);
    });

    it('fabricates people on a roster stage with no external-data entry', () => {
      const stage = makeRosterStage({
        behaviours: { minNodes: 3, maxNodes: 3 },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        externalData: undefined,
      });

      expect(network.nodes).toHaveLength(3);
      expect(
        network.nodes.every((n) => !isRosterUid(n[entityPrimaryKeyProperty])),
      ).toBe(true);
    });

    // Inverts the earlier "empty entry fabricates" behaviour: a resolvable but
    // empty roster now means "roster known to be empty", not "no roster". A live
    // interview would offer nobody to add, so a roster stage with an empty entry
    // adds nobody rather than inventing people.
    it('adds nobody on a roster stage whose external-data entry is empty', () => {
      const stage = makeRosterStage({
        behaviours: { minNodes: 3, maxNodes: 3 },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        externalData: { 'stage-ngr': [] },
      });

      expect(network.nodes).toHaveLength(0);
    });

    // The empty-roster rule suppresses fabrication only on pure roster stages. A
    // name generator with a manual-add path still fabricates to its node counts
    // when its roster entry is empty.
    it('still fabricates to minNodes on a mixed name generator with an empty entry', () => {
      const stage = makeNameGeneratorStage({
        behaviours: { minNodes: 5, maxNodes: 5 },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        externalData: { 'stage-ng': [] },
      });

      expect(network.nodes).toHaveLength(5);
      expect(
        network.nodes.every((n) => !isRosterUid(n[entityPrimaryKeyProperty])),
      ).toBe(true);
    });

    it('tops up from the codebook when a stage also offers a manual add path', () => {
      const stage = makeNameGeneratorStage({
        behaviours: { minNodes: 8, maxNodes: 8 },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        externalData: { 'stage-ng': makeRosterPool(2) },
      });

      expect(network.nodes).toHaveLength(8);
      const fromRoster = network.nodes.filter((n) =>
        isRosterUid(n[entityPrimaryKeyProperty]),
      );
      expect(fromRoster).toHaveLength(2);
    });

    it('mixes roster and fabricated people when the roster is ample', () => {
      const stage = makeNameGeneratorStage({
        behaviours: { minNodes: 20, maxNodes: 20 },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        externalData: { 'stage-ng': makeRosterPool(50) },
      });

      const fromRoster = network.nodes.filter((n) =>
        isRosterUid(n[entityPrimaryKeyProperty]),
      );
      expect(fromRoster.length).toBeGreaterThan(0);
      expect(fromRoster.length).toBeLessThan(network.nodes.length);
    });

    it('adds nobody once an earlier stage exhausts a shared roster', () => {
      const pool = makeRosterPool(3);
      const stages = [
        makeRosterStage({
          id: 'stage-a',
          behaviours: { minNodes: 3, maxNodes: 3 },
        }),
        makeRosterStage({
          id: 'stage-b',
          behaviours: { minNodes: 2, maxNodes: 2 },
        }),
      ];

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages,
        seed: 42,
        externalData: { 'stage-a': pool, 'stage-b': pool },
      });

      expect(network.nodes.filter((n) => n.stageId === 'stage-a')).toHaveLength(
        3,
      );
      expect(network.nodes.filter((n) => n.stageId === 'stage-b')).toHaveLength(
        0,
      );
    });

    it('keeps roster values through the form field pass', () => {
      const stage = makeNameGeneratorStage({
        behaviours: { minNodes: 3, maxNodes: 3 },
        form: {
          fields: [
            { id: 'field-1', variable: 'var-name', prompt: 'Their name' },
          ],
        },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        externalData: { 'stage-ng': makeRosterPool(5) },
      });

      const fromRoster = network.nodes.filter((n) =>
        isRosterUid(n[entityPrimaryKeyProperty]),
      );
      expect(fromRoster.length).toBeGreaterThan(0);
      for (const node of fromRoster) {
        expect(node[entityAttributesProperty]['var-name']).toBe(
          rosterNameFor(node[entityPrimaryKeyProperty]),
        );
      }
    });

    it('lets the roster value win a collision on a roster interface stage', () => {
      const stage = makeRosterStage({
        prompts: [
          {
            id: 'prompt-1',
            text: 'Prompt one',
            additionalAttributes: [{ variable: 'var-name', value: true }],
          },
        ],
        behaviours: { minNodes: 2, maxNodes: 2 },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        externalData: { 'stage-ngr': makeRosterPool(5) },
      });

      expect(network.nodes).toHaveLength(2);
      for (const node of network.nodes) {
        expect(isRosterUid(node[entityPrimaryKeyProperty])).toBe(true);
        expect(node[entityAttributesProperty]['var-name']).toBe(
          rosterNameFor(node[entityPrimaryKeyProperty]),
        );
      }
    });

    it('lets the prompt attribute win a collision on a name generator panel', () => {
      const stage = makeNameGeneratorStage({
        prompts: [
          {
            id: 'prompt-1',
            text: 'Prompt one',
            additionalAttributes: [{ variable: 'var-name', value: true }],
          },
        ],
        behaviours: { minNodes: 2, maxNodes: 2 },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        externalData: { 'stage-ng': makeRosterPool(5) },
      });

      const fromRoster = network.nodes.filter((n) =>
        isRosterUid(n[entityPrimaryKeyProperty]),
      );
      expect(fromRoster.length).toBeGreaterThan(0);
      for (const node of fromRoster) {
        expect(node[entityAttributesProperty]['var-name']).toBe(true);
      }
    });

    it('stays reproducible for a given seed', () => {
      const stages = [
        makeRosterStage({ behaviours: { minNodes: 2, maxNodes: 6 } }),
      ];
      const externalData = { 'stage-ngr': makeRosterPool(8) };

      const first = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages,
        seed: 99,
        externalData,
      });
      const second = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages,
        seed: 99,
        externalData,
      });

      expect(stripUnstableIds(first.network)).toEqual(
        stripUnstableIds(second.network),
      );
    });
  });

  describe('stage type coverage', () => {
    it('should handle every stage type defined in the protocol validation schema', () => {
      const allStageTypes = getAllStageTypes();
      expect(allStageTypes.length).toBeGreaterThan(0);

      const codebook = makeCodebook();

      for (const stageType of allStageTypes) {
        const stage = {
          id: `stage-${stageType}`,
          label: stageType,
          type: stageType,
          // Properties used by various stage types — include all so that
          // whichever branch runs has something to work with.
          subject: { entity: 'node', types: ['node-type-1'] },
          prompts: [{ id: 'prompt-1', text: 'Test prompt' }],
        } as unknown as Stage;

        expect(
          () =>
            generateNetwork({
              ...ENGLISH_FORMS,
              codebook,
              stages: [stage],
              seed: 42,
            }),
          `Stage type "${stageType}" is not handled by generateNetwork`,
        ).not.toThrow();
      }
    });

    it('should throw for an unknown stage type', () => {
      const codebook = makeCodebook();
      const stage = {
        id: 'stage-unknown',
        label: 'Unknown',
        type: 'SomeNewStageType',
      } as unknown as Stage;

      expect(() =>
        generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages: [stage],
          seed: 42,
        }),
      ).toThrow(/Unsupported stage type "SomeNewStageType"/);
    });
  });

  describe('draft protocol input (missing subject)', () => {
    // generateNetwork also runs on unvalidated draft state (e.g. Architect's
    // live preview of a protocol still being edited), where a subject-bearing
    // stage can be missing `subject` entirely even though the schema types mark
    // it required. Every handler must skip such a stage rather than throw.
    it('skips a node-subject handler (Sociogram) without throwing when subject is missing', () => {
      const codebook = makeCodebook();
      const stages = [
        makeNameGeneratorStage({ behaviours: { minNodes: 4, maxNodes: 4 } }),
        {
          id: 'stage-soc-draft',
          label: 'Sociogram',
          type: 'Sociogram',
          prompts: [
            {
              id: 'prompt-soc',
              text: 'Connect people',
              edges: { create: 'edge-type-1' },
            },
          ],
        } as unknown as Stage,
      ];

      expect(() =>
        generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages,
          seed: 42,
        }),
      ).not.toThrow();

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed: 42,
      });
      expect(network.nodes).toHaveLength(4);
      expect(network.edges).toHaveLength(0);
    });

    it('skips AlterEdgeForm without throwing when subject is missing, leaving edge attributes exactly as created', () => {
      // Edge creation (DyadCensus) already populates every codebook variable
      // for the edge type, so a working guard must leave those values
      // untouched rather than merely "absent" — compare against the same
      // protocol with the malformed stage omitted entirely.
      const codebook = makeCodebook({
        edge: {
          'edge-type-1': {
            color: 'edge-color-seq-1',
            variables: {
              'var-strength': {
                name: 'Strength',
                type: 'text',
              },
            },
          },
        },
      });
      const baseStages = [
        makeNameGeneratorStage({ behaviours: { minNodes: 4, maxNodes: 4 } }),
        makeDyadCensusStage(),
      ];
      const draftStage = {
        id: 'stage-aef-draft',
        label: 'Alter Edge Form',
        type: 'AlterEdgeForm',
        form: {
          fields: [
            { id: 'field-1', variable: 'var-strength', prompt: 'Strength' },
          ],
        },
      } as unknown as Stage;

      const withoutDraft = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: baseStages,
        seed: 42,
      });

      const runWithDraft = () =>
        generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages: [...baseStages, draftStage],
          seed: 42,
        });

      expect(runWithDraft).not.toThrow();
      const withDraft = runWithDraft();

      expect(withDraft.network.edges.length).toBe(
        withoutDraft.network.edges.length,
      );
      expect(withDraft.network.edges.length).toBeGreaterThan(0);
      expect(
        withDraft.network.edges.map((e) => e[entityAttributesProperty]),
      ).toEqual(
        withoutDraft.network.edges.map((e) => e[entityAttributesProperty]),
      );
    });

    it('contributes no nodes when a NameGenerator-family stage is missing subject', () => {
      const codebook = makeCodebook();
      const stage = {
        id: 'stage-ng-draft',
        label: 'Name Generator',
        type: 'NameGenerator',
        minNodesNotice: en(
          '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
        ),
        maxNodesNotice: en(
          'You have completed this task. Click the next arrow to continue.',
        ),
        prompts: [{ id: 'prompt-ng', text: 'Add people' }],
        behaviours: { minNodes: 5, maxNodes: 8 },
      } as unknown as Stage;

      expect(() =>
        generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages: [stage],
          seed: 42,
        }),
      ).not.toThrow();

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [stage],
        seed: 42,
      });
      expect(network.nodes).toHaveLength(0);
      expect(network.edges).toHaveLength(0);
    });
  });

  describe('generation config overrides', () => {
    it('rosterDrawRatio: 1 draws every node on a mixed stage from the roster while it lasts', () => {
      const stage = makeNameGeneratorStage({
        behaviours: { minNodes: 5, maxNodes: 5 },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        externalData: { 'stage-ng': makeRosterPool(5) },
        config: { rosterDrawRatio: 1 },
      });

      expect(network.nodes).toHaveLength(5);
      expect(
        network.nodes.every((n) => isRosterUid(n[entityPrimaryKeyProperty])),
      ).toBe(true);
    });

    it('rosterDrawRatio: 0 draws nobody from the roster on a mixed stage', () => {
      const stage = makeNameGeneratorStage({
        behaviours: { minNodes: 5, maxNodes: 5 },
      });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        externalData: { 'stage-ng': makeRosterPool(5) },
        config: { rosterDrawRatio: 0 },
      });

      expect(network.nodes).toHaveLength(5);
      expect(
        network.nodes.every((n) => !isRosterUid(n[entityPrimaryKeyProperty])),
      ).toBe(true);
    });

    it('nodeCount overrides the default bounds when a stage omits behaviours', () => {
      const stage = makeNameGeneratorStage({ behaviours: undefined });

      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages: [stage],
        seed: 42,
        config: { nodeCount: { min: 3, max: 3 } },
      });

      expect(network.nodes).toHaveLength(3);
    });

    it('dropOutFactor: 0 never triggers drop-out', () => {
      const stages = Array.from({ length: 20 }, (_, i) =>
        makeTypedNameGeneratorStage(`ng-${i}`, 'node-type-1'),
      );

      const { droppedOut, currentStep } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages,
        seed: 42,
        simulateDropOut: true,
        config: { dropOutFactor: 0 },
      });

      expect(droppedOut).toBe(false);
      expect(currentStep).toBe(stages.length - 1);
    });

    it('rests a completed interview on its finish stage, not one past it', () => {
      const finish = {
        id: testId('finish'),
        type: 'FinishSession' as const,
        mode: 'confirmation' as const,
        label: 'Finish',
        content: en('# All done\n\nThank you.'),
        finishedContent: en(
          '# Interview Finished\n\nThank you for participating!',
        ),
        finishLabel: en('Finish'),
        finishConfirmation: en('Finish this interview?'),
        finishFailed: en('The interview could not be finished.'),
        outcome: 'completed' as const,
      };
      const stages = [
        makeTypedNameGeneratorStage('ng-1', 'node-type-1'),
        makeTypedNameGeneratorStage('ng-2', 'node-type-1'),
        finish,
      ];

      const { droppedOut, currentStep } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages,
        seed: 42,
      });

      expect(droppedOut).toBe(false);
      expect(currentStep).toBe(2);
      expect(stages[currentStep]).toBe(finish);
    });

    describe('with several finish stages', () => {
      const makeFinish = (
        id: string,
        outcome: 'completed' | 'ineligible',
      ): Stage =>
        ({
          id: testId(id),
          type: 'FinishSession',
          mode: 'automatic',
          label: id,
          content: en(''),
          finishedContent: en('# Interview Finished'),
          finishLabel: en('Finish'),
          finishConfirmation: en('Finish this interview?'),
          finishFailed: en('The interview could not be finished.'),
          outcome,
        }) as Stage;

      it('finishes on an automatic ending rather than dropping out there', () => {
        const stages = [makeFinish('end-completed', 'completed')];

        const { droppedOut, currentStep } = generateNetwork({
          ...ENGLISH_FORMS,
          codebook: makeCodebook(),
          stages,
          seed: 42,
          simulateDropOut: true,
          config: { dropOutFactor: 100 },
        });

        expect(droppedOut).toBe(false);
        expect(currentStep).toBe(0);
      });

      it('drops out on the way to an ending regardless of the alternative endings after it', () => {
        const route = [
          makeTypedNameGeneratorStage('ng-1', 'node-type-1'),
          makeTypedNameGeneratorStage('ng-2', 'node-type-1'),
          makeTypedNameGeneratorStage('ng-3', 'node-type-1'),
          makeFinish('end-completed', 'completed'),
        ];
        const outcomes = (stages: Stage[]) =>
          Array.from({ length: 30 }, (_, seed) => {
            const { droppedOut, currentStep } = generateNetwork({
              ...ENGLISH_FORMS,
              codebook: makeCodebook(),
              stages,
              seed,
              simulateDropOut: true,
              config: { dropOutFactor: 0.6 },
            });
            return `${droppedOut}:${currentStep}`;
          });

        const alone = outcomes(route);
        expect(alone.some((outcome) => outcome.startsWith('true'))).toBe(true);
        expect(
          outcomes([
            ...route,
            makeFinish('end-ineligible', 'ineligible'),
            makeFinish('end-declined', 'ineligible'),
            makeFinish('end-withdrawn', 'ineligible'),
          ]),
        ).toEqual(alone);
      });

      it('stops at the first finish stage it reaches', () => {
        const stages = [
          makeTypedNameGeneratorStage('ng-1', 'node-type-1'),
          makeFinish('end-completed', 'completed'),
          makeFinish('end-ineligible', 'ineligible'),
        ];

        const { droppedOut, currentStep } = generateNetwork({
          ...ENGLISH_FORMS,
          codebook: makeCodebook(),
          stages,
          seed: 42,
        });

        expect(droppedOut).toBe(false);
        expect(stages[currentStep]?.id).toBe(testId('end-completed'));
      });

      it('ends at a later finish stage a skip destination names', () => {
        const stages = [
          makeInformationStage(
            'screener',
            makeHiddenSkipLogic({ type: 'stage', stageId: 'end-ineligible' }),
          ),
          makeTypedNameGeneratorStage('ng-1', 'destination'),
          makeFinish('end-completed', 'completed'),
          makeFinish('end-ineligible', 'ineligible'),
        ];

        const { network, currentStep } = generateNetwork({
          ...ENGLISH_FORMS,
          codebook: makeSkipRoutingCodebook(),
          stages,
          seed: 42,
          respectSkipLogicAndFiltering: true,
        });

        expect(stages[currentStep]?.id).toBe(testId('end-ineligible'));
        expect(network.nodes).toHaveLength(0);
      });
    });

    it('a large dropOutFactor forces an early drop-out', () => {
      const stages = Array.from({ length: 20 }, (_, i) =>
        makeTypedNameGeneratorStage(`ng-${i}`, 'node-type-1'),
      );

      const { droppedOut, currentStep } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook: makeCodebook(),
        stages,
        seed: 42,
        simulateDropOut: true,
        config: { dropOutFactor: 100 },
      });

      expect(droppedOut).toBe(true);
      expect(currentStep).toBe(0);
    });
  });
});

describe('stage node type accessors', () => {
  it('getStageNodeTypes skips a draft stage with a malformed types value', () => {
    const drafts: object[] = [
      { type: 'NameGenerator' },
      { type: 'NameGenerator', subject: { entity: 'node' } },
      { type: 'NameGenerator', subject: { entity: 'node', types: [] } },
      { type: 'NameGenerator', subject: { entity: 'node', types: 'person' } },
      { type: 'NameGenerator', subject: { entity: 'node', types: ['a', 3] } },
      { type: 'NameGenerator', subject: { entity: 'node', type: 'person' } },
      { type: 'AlterEdgeForm', subject: { entity: 'edge', type: 'knows' } },
    ];
    for (const draft of drafts) {
      expect(getStageNodeTypes(draft), JSON.stringify(draft)).toBeUndefined();
      expect(getSingleStageNodeType(draft)).toBeUndefined();
    }
  });

  it('reads the types a stage lists, and the one type of a single-type stage', () => {
    const one = { subject: { entity: 'node', types: ['person'] } };
    const two = { subject: { entity: 'node', types: ['person', 'place'] } };
    expect(getStageNodeTypes(one)).toEqual(['person']);
    expect(getSingleStageNodeType(one)).toBe('person');
    expect(getStageNodeTypes(two)).toEqual(['person', 'place']);
    expect(getSingleStageNodeType(two)).toBeUndefined();
  });
});

describe('generateNetwork layouts', () => {
  const twoTypeCodebook = () =>
    makeCodebook({
      node: {
        'node-type-1': {
          color: 'node-color-seq-1',
          variables: { 'var-name': { name: 'Name', type: 'text' } },
        },
        'node-type-2': {
          color: 'node-color-seq-2',
          variables: { 'var-name-2': { name: 'Place', type: 'text' } },
        },
      },
    });

  it('writes positions for every subject type of a setting Sociogram', () => {
    const stages = [
      makeNameGeneratorStage(),
      makeNameGeneratorStage({
        id: 'stage-ng-2',
        subject: { entity: 'node', types: ['node-type-2'] },
        prompts: [{ id: 'prompt-ng-2', text: en('Add places') }],
      }),
      {
        id: 'stage-soc',
        label: 'Sociogram',
        type: 'Sociogram',
        subject: { entity: 'node', types: ['node-type-1', 'node-type-2'] },
        layout: 'layout-map',
        prompts: [{ id: 'prompt-soc', text: en('Place everyone') }],
      } as Stage,
    ];

    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook: twoTypeCodebook(),
      stages,
      seed: 7,
    });

    for (const type of ['node-type-1', 'node-type-2']) {
      const ofType = network.nodes.filter((node) => node.type === type);
      expect(ofType.length).toBeGreaterThan(0);
      for (const node of ofType) {
        expect(node[entityAttributesProperty]['layout-map']).toEqual({
          x: expect.any(Number),
          y: expect.any(Number),
        });
      }
    }
  });

  it('an in-progress Sociogram showing two node types leaves some nodes unplaced', () => {
    const stages = [
      makeNameGeneratorStage(),
      makeNameGeneratorStage({
        id: 'stage-ng-2',
        subject: { entity: 'node', types: ['node-type-2'] },
        prompts: [{ id: 'prompt-ng-2', text: en('Add places') }],
      }),
      {
        id: 'stage-soc',
        label: 'Sociogram',
        type: 'Sociogram',
        subject: { entity: 'node', types: ['node-type-1', 'node-type-2'] },
        layout: 'layout-map',
        prompts: [{ id: 'prompt-soc', text: en('Place everyone') }],
      } as Stage,
    ];

    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook: twoTypeCodebook(),
      stages,
      seed: 7,
      inProgressStageIndex: 2,
    });

    const unplaced = network.nodes.filter(
      (node) => !('layout-map' in node[entityAttributesProperty]),
    );
    expect(unplaced.length).toBe(
      Math.max(1, Math.floor(network.nodes.length / 2)),
    );
  });

  it('an in-progress Sociogram leaves unplaced only nodes of types no earlier stage placed in its layout', () => {
    const composer: Extract<Stage, { type: 'NetworkComposer' }> = {
      id: testId('stage-composer'),
      label: 'Compose',
      type: 'NetworkComposer',
      nodes: [
        {
          id: testId('composer-node-1'),
          subject: { entity: 'node', type: 'node-type-1' },
          label: en('Person'),
          quickAdd: asEntityAttributeReference('var-name'),
        },
      ],
      layout: 'layout-map',
      background: { concentricCircles: 1 },
      edges: [],
    };
    const stages = [
      composer,
      makeNameGeneratorStage({
        id: 'stage-ng-2',
        subject: { entity: 'node', types: ['node-type-2'] },
        prompts: [{ id: 'prompt-ng-2', text: en('Add places') }],
      }),
      {
        id: 'stage-soc',
        label: 'Sociogram',
        type: 'Sociogram',
        subject: { entity: 'node', types: ['node-type-1', 'node-type-2'] },
        layout: 'layout-map',
        prompts: [{ id: 'prompt-soc', text: en('Place everyone') }],
      } as Stage,
    ];

    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook: twoTypeCodebook(),
      stages,
      seed: 7,
      inProgressStageIndex: 2,
    });

    const isPlaced = (node: NcNode) =>
      'layout-map' in node[entityAttributesProperty];
    const people = network.nodes.filter((node) => node.type === 'node-type-1');
    const places = network.nodes.filter((node) => node.type === 'node-type-2');
    expect(people.length).toBeGreaterThan(0);
    expect(people.every(isPlaced)).toBe(true);
    expect(places.filter((node) => !isPlaced(node))).toHaveLength(
      Math.max(1, Math.floor(places.length / 2)),
    );
  });

  it('Composer writes positions on created nodes', () => {
    const composer: Extract<Stage, { type: 'NetworkComposer' }> = {
      id: testId('stage-composer'),
      label: 'Compose',
      type: 'NetworkComposer',
      nodes: [
        {
          id: testId('composer-node-1'),
          subject: { entity: 'node', type: 'node-type-1' },
          label: en('Person'),
          quickAdd: asEntityAttributeReference('var-name'),
        },
      ],
      layout: 'layout-composer',
      background: { concentricCircles: 1 },
      edges: [],
    };
    const stages: Stage[] = [composer];

    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook: makeCodebook(),
      stages,
      seed: 7,
    });

    expect(network.nodes.length).toBeGreaterThan(0);
    for (const node of network.nodes) {
      expect(node[entityAttributesProperty]['layout-composer']).toEqual({
        x: expect.any(Number),
        y: expect.any(Number),
      });
    }
  });
});

describe('Sociogram placement', () => {
  const codebook = makeCodebook({
    node: {
      'node-type-1': {
        color: 'node-color-seq-1',
        variables: {
          'var-name': { name: 'Name', type: 'text' },
          'var-close': { name: 'Close', type: 'boolean' },
        },
      },
    },
  });
  const always = { min: 1, max: 1 };
  const generator = (id: string, count: number) =>
    makeNameGeneratorStage({
      id,
      prompts: [{ id: `${id}-prompt`, text: en('Add people') }],
      behaviours: { minNodes: count, maxNodes: count },
    });
  const positionPrompt = (id: string) => ({
    id,
    text: en('Place people'),
  });
  const connectPrompt = (id: string) => ({
    id,
    text: en('Link people'),
    edges: { create: 'edge-type-1' },
  });
  const highlightPrompt = (id: string) => ({
    id,
    text: en('Tap people you are close to'),
    highlight: [
      { id: `${id}-entry`, type: 'node-type-1', variable: 'var-close' },
    ],
  });
  const sociogram = (
    id: string,
    prompts: Record<string, unknown>[],
    behaviours?: Record<string, unknown>,
    layout = 'var-layout',
  ) =>
    ({
      id,
      type: 'Sociogram',
      label: 'Sociogram',
      subject: { entity: 'node', types: ['node-type-1'] },
      layout,
      background: { concentricCircles: 3 },
      prompts,
      ...(behaviours ? { behaviours } : {}),
    }) as unknown as Stage;
  const run = (
    stages: Stage[],
    inProgressStageIndex?: number,
    sociogramEdgeProbability = always,
  ) =>
    generateNetwork({
      ...ENGLISH_FORMS,
      codebook,
      stages,
      seed: 7,
      ...(inProgressStageIndex === undefined ? {} : { inProgressStageIndex }),
      config: {
        sociogramEdgeProbability,
        sociogramHighlightProbability: 1,
        censusEdgeProbability: always,
      },
    });
  const generate = (stages: Stage[], inProgressStageIndex?: number) =>
    run(stages, inProgressStageIndex).network;
  const isPlacedIn = (layout: string) => (node: NcNode) =>
    node[entityAttributesProperty][layout] != null;
  const isPlaced = isPlacedIn('var-layout');
  const uidsOf = (nodes: NcNode[]) =>
    new Set(nodes.map((node) => node[entityPrimaryKeyProperty]));

  it('a connect-only Sociogram laid out by hand places everyone and connects them', () => {
    const network = generate([
      generator('people', 4),
      sociogram('links', [connectPrompt('link')]),
    ]);

    expect(network.nodes.filter(isPlaced)).toHaveLength(4);
    expect(network.edges).toHaveLength(6);
  });

  it('reads an inverted edge probability and layout range the other way round, rather than throwing', () => {
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook,
      stages: [
        generator('people', 4),
        sociogram('links', [connectPrompt('link')]),
      ],
      seed: 7,
      config: {
        sociogramEdgeProbability: { min: 1, max: 0.99 },
        sociogramLayoutRange: { min: 0.6, max: 0.4 },
      },
    });

    expect(network.edges.length).toBeGreaterThan(0);
    const positions = network.nodes.map(
      (node) =>
        node[entityAttributesProperty]['var-layout'] as {
          x: number;
          y: number;
        },
    );
    expect(positions).toHaveLength(4);
    for (const { x, y } of positions) {
      for (const coordinate of [x, y]) {
        expect(coordinate).toBeGreaterThanOrEqual(0.4);
        expect(coordinate).toBeLessThanOrEqual(0.6);
      }
    }
  });

  it('a connect-only Sociogram with automatic layout places everyone and connects them', () => {
    const network = generate([
      generator('people', 4),
      sociogram('links', [connectPrompt('link')], { automaticLayout: true }),
    ]);

    expect(network.nodes.filter(isPlaced)).toHaveLength(4);
    expect(network.edges).toHaveLength(6);
  });

  it('a Sociogram laid out by hand whose prompts do not allow positioning places nobody and connects nobody', () => {
    const network = generate([
      generator('people', 4),
      sociogram('links', [
        { ...connectPrompt('link'), allowPositioning: false },
        { ...highlightPrompt('close'), allowPositioning: false },
      ]),
    ]);

    expect(network.nodes).toHaveLength(4);
    expect(network.nodes.filter(isPlaced)).toEqual([]);
    expect(network.edges).toEqual([]);
  });

  it('a Sociogram places everyone when one of its prompts allows positioning or its layout is automatic', () => {
    const fixed = { ...connectPrompt('link'), allowPositioning: false };
    for (const [prompts, behaviours] of [
      [[fixed, highlightPrompt('close')], undefined],
      [[fixed], { automaticLayout: true }],
    ] as const) {
      const network = generate([
        generator('people', 4),
        sociogram('links', [...prompts], behaviours),
      ]);

      expect(network.nodes.filter(isPlaced)).toHaveLength(4);
      expect(network.edges).toHaveLength(6);
    }
  });

  it('prompts that do not allow positioning connect and highlight only the nodes an earlier stage placed', () => {
    const network = generate([
      generator('first', 2),
      sociogram('place', [positionPrompt('place-prompt')]),
      generator('second', 2),
      sociogram('links', [
        { ...connectPrompt('link'), allowPositioning: false },
        { ...highlightPrompt('close'), allowPositioning: false },
      ]),
    ]);

    const placed = uidsOf(network.nodes.filter(isPlaced));
    expect(placed.size).toBe(2);
    expect(network.edges).toHaveLength(1);
    for (const edge of network.edges) {
      expect(placed.has(edge.from)).toBe(true);
      expect(placed.has(edge.to)).toBe(true);
    }
    for (const node of network.nodes.filter(isPlaced)) {
      expect(node[entityAttributesProperty]['var-close']).toBe(true);
    }
  });

  it('prompts that connect and highlight also place the nodes no earlier stage placed', () => {
    const network = generate([
      generator('first', 2),
      sociogram('place', [positionPrompt('place-prompt')]),
      generator('second', 2),
      sociogram('links', [connectPrompt('link'), highlightPrompt('close')]),
    ]);

    expect(network.nodes.filter(isPlaced)).toHaveLength(4);
    expect(network.edges).toHaveLength(6);
    for (const node of network.nodes) {
      expect(node[entityAttributesProperty]['var-close']).toBe(true);
    }
  });

  it('an in-progress Sociogram that connects and highlights after an earlier stage placed everyone keeps every position', () => {
    const network = generate(
      [
        generator('people', 4),
        sociogram('place', [positionPrompt('place-prompt')]),
        sociogram('links', [connectPrompt('link'), highlightPrompt('close')]),
      ],
      2,
    );

    expect(network.nodes.filter(isPlaced)).toHaveLength(4);
    expect(network.edges).toHaveLength(6);
  });

  it('an in-progress Sociogram that connects and highlights leaves no edge or highlight of its own on a node it left unplaced', () => {
    const network = generate(
      [
        generator('people', 4),
        sociogram('links', [connectPrompt('link'), highlightPrompt('close')]),
      ],
      1,
    );

    // The same interview without the highlight prompt: the unplaced nodes keep
    // the values they were created with.
    const withoutHighlight = generate(
      [generator('people', 4), sociogram('links', [connectPrompt('link')])],
      1,
    );

    const placed = uidsOf(network.nodes.filter(isPlaced));
    expect(placed.size).toBe(2);
    // The two placed nodes keep the edge and the highlights the stage gave them.
    expect(network.edges).toHaveLength(1);
    for (const edge of network.edges) {
      expect(placed.has(edge.from)).toBe(true);
      expect(placed.has(edge.to)).toBe(true);
    }
    for (const node of network.nodes.filter(isPlaced)) {
      expect(node[entityAttributesProperty]['var-close']).toBe(true);
    }
    // Node ids are not seeded, so the unplaced nodes are compared in order.
    const closeOfUnplaced = (nodes: NcNode[]) =>
      nodes
        .filter((node) => !isPlaced(node))
        .map((node) => node[entityAttributesProperty]['var-close']);
    const created = closeOfUnplaced(withoutHighlight.nodes);
    expect(created).toContain(false);
    expect(closeOfUnplaced(network.nodes)).toEqual(created);
  });

  it('an in-progress Sociogram keeps the edges an earlier Dyad Census created between nodes it leaves unplaced', () => {
    const stages = [
      generator('people', 4),
      makeDyadCensusStage({
        prompts: [
          {
            id: 'census-prompt',
            text: en('Do they know each other?'),
            createEdge: 'edge-type-1',
            nodeTypes: ['node-type-1'],
          },
        ],
      }),
      sociogram('links', [
        positionPrompt('place-prompt'),
        connectPrompt('link'),
      ]),
    ];
    // The Sociogram connects nobody, so every edge is the census's.
    const { network, stageMetadata } = run(stages, 2, { min: 0, max: 0 });

    expect(network.nodes.filter(isPlaced)).toHaveLength(2);
    const answers = (stageMetadata?.[1] ?? []) as unknown[][];
    const yes = answers.filter((answer) => answer[3] === true);
    expect(yes).toHaveLength(6);
    for (const [, a, b] of yes) {
      expect(
        network.edges.some(
          (edge) =>
            (edge.from === a && edge.to === b) ||
            (edge.from === b && edge.to === a),
        ),
      ).toBe(true);
    }
    expect(network.edges).toHaveLength(6);
  });

  it('an in-progress Sociogram keeps a highlight value written before it on a node it leaves unplaced', () => {
    const network = generate(
      [
        makeNameGeneratorStage({
          id: 'people',
          prompts: [
            {
              id: 'people-prompt',
              text: en('Add people you are close to'),
              additionalAttributes: [
                { id: 'people-close', variable: 'var-close', value: true },
              ],
            },
          ],
          behaviours: { minNodes: 2, maxNodes: 2 },
        }),
        generator('others', 2),
        sociogram(
          'first',
          [positionPrompt('first-place'), highlightPrompt('first-close')],
          undefined,
          'layout-a',
        ),
        sociogram(
          'second',
          [positionPrompt('second-place'), highlightPrompt('second-close')],
          undefined,
          'layout-b',
        ),
      ],
      3,
    );

    expect(network.nodes.filter(isPlacedIn('layout-b'))).toHaveLength(2);
    for (const node of network.nodes) {
      expect(node[entityAttributesProperty]['var-close']).toBe(true);
    }
  });

  it('an in-progress Sociogram in Automatic mode leaves nobody unplaced', () => {
    const network = generate(
      [
        generator('people', 4),
        sociogram(
          'links',
          [positionPrompt('place-prompt'), connectPrompt('link')],
          {
            automaticLayout: true,
          },
        ),
      ],
      1,
    );

    expect(network.nodes.filter(isPlaced)).toHaveLength(4);
    expect(network.edges).toHaveLength(6);
  });

  it('an in-progress Sociogram that places nodes after an earlier stage placed them unplaces nobody', () => {
    const network = generate(
      [
        generator('people', 4),
        sociogram('first', [positionPrompt('first-prompt')]),
        sociogram('again', [positionPrompt('again-prompt')]),
      ],
      2,
    );

    expect(network.nodes.filter(isPlaced)).toHaveLength(4);
  });

  describe('when skip logic is respected', () => {
    const withConsent = makeCodebook({
      ...codebook,
      ego: {
        variables: { consent: { name: 'Consent', type: 'boolean' } },
      },
    });
    const generateRouted = (stages: Stage[], inProgressStageIndex: number) =>
      generateNetwork({
        ...ENGLISH_FORMS,
        codebook: withConsent,
        stages,
        seed: 7,
        respectSkipLogicAndFiltering: true,
        inProgressStageIndex,
      }).network;

    it('an in-progress Sociogram leaves nodes unplaced when the earlier Sociogram sharing its layout was skipped', () => {
      const network = generateRouted(
        [
          generator('people', 4),
          {
            ...sociogram('first', [positionPrompt('first-prompt')]),
            skipLogic: makeHiddenSkipLogic(),
          } as Stage,
          sociogram('again', [positionPrompt('again-prompt')]),
        ],
        2,
      );

      expect(network.nodes.filter(isPlaced)).toHaveLength(2);
    });

    it('an in-progress Sociogram leaves nodes unplaced when a skip destination bypassed the earlier Sociogram sharing its layout', () => {
      const network = generateRouted(
        [
          generator('people', 4),
          makeInformationStage(
            'jump',
            makeHiddenSkipLogic({ type: 'stage', stageId: 'again' }),
          ),
          sociogram('first', [positionPrompt('first-prompt')]),
          sociogram(testId('again'), [positionPrompt('again-prompt')]),
        ],
        3,
      );

      expect(network.nodes.filter(isPlaced)).toHaveLength(2);
    });

    it('an in-progress Sociogram unplaces nobody when the earlier Sociogram sharing its layout ran', () => {
      const network = generateRouted(
        [
          generator('people', 4),
          sociogram('first', [positionPrompt('first-prompt')]),
          sociogram('again', [positionPrompt('again-prompt')]),
        ],
        2,
      );

      expect(network.nodes.filter(isPlaced)).toHaveLength(4);
    });
  });
});

describe('a Sociogram showing several node types', () => {
  const codebook = makeCodebook({
    node: {
      'node-type-1': {
        color: 'node-color-seq-1',
        variables: { 'var-name': { name: 'Name', type: 'text' } },
      },
      'node-type-2': {
        color: 'node-color-seq-2',
        variables: { 'var-name-2': { name: 'Place', type: 'text' } },
      },
    },
    edge: {
      'edge-type-1': {
        color: 'edge-color-seq-1',
        variables: {},
        directed: true,
        endpointRules: [
          { sourceType: 'node-type-1', targetType: 'node-type-2' },
        ],
      },
    },
  });
  const generator = (id: string, type: string) =>
    makeNameGeneratorStage({
      id,
      subject: { entity: 'node', types: [type] },
      prompts: [{ id: `${id}-prompt`, text: en('Add people') }],
      behaviours: { minNodes: 3, maxNodes: 3 },
    });
  const sociogram: Extract<Stage, { type: 'Sociogram' }> = {
    id: testId('stage-soc'),
    label: 'Sociogram',
    type: 'Sociogram',
    subject: { entity: 'node', types: ['node-type-1', 'node-type-2'] },
    layout: 'layout-map',
    background: { concentricCircles: 3 },
    behaviours: { automaticLayout: true },
    prompts: [
      {
        id: testId('prompt-soc'),
        text: en('Who goes where?'),
        edges: { create: 'edge-type-1' },
      },
    ],
  };

  it('generated Sociogram edges satisfy endpoint rules', () => {
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook,
      stages: [
        generator('people', 'node-type-1'),
        generator('places', 'node-type-2'),
        sociogram,
      ],
      seed: 7,
      config: { sociogramEdgeProbability: { min: 1, max: 1 } },
    });

    // Every allowed ordered pair is joined: three people to three places,
    // and nothing between two people, two places, or from a place.
    expect(network.edges).toHaveLength(9);
    expect(validateNetworkAgainstEndpointRules(network, codebook)).toEqual([]);
    const typeOf = new Map(
      network.nodes.map((node) => [node[entityPrimaryKeyProperty], node.type]),
    );
    for (const edge of network.edges) {
      expect([typeOf.get(edge.from), typeOf.get(edge.to)]).toEqual([
        'node-type-1',
        'node-type-2',
      ]);
    }
  });
});

describe('a Network Composer with several node entries', () => {
  const codebook = makeCodebook({
    node: {
      'node-type-1': {
        color: 'node-color-seq-1',
        variables: { 'var-name': { name: 'Name', type: 'text' } },
      },
      'node-type-2': {
        color: 'node-color-seq-2',
        variables: { 'var-name-2': { name: 'Place', type: 'text' } },
      },
    },
    edge: {
      'edge-type-1': {
        color: 'edge-color-seq-1',
        variables: {},
        directed: true,
        endpointRules: [
          { sourceType: 'node-type-1', targetType: 'node-type-2' },
        ],
      },
      'edge-type-2': {
        color: 'edge-color-seq-2',
        variables: {},
        directed: true,
      },
    },
  });
  const composer = (
    edgeType: string,
  ): Extract<Stage, { type: 'NetworkComposer' }> => ({
    id: testId('stage-composer'),
    label: 'Compose',
    type: 'NetworkComposer',
    nodes: [
      {
        id: testId('composer-node-1'),
        subject: { entity: 'node', type: 'node-type-1' },
        label: en('Person'),
        quickAdd: asEntityAttributeReference('var-name'),
      },
      {
        id: testId('composer-node-2'),
        subject: { entity: 'node', type: 'node-type-2' },
        label: en('Place'),
        quickAdd: asEntityAttributeReference('var-name-2'),
      },
    ],
    layout: 'layout-composer',
    background: { concentricCircles: 1 },
    edges: [
      {
        id: testId('composer-edge-1'),
        subject: { entity: 'edge', type: edgeType },
        label: en('Connection'),
      },
    ],
  });
  const generate = (edgeType: string) =>
    generateNetwork({
      ...ENGLISH_FORMS,
      codebook,
      stages: [composer(edgeType)],
      seed: 7,
      config: { networkComposerEdgeProbability: { min: 1, max: 1 } },
    }).network;
  const countOf = (network: ReturnType<typeof generate>, type: string) =>
    network.nodes.filter((node) => node.type === type).length;

  it("getStageNodeTypes reads a draft Composer's entries and skips a malformed one", () => {
    const draft = {
      type: 'NetworkComposer',
      nodes: [
        { subject: { entity: 'node', type: 'person' } },
        { subject: { entity: 'node' } },
        { label: 'no subject' },
        { subject: { entity: 'node', type: 'place' } },
      ],
    };
    expect(getStageNodeTypes(draft)).toEqual(['person', 'place']);
    expect(getStageNodeTypes({ type: 'NetworkComposer', nodes: [] })).toBe(
      undefined,
    );
  });

  it('reads an inverted edge probability or node count the other way round, rather than throwing', () => {
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook,
      stages: [composer('edge-type-1')],
      seed: 7,
      config: {
        networkComposerEdgeProbability: { min: 1, max: 0.99 },
        nodeCount: { min: 6, max: 4 },
      },
    });

    expect(network.nodes.length).toBeGreaterThanOrEqual(4);
    expect(network.nodes.length).toBeLessThanOrEqual(6);
    expect(network.edges.length).toBeGreaterThan(0);
  });

  it('creates nodes of every entry type', () => {
    const network = generate('edge-type-1');
    expect(countOf(network, 'node-type-1')).toBeGreaterThan(0);
    expect(countOf(network, 'node-type-2')).toBeGreaterThan(0);
  });

  it('keeps the nodes of every entry together within the stage node bounds', () => {
    for (const seed of [1, 7, 23]) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [composer('edge-type-1')],
        seed,
        config: { nodeCount: { min: 3, max: 3 } },
      });
      expect(network.nodes).toHaveLength(3);
      expect(countOf(network, 'node-type-1')).toBeGreaterThan(0);
      expect(countOf(network, 'node-type-2')).toBeGreaterThan(0);
    }
  });

  it('generated Composer edges satisfy endpoint rules', () => {
    const network = generate('edge-type-1');
    expect(network.edges).toHaveLength(
      countOf(network, 'node-type-1') * countOf(network, 'node-type-2'),
    );
    expect(validateNetworkAgainstEndpointRules(network, codebook)).toEqual([]);
  });

  it('counts a reciprocal Composer pair as two edges', () => {
    const network = generate('edge-type-2');
    const nodeCount = network.nodes.length;
    expect(nodeCount).toBeGreaterThan(1);
    // Every ordered pair of a directed type is joined, so each pair of nodes
    // is joined in both directions.
    expect(network.edges).toHaveLength(nodeCount * (nodeCount - 1));
    const [edge] = network.edges;
    expect(
      network.edges.some(
        (other) => other.from === edge?.to && other.to === edge?.from,
      ),
    ).toBe(true);
  });
});

describe('a census showing several node types', () => {
  const codebook = makeCodebook({
    node: {
      'node-type-1': {
        color: 'node-color-seq-1',
        variables: { 'var-name': { name: 'Name', type: 'text' } },
      },
      'node-type-2': {
        color: 'node-color-seq-2',
        variables: { 'var-name-2': { name: 'Place', type: 'text' } },
      },
    },
    edge: {
      'edge-type-1': {
        color: 'edge-color-seq-1',
        variables: {},
        directed: true,
        endpointRules: [
          { sourceType: 'node-type-1', targetType: 'node-type-2' },
        ],
      },
      'edge-type-2': {
        color: 'edge-color-seq-2',
        variables: {},
        directed: true,
      },
    },
  });
  const generator = (id: string, type: string) =>
    makeNameGeneratorStage({
      id,
      subject: { entity: 'node', types: [type] },
      prompts: [{ id: `${id}-prompt`, text: en('Add people') }],
      behaviours: { minNodes: 3, maxNodes: 3 },
    });
  const generators = [
    generator('people', 'node-type-1'),
    generator('places', 'node-type-2'),
  ];
  const typeOf = (network: { nodes: NcNode[] }) =>
    new Map(
      network.nodes.map((node) => [node[entityPrimaryKeyProperty], node.type]),
    );
  const tuplesOf = (metadata: unknown): unknown[][] =>
    Array.isArray(metadata) ? metadata.filter(Array.isArray) : [];
  const pairKey = (from: unknown, to: unknown) =>
    `${String(from)}>${String(to)}`;

  it('directed census metadata keeps source and target order', () => {
    const census = makeDyadCensusStage({
      id: testId('stage-dc'),
      prompts: [
        {
          id: testId('prompt-dc'),
          text: en('Pair'),
          createEdge: 'edge-type-2',
          nodeTypes: ['node-type-1'],
        },
      ],
    });
    const { stageMetadata, network } = generateNetwork({
      ...ENGLISH_FORMS,
      codebook,
      stages: [generators[0]!, census],
      seed: 11,
      config: { censusEdgeProbability: { min: 0.5, max: 0.5 } },
    });

    // Three people give three pairs, each asked in both directions.
    const tuples = tuplesOf(stageMetadata?.[1]);
    expect(tuples).toHaveLength(6);
    const asked = new Set(tuples.map(([, from, to]) => pairKey(from, to)));
    for (const [, from, to] of tuples) {
      expect(asked.has(pairKey(to, from))).toBe(true);
    }
    // Some pair is answered differently in its two directions, so a swap
    // of source and target would show below.
    expect(
      tuples.some(([, from, to, answer]) =>
        tuples.some(([, f, t, a]) => f === to && t === from && a !== answer),
      ),
    ).toBe(true);
    // A yes names its edge's source first.
    const edges = new Set(network.edges.map(({ from, to }) => `${from}>${to}`));
    for (const [, from, to, answer] of tuples) {
      expect(edges.has(pairKey(from, to))).toBe(answer);
    }
    expect(StageMetadataSchema.safeParse(stageMetadata).success).toBe(true);
  });

  it.each(['DyadCensus', 'TieStrengthCensus'] as const)(
    'generated census edges satisfy endpoint rules (%s)',
    (type) => {
      const make =
        type === 'DyadCensus'
          ? makeDyadCensusStage
          : makeTieStrengthCensusStage;
      const census = make({
        id: testId(`stage-${type}`),
        prompts: [
          {
            id: testId(`prompt-${type}`),
            text: en('Pair'),
            createEdge: 'edge-type-1',
            nodeTypes: ['node-type-1', 'node-type-2'],
            ...(type === 'TieStrengthCensus' && {
              negativeLabel: en('Not at all'),
            }),
          },
        ],
      });
      const { stageMetadata, network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [...generators, census],
        seed: 7,
        config: { censusEdgeProbability: { min: 1, max: 1 } },
      });

      // Every allowed ordered pair is joined: three people to three places,
      // and nothing between two people, two places, or from a place.
      expect(network.edges).toHaveLength(9);
      expect(validateNetworkAgainstEndpointRules(network, codebook)).toEqual(
        [],
      );
      const types = typeOf(network);
      for (const edge of network.edges) {
        expect([types.get(edge.from), types.get(edge.to)]).toEqual([
          'node-type-1',
          'node-type-2',
        ]);
      }
      for (const [, from, to] of tuplesOf(stageMetadata?.[2])) {
        expect([types.get(String(from)), types.get(String(to))]).toEqual([
          'node-type-1',
          'node-type-2',
        ]);
      }
    },
  );

  /**
   * With every type both focal and listed, the focal role changes which node
   * of each pair the participant sees as focal, not which ordered pairs
   * exist, so the endpoint rules alone set the direction of every edge.
   */
  it('One-to-Many on two node types follows the endpoint rules whatever its focal role', () => {
    const census = (
      focalRole: 'target' | undefined,
    ): Extract<Stage, { type: 'OneToManyDyadCensus' }> => ({
      id: testId('stage-otm'),
      label: 'One to many',
      type: 'OneToManyDyadCensus',
      prompts: [
        {
          id: testId('prompt-otm'),
          text: en('Who goes here?'),
          createEdge: 'edge-type-1',
          focalTypes: ['node-type-2', 'node-type-1'],
          listedTypes: ['node-type-2', 'node-type-1'],
          ...(focalRole === undefined ? {} : { focalRole }),
        },
      ],
    });
    const generate = (focalRole: 'target' | undefined) =>
      generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [...generators, census(focalRole)],
        seed: 3,
        config: { censusEdgeProbability: { min: 1, max: 1 } },
      });
    // Node and edge ids are random, so each edge is named by the positions of
    // its nodes in the generated node list.
    const pairs = ({ network }: ReturnType<typeof generate>) => {
      const position = new Map(
        network.nodes.map((node, index) => [node._uid, index]),
      );
      return network.edges.map((edge) => [
        position.get(edge.from),
        position.get(edge.to),
      ]);
    };
    const asTarget = generate('target');

    // Every allowed ordered pair is joined: three people to three places,
    // and nothing between two people, two places, or from a place.
    expect(asTarget.network.edges).toHaveLength(9);
    const types = typeOf(asTarget.network);
    for (const edge of asTarget.network.edges) {
      expect([types.get(edge.from), types.get(edge.to)]).toEqual([
        'node-type-1',
        'node-type-2',
      ]);
    }
    expect(
      validateNetworkAgainstEndpointRules(asTarget.network, codebook),
    ).toEqual([]);
    expect(pairs(generate(undefined))).toEqual(pairs(asTarget));
  });

  /**
   * A One-to-Many prompt asks only about the edges of its focal nodes, at the
   * end of the edge that the prompt's focal role names, so no other pair gets
   * an edge.
   */
  it.each([
    [undefined, 'from'],
    ['target', 'to'],
  ] as const)(
    'One-to-Many with focal role %s joins only the pairs of its focal type',
    (focalRole, focalEnd) => {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [
          ...generators,
          {
            id: testId('stage-otm-focal'),
            label: 'One to many',
            type: 'OneToManyDyadCensus',
            prompts: [
              {
                id: testId('prompt-otm-focal'),
                text: en('Who does this place send people to?'),
                createEdge: 'edge-type-2',
                focalTypes: ['node-type-2'],
                listedTypes: ['node-type-1', 'node-type-2'],
                ...(focalRole === undefined ? {} : { focalRole }),
              },
            ],
          },
        ],
        seed: 3,
        config: { censusEdgeProbability: { min: 1, max: 1 } },
      });

      // Each of three places is joined to three people and two other places.
      expect(network.edges).toHaveLength(15);
      const types = typeOf(network);
      for (const edge of network.edges) {
        expect(types.get(edge[focalEnd])).toBe('node-type-2');
      }
    },
  );
});
