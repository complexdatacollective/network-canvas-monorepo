/*
 * The previous-wave roster (host/src/redcap/previousWave.ts) when stages of
 * two node types use the same placeholder resource: each stage is given the
 * people of its own node type.
 *
 *   node --test host/scripts/previous-wave.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildPlan } from '../src/redcap/perTypeInstruments.ts';
import {
  perTypePreviousWaveRosters,
  previousWaveRosterFor,
} from '../src/redcap/previousWave.ts';
import type { RebuiltNetwork } from '../src/redcap/rowsToNetwork.ts';
import type { MappableProtocol } from '../src/redcap/storageDesign.ts';

const name = { name: 'name', type: 'text' };
const codebook = {
  node: {
    people: { name: 'People', variables: { personName: name } },
    organizations: { name: 'Organizations', variables: { orgName: name } },
  },
} satisfies MappableProtocol['codebook'];
const plan = buildPlan({ codebook }, { hostInstrument: 'interview' });

const previous: RebuiltNetwork = {
  ego: { _uid: 'ego', attributes: {} },
  nodes: [
    { _uid: 'ana', type: 'people', attributes: { personName: 'Ana' } },
    { _uid: 'acme', type: 'organizations', attributes: { orgName: 'Acme' } },
  ],
  edges: [],
};

const protocol = {
  stages: [
    {
      id: 's1',
      type: 'NameGeneratorRoster',
      subject: { entity: 'node', types: ['people'] },
      dataSource: 'wave',
    },
    {
      id: 's2',
      type: 'NameGenerator',
      subject: { entity: 'node', types: ['organizations'] },
      panels: [{ id: 'p1', dataSource: 'wave' }],
    },
  ],
  assets: [
    {
      assetId: 'wave',
      name: 'Previous wave',
      type: 'network',
      source: 'nc-previous-wave.json',
    },
    { assetId: 'other', name: 'Other', type: 'network', source: 'a.json' },
  ],
};

test('stages of two node types that share the placeholder each get their own people', () => {
  const runtime = perTypePreviousWaveRosters(protocol);
  const [people, organizations] = runtime.stages;
  const sources = [people!.dataSource!, organizations!.panels![0]!.dataSource!];
  // Each request is answered as App.tsx answers it.
  const rosters = sources.map((assetId) =>
    previousWaveRosterFor(runtime.stages, assetId, plan, previous).nodes.map(
      (n) => n._uid,
    ),
  );
  assert.deepEqual(rosters, [['ana'], ['acme']]);
  // Each resource that a stage asks for is in the protocol, as a
  // previous-wave resource.
  for (const assetId of sources)
    assert.equal(
      runtime.assets.find((a) => a.assetId === assetId)?.source,
      'nc-previous-wave.json',
    );
  assert.ok(runtime.assets.some((a) => a.assetId === 'other'));
});

test('a placeholder that one node type uses is left as it is', () => {
  const single = { ...protocol, stages: protocol.stages.slice(0, 1) };
  assert.equal(perTypePreviousWaveRosters(single), single);
});
