import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  CurrentProtocolSchema,
  type VersionedProtocol,
  validateProtocol,
} from '../index.ts';
import { CURRENT_SCHEMA_VERSION } from '../schemas/index.ts';
import {
  edgeTypeAllowsAnyPair,
  getEndpointRules,
  isDirectedEdgeType,
} from '../utils/edgeTypeRules.ts';

// packages/protocols is a pure-data package with no test runner, so this test
// is co-located here (which already runs vitest) and reads the e2e fixture by
// relative path instead of adding a dependency for a static-file read.
const fixturePath = path.resolve(
  import.meta.dirname,
  '../../../protocols/e2e/all-interfaces/protocol.json',
);

const EXPECTED_STAGE_TYPE_COUNT = 21;

describe('all-interfaces e2e fixture', () => {
  it(`is a valid schema-${CURRENT_SCHEMA_VERSION} protocol`, async () => {
    const raw = readFileSync(fixturePath, 'utf8');
    // `JSON.parse` is typed `unknown` by @total-typescript/ts-reset; the
    // fixture is a protocol by construction, and validating it is the point.
    const protocol = JSON.parse(raw) as VersionedProtocol;
    expect(protocol.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    const result = await validateProtocol(protocol);
    expect(result.success, JSON.stringify(result.error?.issues, null, 2)).toBe(
      true,
    );
  });

  it(`covers all ${EXPECTED_STAGE_TYPE_COUNT} stage types`, () => {
    const raw = readFileSync(fixturePath, 'utf8');
    const protocol = CurrentProtocolSchema.parse(JSON.parse(raw));
    const types = new Set(protocol.stages.map((stage) => stage.type));
    expect(types.size).toBe(EXPECTED_STAGE_TYPE_COUNT);
  });

  // validateProtocol deliberately never reads asset files, so a renamed or
  // deleted fixture asset would keep this gate green while the Architect e2e
  // specs that seed the roster/geojson assets fail. Check every source-backed
  // manifest entry (apikey assets are inline `value`s with no file) resolves
  // to a real file under the fixture's assets/ directory.
  it('has a file on disk for every source-backed asset', () => {
    const raw = readFileSync(fixturePath, 'utf8');
    const protocol = CurrentProtocolSchema.parse(JSON.parse(raw));
    const assetDir = path.join(path.dirname(fixturePath), 'assets');
    for (const asset of Object.values(protocol.assetManifest ?? {})) {
      if (!('source' in asset)) continue;
      expect(
        existsSync(path.join(assetDir, asset.source)),
        `missing asset file: ${asset.source}`,
      ).toBe(true);
    }
  });

  // The Architect e2e flows, the codebook screen and the printable summary
  // baselines all seed this fixture, so it carries the directed and multiplex
  // cases they must render: a directed edge type with allowed connections, an
  // edge type whose allowed connections leave out the stages' node type, and a
  // One to Many prompt that asks about the focal node as the target.
  it('exercises directed edge types and allowed connections', () => {
    const protocol = CurrentProtocolSchema.parse(
      JSON.parse(readFileSync(fixturePath, 'utf8')),
    );
    const { codebook, stages } = protocol;
    const edgeTypes = Object.keys(codebook.edge ?? {});
    const directedRuled = edgeTypes.filter(
      (type) =>
        isDirectedEdgeType(codebook, type) &&
        (getEndpointRules(codebook, type)?.length ?? 0) > 1,
    );
    expect(
      directedRuled,
      'a directed edge type with allowed connections',
    ).not.toEqual([]);

    const person = Object.entries(codebook.node ?? {}).find(
      ([, definition]) => definition.name === 'person',
    )?.[0];
    if (!person) throw new Error('the fixture has no person node type');
    expect(
      edgeTypes.filter(
        (type) =>
          getEndpointRules(codebook, type) !== undefined &&
          !edgeTypeAllowsAnyPair(codebook, type, [person]),
      ),
      'an edge type whose allowed connections leave out person',
    ).not.toEqual([]);

    const targetPrompts = stages.flatMap((stage) =>
      stage.type === 'OneToManyDyadCensus'
        ? stage.prompts.filter(
            (prompt) =>
              prompt.focalRole === 'target' &&
              directedRuled.includes(prompt.createEdge),
          )
        : [],
    );
    expect(
      targetPrompts,
      'a One to Many prompt with focalRole "target"',
    ).not.toEqual([]);
  });
});
