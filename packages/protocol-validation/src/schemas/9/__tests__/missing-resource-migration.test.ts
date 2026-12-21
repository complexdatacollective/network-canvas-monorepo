import { describe, expect, it } from 'vitest';

import { readableDataFiles } from '../../../__tests__/dataFiles.ts';
import { MigrationResourceError } from '../../../migration/errors.ts';
import { migrateProtocol } from '../../../migration/migrate-protocol.ts';
import { valueAt } from '../../../utils/protocolObjectIdRewrite.ts';
import { completeProtocol } from './complete-localized-protocol.ts';
import { asSchema8Protocol } from './schema-8-protocol.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// The complete fixture as schema 8 held it.
const schema8 = () => asSchema8Protocol(completeProtocol());

const stageOfType = (protocol: unknown, type: string) => {
  const stages = valueAt(protocol, ['stages']);
  const stage = Array.isArray(stages)
    ? stages.find((candidate) => isRecord(candidate) && candidate.type === type)
    : undefined;
  if (!isRecord(stage)) throw new Error(`No ${type} stage`);
  return stage;
};

const recordIn = (record: Record<string, unknown>, key: string) => {
  const value = record[key];
  if (!isRecord(value)) throw new Error(`No record ${key}`);
  return value;
};

/**
 * Why the migration of `document` is refused, or an error when it is not, by
 * a host that has every file of `document` but those `notSupplied`, and that
 * read every data file.
 */
const refusalOf = (document: unknown, notSupplied: readonly string[] = []) => {
  const resources = readableDataFiles(document);
  try {
    migrateProtocol(document, 9, {
      ...resources,
      suppliedAssetIds: resources.suppliedAssetIds.filter(
        (id) => !notSupplied.includes(id),
      ),
    });
  } catch (error) {
    if (error instanceof MigrationResourceError) return error.problem;
    throw error;
  }
  throw new Error('The migration was not refused');
};

// A protocol whose stage uses a file that it does not include is not valid,
// so the migration refuses it, naming the stage and the file, rather than
// leaving the file out or failing without saying which file is missing.
describe('a stage that uses a file that the protocol does not include, in the 8 to 9 migration', () => {
  it('migrates the fixture, whose stages use only files that it includes', () => {
    const document = schema8();
    expect(() =>
      migrateProtocol(document, 9, readableDataFiles(document)),
    ).not.toThrow();
  });

  it.each([
    [
      'the background image of a Sociogram stage',
      'Sociogram',
      'Sociogram',
      (stage: Record<string, unknown>) => {
        recordIn(stage, 'background').image = 'gone';
      },
    ],
    [
      'the background image of a Narrative stage',
      'Narrative',
      'Narrative',
      (stage: Record<string, unknown>) => {
        stage.background = { image: 'gone' };
      },
    ],
    [
      'the map token of a Geospatial stage',
      'Geospatial',
      'Map',
      (stage: Record<string, unknown>) => {
        recordIn(stage, 'mapOptions').tokenAssetId = 'gone';
      },
    ],
    [
      'the map data source of a Geospatial stage',
      'Geospatial',
      'Map',
      (stage: Record<string, unknown>) => {
        recordIn(stage, 'mapOptions').dataSourceAssetId = 'gone';
      },
    ],
  ])('refuses a protocol when %s is missing', (_case, type, name, change) => {
    const document = schema8();
    change(stageOfType(document, type));
    expect(refusalOf(document)).toEqual({
      kind: 'missing',
      file: 'gone',
      place: { kind: 'stage', stage: name },
    });
  });

  // A host that is given columns for a file that the manifest does not
  // include still has a protocol that refers to a file that it does not have.
  it('names the side panel whose data file is not in the manifest, even when its columns are given', () => {
    const document = schema8();
    const panels = stageOfType(document, 'NameGenerator').panels;
    if (!Array.isArray(panels)) throw new Error('No panels');
    const panel = panels.find(
      (candidate) => isRecord(candidate) && candidate.dataSource === 'roster',
    );
    if (!isRecord(panel)) throw new Error('No panel that reads the roster');
    panel.dataSource = 'gone';
    expect(refusalOf(document)).toEqual({
      kind: 'missing',
      file: 'gone',
      place: { kind: 'panel', stage: 'Name people', panel: 'From the roster' },
    });
  });

  it('names the stage of an Information page whose item names a file missing from the manifest', () => {
    const document = schema8();
    const stages = valueAt(document, ['stages']);
    if (!Array.isArray(stages)) throw new Error('No stages');
    stages.push({
      id: 'missing-file-page',
      type: 'Information',
      label: 'Welcome',
      title: 'Welcome',
      items: [{ id: 'item', type: 'asset', content: 'gone' }],
    });
    expect(refusalOf(document)).toEqual({
      kind: 'missing',
      file: 'gone',
      place: { kind: 'stage', stage: 'Welcome' },
    });
  });
});

// A file that the protocol's resources list but that the host does not have,
// such as a file missing from the .netcanvas archive, is refused in the same
// way as a file that the resources do not list, so that a migrated protocol
// never opens with a file missing.
describe('a file that the host does not have, in the 8 to 9 migration', () => {
  it.each([
    ['the image of an Information page', 'img', 'img.png', 'Welcome'],
    ['the map file of a Geospatial stage', 'map', 'map.geojson', 'Map'],
  ])(
    'refuses a protocol without %s, naming the stage and the file',
    (_case, assetId, file, stage) => {
      expect(refusalOf(schema8(), [assetId])).toEqual({
        kind: 'missing',
        file,
        place: { kind: 'stage', stage },
      });
    },
  );

  it('names the side panel whose data file the host does not have, even when its columns are given', () => {
    expect(refusalOf(schema8(), ['roster'])).toEqual({
      kind: 'missing',
      file: 'roster.csv',
      place: { kind: 'panel', stage: 'Name people', panel: 'From the roster' },
    });
  });

  it('names a file that only the resources list, when no stage uses it', () => {
    const document = schema8();
    recordIn(document, 'assetManifest').spare = {
      id: 'spare',
      type: 'video',
      name: 'Spare clip',
      source: 'spare.mp4',
    };
    expect(refusalOf(document, ['spare'])).toEqual({
      kind: 'missing',
      file: 'Spare clip',
      place: { kind: 'resources' },
    });
  });

  it('migrates a protocol that lists a file that no stage uses, when the host has it', () => {
    const document = schema8();
    recordIn(document, 'assetManifest').spare = {
      id: 'spare',
      type: 'video',
      name: 'Spare clip',
      source: 'spare.mp4',
    };
    expect(() =>
      migrateProtocol(document, 9, readableDataFiles(document)),
    ).not.toThrow();
  });

  // An API key is a value in the protocol's resources, not a file.
  it('migrates a protocol whose API key the host does not give', () => {
    const document = schema8();
    const resources = readableDataFiles(document);
    expect(() =>
      migrateProtocol(document, 9, {
        ...resources,
        suppliedAssetIds: resources.suppliedAssetIds.filter(
          (id) => id !== 'token',
        ),
      }),
    ).not.toThrow();
  });

  it('refuses a protocol with files when the host does not say which files it has', () => {
    const document = schema8();
    const { dataFileColumns } = readableDataFiles(document);
    expect(() => migrateProtocol(document, 9, { dataFileColumns })).toThrow(
      expect.objectContaining({
        name: 'MigrationResourceError',
        problem: expect.objectContaining({ kind: 'missing' }),
      }),
    );
  });
});
