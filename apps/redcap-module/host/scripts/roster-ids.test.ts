/*
 * Roster IDs with the build's nc-roster-ids patch (host/rosterIds.ts): only a
 * row of the previous-wave roster keeps its `_uid`, and only when the roster
 * is read for that row's node type. Every other row gets the runtime's ID,
 * which names the node type, so one roster read for two node types never
 * gives two nodes the same ID.
 *
 *   node --test host/scripts/roster-ids.test.ts
 *
 * The runtime's loadExternalData.ts is loaded from source with the patch
 * applied, as the build applies it. (Its relative imports have no
 * extension, which Node's own loader needs, so the hooks below add `.ts`.)
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { isRosterIdsTarget, patchRosterIds } from '../rosterIds.ts';
import { buildPlan } from '../src/redcap/perTypeInstruments.ts';
import { previousWaveRoster } from '../src/redcap/previousWave.ts';
import type { RebuiltNetwork } from '../src/redcap/rowsToNetwork.ts';
import type { MappableProtocol } from '../src/redcap/storageDesign.ts';

registerHooks({
  resolve(specifier, context, nextResolve) {
    const parent = context.parentURL;
    if (
      parent?.endsWith('.ts') &&
      specifier.startsWith('.') &&
      !/\.[cm]?[jt]sx?$/.test(specifier)
    ) {
      const url = new URL(`${specifier}.ts`, parent);
      if (existsSync(fileURLToPath(url))) return nextResolve(url.href, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    const loaded = nextLoad(url, context);
    if (!isRosterIdsTarget(url)) return loaded;
    const source =
      typeof loaded.source === 'string'
        ? loaded.source
        : new TextDecoder().decode(loaded.source);
    return { ...loaded, source: patchRosterIds(source) };
  },
});

const { makeVariableUUIDReplacer } =
  await import('../../../../packages/interview/src/utils/loadExternalData.ts');

const protocol = {
  codebook: {
    node: {
      person: {
        name: 'Person',
        variables: { personName: { name: 'name', type: 'text' } },
      },
      place: {
        name: 'Place',
        variables: { placeName: { name: 'name', type: 'text' } },
      },
    },
  },
} satisfies MappableProtocol;

// The same node types, as the runtime's codebook type describes them.
const codebook: Parameters<typeof makeVariableUUIDReplacer>[0] = {
  node: {
    person: {
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: {
        personName: { name: 'name', type: 'text' },
      },
    },
    place: {
      name: 'Place',
      color: 'node-color-seq-2',
      shape: { default: 'circle' },
      variables: {
        placeName: { name: 'name', type: 'text' },
      },
    },
  },
};

const uids = (rows: Record<string, unknown>[], type: string) =>
  rows.map(makeVariableUUIDReplacer(codebook, type)).map((n) => n._uid);

test('an ordinary roster read for two node types gives distinct IDs', () => {
  // A roster file that supplies its own `_uid` values.
  const rows = [
    { _uid: 'row-1', attributes: { name: 'Alex' } },
    { _uid: 'row-2', attributes: { name: 'Sam' } },
  ];
  const people = uids(rows, 'person');
  const places = uids(rows, 'place');
  assert.equal(new Set([...people, ...places]).size, 4);
  assert.ok(
    people.every((id) => id.startsWith('person_')),
    people.join(),
  );
  assert.ok(
    places.every((id) => id.startsWith('place_')),
    places.join(),
  );
});

test('a previous-wave roster keeps the IDs of the previous wave', () => {
  const plan = buildPlan(protocol, { hostInstrument: 'interview' });
  const previous: RebuiltNetwork = {
    ego: { _uid: 'ego-1', attributes: {} },
    nodes: [
      {
        _uid: 'wave1-alex',
        type: 'person',
        attributes: { personName: 'Alex' },
      },
      { _uid: 'wave1-sam', type: 'person', attributes: { personName: 'Sam' } },
      { _uid: 'wave1-park', type: 'place', attributes: { placeName: 'Park' } },
    ],
    edges: [],
  };
  const roster = previousWaveRoster(plan, previous, 'person');
  assert.deepEqual(uids(roster.nodes, 'person'), ['wave1-alex', 'wave1-sam']);
  // Read for another node type, the same rows get that type's own IDs.
  const asPlaces = uids(roster.nodes, 'place');
  assert.ok(
    asPlaces.every((id) => id.startsWith('place_')),
    asPlaces.join(),
  );
});
