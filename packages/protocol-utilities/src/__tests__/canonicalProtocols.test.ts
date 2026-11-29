import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  analyzeProtocolLocalization,
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';

// packages/protocols is a data-only package with no test runner, so its
// sources are read by relative path from here.
const protocolsRoot = path.resolve(import.meta.dirname, '../../../protocols');

// Kept at schema 8 so the v8 to v9 migration is exercised against real input.
const MIGRATION_FIXTURES = new Set([
  path.join('e2e', 'fresco-release-test', 'protocol.json'),
  path.join('e2e', 'fresco-release-test-migration', 'protocol.json'),
  path.join('e2e', 'release-smoke-schema8', 'protocol.json'),
]);

const sources = readdirSync(protocolsRoot, {
  recursive: true,
  encoding: 'utf8',
})
  .filter(
    (file) =>
      path.basename(file) === 'protocol.json' && !MIGRATION_FIXTURES.has(file),
  )
  .toSorted();

describe('canonical protocol sources', () => {
  it('finds the sources', () => {
    expect(sources.length).toBeGreaterThan(0);
  });

  describe.each(sources)('%s', (source) => {
    const raw: unknown = JSON.parse(
      readFileSync(path.join(protocolsRoot, source), 'utf8'),
    );

    it('is a valid schema-9 protocol with every string translated', async () => {
      const result = await CurrentProtocolSchema.safeParseAsync(raw);
      expect(result.error?.issues ?? []).toEqual([]);
      if (!result.success) return;
      expect(analyzeProtocolLocalization(result.data)).toEqual([]);
    });
  });
});

const parsedSource = async (source: string) =>
  CurrentProtocolSchema.parseAsync(
    JSON.parse(readFileSync(path.join(protocolsRoot, source), 'utf8')),
  );

const isDirected = (protocol: CurrentProtocol, edgeType: string | undefined) =>
  edgeType !== undefined &&
  protocol.codebook.edge?.[edgeType]?.directed === true;

const hasEndpointRules = (protocol: CurrentProtocol, edgeType: string) =>
  (protocol.codebook.edge?.[edgeType]?.endpointRules?.length ?? 0) > 0;

/**
 * The behaviours a canonical protocol is there to exercise, each named so a
 * failure says which one an edit took away.
 */
const missingFeatures = (
  protocol: CurrentProtocol,
  features: Record<string, (protocol: CurrentProtocol) => boolean>,
) =>
  Object.entries(features)
    .filter(([, present]) => !present(protocol))
    .map(([name]) => name);

const sociogramsOf = (protocol: CurrentProtocol) =>
  protocol.stages.flatMap((stage) =>
    stage.type === 'Sociogram' ? [stage] : [],
  );

/** The layouts in which a Sociogram over every one of `types` sets positions. */
const layoutsPlacing = (protocol: CurrentProtocol, types: readonly string[]) =>
  new Set(
    sociogramsOf(protocol)
      .filter(
        (stage) =>
          types.every((type) => stage.subject.types.includes(type)) &&
          (stage.behaviours?.automaticLayout === true ||
            stage.prompts.some((prompt) => prompt.task === 'layout')),
      )
      .map((stage) => stage.layout),
  );

const hasDirectedDyadCensus = (protocol: CurrentProtocol) =>
  protocol.stages.some(
    (stage) =>
      stage.type === 'DyadCensus' &&
      stage.prompts.some((prompt) => isDirected(protocol, prompt.createEdge)),
  );

const DEVELOPMENT_FEATURES: Record<
  string,
  (protocol: CurrentProtocol) => boolean
> = {
  'a directed edge type with endpoint rules, created by a Sociogram connect prompt and a Network Composer edge entry':
    (protocol) =>
      Object.keys(protocol.codebook.edge ?? {}).some(
        (edgeType) =>
          isDirected(protocol, edgeType) &&
          hasEndpointRules(protocol, edgeType) &&
          sociogramsOf(protocol).some((stage) =>
            stage.prompts.some(
              (prompt) =>
                prompt.task === 'connect' && prompt.edges.create === edgeType,
            ),
          ) &&
          protocol.stages.some(
            (stage) =>
              stage.type === 'NetworkComposer' &&
              (stage.edges ?? []).some(
                (entry) => entry.subject.type === edgeType,
              ),
          ),
      ),
  'a Sociogram over several node types with layout, highlight (one entry per type) and connect prompts':
    (protocol) =>
      sociogramsOf(protocol).some((stage) => {
        const { types } = stage.subject;
        if (types.length < 2) return false;
        const tasks = new Set(stage.prompts.map((prompt) => prompt.task));
        const highlightsEveryType = stage.prompts.some(
          (prompt) =>
            prompt.task === 'highlight' &&
            types.every((type) =>
              prompt.highlight.some((entry) => entry.type === type),
            ),
        );
        return (
          tasks.has('layout') && tasks.has('connect') && highlightsEveryType
        );
      }),
  'a Dyad Census prompt on a directed edge type': hasDirectedDyadCensus,
  'a One-to-Many Dyad Census prompt on a directed edge type with focalRole "target"':
    (protocol) =>
      protocol.stages.some(
        (stage) =>
          stage.type === 'OneToManyDyadCensus' &&
          stage.prompts.some(
            (prompt) =>
              prompt.focalRole === 'target' &&
              isDirected(protocol, prompt.createEdge),
          ),
      ),
  'a Network Composer with several node entries': (protocol) =>
    protocol.stages.some(
      (stage) => stage.type === 'NetworkComposer' && stage.nodes.length > 1,
    ),
  'a Narrative over several node types showing a layout that a Sociogram over those types sets':
    (protocol) =>
      protocol.stages.some((stage) => {
        if (stage.type !== 'Narrative') return false;
        const { types } = stage.subject;
        if (types.length < 2) return false;
        const placed = layoutsPlacing(protocol, types);
        return stage.presets.some((preset) => placed.has(preset.layout));
      }),
};

const SAMPLE_FEATURES: Record<string, (protocol: CurrentProtocol) => boolean> =
  {
    'a Dyad Census prompt on a directed edge type': hasDirectedDyadCensus,
  };

describe('the behaviours the canonical protocols exercise', () => {
  it('the development protocol has every one', async () => {
    const protocol = await parsedSource(
      path.join('development', 'protocol.json'),
    );
    expect(missingFeatures(protocol, DEVELOPMENT_FEATURES)).toEqual([]);
  });

  it('the sample protocol has every one', async () => {
    const protocol = await parsedSource(path.join('sample', 'protocol.json'));
    expect(missingFeatures(protocol, SAMPLE_FEATURES)).toEqual([]);
  });
});
