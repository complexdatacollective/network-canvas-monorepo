import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { withTestIds } from '../../../__tests__/testIds.ts';
import { collectEntityTypeReferencesFromSchema } from '../../../utils/collectEntityAttributeReferences.ts';
import validateProtocol from '../../../validation/validate-protocol.ts';
import { ProtocolStructureSchema } from '../protocol-structure.ts';
import { completeProtocol } from './complete-localized-protocol.ts';

type Protocol = ReturnType<typeof completeProtocol>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// The complete protocol, with each of its Sociogram's prompts a connect task
// creating `knows` edges, so that every stage type that draws, creates or asks
// about edges names an edge type.
const baseProtocol = () => {
  const protocol = completeProtocol();
  const stages: unknown[] = protocol.stages;
  for (const stage of stages) {
    if (!isRecord(stage) || stage.type !== 'Sociogram') continue;
    const { prompts } = stage;
    if (!Array.isArray(prompts)) continue;
    for (const prompt of prompts) {
      if (!isRecord(prompt)) continue;
      prompt.task = 'connect';
      prompt.edges = { create: 'knows' };
      delete prompt.highlight;
    }
  }
  return protocol;
};

const withEdgeTypeSettings = (
  protocol: Protocol,
  edgeType: string,
  settings: Record<string, unknown>,
) => {
  const edgeTypes: Record<string, unknown> = protocol.codebook.edge;
  const definition = edgeTypes[edgeType];
  if (!isRecord(definition)) throw new Error(`No edge type ${edgeType}`);
  Object.assign(definition, settings);
  return protocol;
};

// Each issue as `<stage type> <path below the stage>: <message>`, so a list of
// them reads the same however the fixture orders its stages.
const describedIssuesOf = async (protocol: Protocol) => {
  const result = await validateProtocol(withTestIds(protocol));
  if (result.success) return [];
  return result.error.issues.map(({ path, message }) => {
    const [root, index, ...rest] = path;
    const stage =
      root === 'stages' && typeof index === 'number'
        ? protocol.stages[index]?.type
        : String(root);
    return `${stage} ${rest.map(String).join('.')}: ${message}`;
  });
};

// The runtime (non-type) module specifiers a source file loads: imports,
// side-effect imports and re-exports. A dynamic import is reported as
// `import()`, since its specifier need not be a literal.
const runtimeImports = (relativePath: string) => {
  const source = readFileSync(
    fileURLToPath(new URL(relativePath, import.meta.url)),
    'utf8',
  );
  return [
    ...[
      ...source.matchAll(
        /^(?:import|export)\s+(?!type\b)(?:[^;'"]*?from\s+)?['"]([^'"]+)['"];?/gm,
      ),
    ].map((match) => match[1]),
    ...(/\bimport\s*\(/.test(source) ? ['import()'] : []),
  ];
};

describe('the Family Pedigree edge type in a whole protocol', () => {
  it('accepts the protocol with undirected edge types and no rules', async () => {
    expect(await describedIssuesOf(baseProtocol())).toEqual([]);
  });

  it('names an edge type on every stage type that uses one, and `knows` on all but the Family Pedigree', () => {
    const protocol = baseProtocol();
    const edgeTypesByStage = new Map<string, Set<string>>();
    for (const hit of collectEntityTypeReferencesFromSchema(
      ProtocolStructureSchema,
      protocol,
    )) {
      const [root, index] = hit.path;
      if (hit.entity !== 'edge' || root !== 'stages') continue;
      if (typeof index !== 'number') continue;
      const stageType = protocol.stages[index]?.type ?? '';
      const types = edgeTypesByStage.get(stageType) ?? new Set();
      types.add(hit.typeId);
      edgeTypesByStage.set(stageType, types);
    }
    expect(
      Object.fromEntries(
        [...edgeTypesByStage].map(([stage, types]) => [stage, [...types]]),
      ),
    ).toEqual({
      Sociogram: ['knows'],
      Narrative: ['knows'],
      DyadCensus: ['knows'],
      OneToManyDyadCensus: ['knows'],
      TieStrengthCensus: ['knows'],
      NetworkComposer: ['knows'],
      AlterEdgeForm: ['knows'],
      FamilyPedigree: ['family'],
    });
  });

  it('reports a directed pedigree edge type once, at the stage’s edge type', async () => {
    const protocol = withEdgeTypeSettings(baseProtocol(), 'family', {
      directed: true,
    });
    expect(await describedIssuesOf(protocol)).toEqual([
      'FamilyPedigree edgeConfiguration.type: Edge type "Family" is directed. A Family Pedigree needs an undirected edge type.',
    ]);
  });

  it('reports endpoint rules that leave out the pedigree’s node type to itself', async () => {
    const protocol = withEdgeTypeSettings(baseProtocol(), 'family', {
      endpointRules: [{ sourceType: 'relative', targetType: 'person' }],
    });
    expect(await describedIssuesOf(protocol)).toEqual([
      'FamilyPedigree edgeConfiguration.type: Edge type "Family" does not allow connections between two "Relative" nodes, which a Family Pedigree draws.',
    ]);
  });

  it('accepts endpoint rules that let the pedigree’s node type connect to itself', async () => {
    const protocol = withEdgeTypeSettings(baseProtocol(), 'family', {
      endpointRules: [
        { sourceType: 'person', targetType: 'relative' },
        { sourceType: 'relative', targetType: 'relative' },
      ],
    });
    expect(await describedIssuesOf(protocol)).toEqual([]);
  });

  it('reports both problems of a directed edge type whose rules leave the pedigree out', async () => {
    const protocol = withEdgeTypeSettings(baseProtocol(), 'family', {
      directed: true,
      endpointRules: [{ sourceType: 'person', targetType: 'person' }],
    });
    expect(await describedIssuesOf(protocol)).toEqual([
      'FamilyPedigree edgeConfiguration.type: Edge type "Family" is directed. A Family Pedigree needs an undirected edge type.',
      'FamilyPedigree edgeConfiguration.type: Edge type "Family" does not allow connections between two "Relative" nodes, which a Family Pedigree draws.',
    ]);
  });

  it('lets every stage but the Family Pedigree use a directed edge type with endpoint rules', async () => {
    const protocol = withEdgeTypeSettings(baseProtocol(), 'knows', {
      directed: true,
      endpointRules: [{ sourceType: 'person', targetType: 'person' }],
    });
    expect(await describedIssuesOf(protocol)).toEqual([]);
  });
});

describe('stage capabilities', () => {
  // The module must be a leaf: `common/subjects.ts` imports it while the
  // stage schemas are still being defined, so loading it first must not reach
  // back into a stage schema that is not yet initialised.
  it('importing stage-capabilities first does not throw', async () => {
    vi.resetModules();
    const capabilities = await import('../stage-capabilities.ts');
    const schema = await import('../schema.ts');
    expect(capabilities.nodeTypeCapabilityOf('FamilyPedigree')).toBe('single');
    expect(schema.ProtocolSchemaV9).toBeDefined();
  });

  it('imports nothing at runtime, and the edge type rules only edge identity', () => {
    expect(runtimeImports('../stage-capabilities.ts')).toEqual([]);
    expect(runtimeImports('../../../utils/edgeTypeRules.ts')).toEqual([
      '@codaco/shared-consts/edge-identity',
    ]);
  });
});
