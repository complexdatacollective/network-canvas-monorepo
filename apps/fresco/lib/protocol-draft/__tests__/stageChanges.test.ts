import { describe, expect, it } from 'vitest';

import { migrateProtocol } from '@codaco/protocol-validation';
import schema8Protocol from '@codaco/protocols/e2e/release-smoke-schema8/protocol.json';

import { stageChanges } from '../stageChanges';

const legacy = (stages: object[]) => ({ schemaVersion: 8, stages });
const sociogram = (...layouts: (string | undefined)[]) => ({
  id: 'closeness',
  type: 'Sociogram',
  label: 'Closeness',
  prompts: layouts.map((layoutVariable) => ({ layout: { layoutVariable } })),
});

describe('the stages that an upgrade changes', () => {
  it('counts the layouts as the migration separates them', () => {
    const count = (...layouts: (string | undefined)[]) =>
      stageChanges(legacy([sociogram(...layouts)]));
    expect(count('a', 'a')).toEqual([]);
    expect(count(undefined, 'a', undefined)).toEqual([]);
    expect(count('a', undefined, 'b', 'a')).toEqual([
      { kind: 'layouts', stage: 'Closeness', count: 3 },
    ]);
  });

  it('counts the layouts when a prompt has no layout', () => {
    const variable = (name: string) => ({ name, type: 'layout' });
    const protocol = {
      name: 'Friends',
      schemaVersion: 8,
      codebook: {
        node: {
          person: {
            name: 'Person',
            color: 'node-color-seq-1',
            shape: { default: 'circle' },
            variables: { near: variable('Near'), far: variable('Far') },
          },
        },
        edge: {},
        ego: {},
      },
      stages: [
        {
          id: 'closeness',
          type: 'Sociogram',
          label: 'Closeness',
          subject: { entity: 'node', type: 'person' },
          background: { concentricCircles: 3 },
          prompts: [
            { id: '1', text: 'One', layout: { layoutVariable: 'near' } },
            { id: '2', text: 'Two' },
            { id: '3', text: 'Three', layout: { layoutVariable: 'far' } },
          ],
        },
      ],
    };
    const { stages } = migrateProtocol(protocol, 9, { dataFileColumns: {} });
    const separated = stages.filter(({ type }) => type === 'Sociogram');
    expect(separated).toHaveLength(2);
    expect(stageChanges(protocol)).toEqual([
      { kind: 'layouts', stage: 'Closeness', count: separated.length },
    ]);
  });

  it('names an introduction, but not that of an Ego Form', () => {
    const introductionPanel = { title: 'Welcome', text: 'Hello' };
    const stage = (type: string) => ({
      id: type,
      type,
      label: type,
      introductionPanel,
    });
    expect(
      stageChanges(legacy([stage('AlterForm'), stage('EgoForm')])),
    ).toEqual([{ kind: 'introduction', stage: 'AlterForm' }]);
  });

  it('describes each stage that the migration adds to a protocol', () => {
    const migrated = migrateProtocol(schema8Protocol, 9, {
      dataFileColumns: {},
      suppliedAssetIds: Object.keys(schema8Protocol.assetManifest),
    });
    const changes = stageChanges(legacy(schema8Protocol.stages));
    const added = changes.reduce(
      (sum, change) =>
        sum +
        (change.kind === 'layouts'
          ? change.count - 1
          : change.kind === 'introduction'
            ? 1
            : 0),
      0,
    );
    // The migration also adds a Finish Screen.
    expect(migrated.stages).toHaveLength(
      schema8Protocol.stages.length + added + 1,
    );
  });
});
