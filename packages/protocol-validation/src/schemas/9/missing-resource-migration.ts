import { assetInManifest } from '../../localization/assetBlockDisplay.ts';
import {
  MigrationResourceError,
  type MigrationResourcePlace,
} from '../../migration/errors.ts';
import {
  isAssetHit,
  walkSchemaReferences,
} from '../../utils/schemaReferenceWalk.ts';
import { ProtocolSchemaV9 } from './schema.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A stage's name or a side panel's title, as a string or in the protocol's
 * default language (`defaultLocale`), trimmed; `''` when it has none.
 */
const nameIn = (value: unknown, defaultLocale: string): string => {
  const text = isRecord(value) ? value[defaultLocale] : value;
  return typeof text === 'string' ? text.trim() : '';
};

/**
 * Where the reference at `path` is: the stage whose index is its second
 * part, or a side panel of that stage. `undefined` for a reference outside
 * the stages.
 */
const placeOf = (
  protocol: Record<string, unknown>,
  path: readonly (string | number)[],
  defaultLocale: string,
): MigrationResourcePlace | undefined => {
  const [list, index, field, panelIndex] = path;
  if (list !== 'stages' || typeof index !== 'number') return undefined;
  const stage = Array.isArray(protocol.stages)
    ? protocol.stages[index]
    : undefined;
  if (!isRecord(stage)) return undefined;
  const stageName = typeof stage.label === 'string' ? stage.label.trim() : '';
  if (
    field === 'panels' &&
    typeof panelIndex === 'number' &&
    Array.isArray(stage.panels)
  ) {
    const panel = stage.panels[panelIndex];
    return {
      kind: 'panel',
      stage: stageName,
      panel: isRecord(panel) ? nameIn(panel.title, defaultLocale) : '',
    };
  }
  return { kind: 'stage', stage: stageName };
};

/**
 * The name by which a researcher knows the resource `entry`: its name, or
 * else its file name, or else its id.
 */
const fileNameOf = (entry: Record<string, unknown>, assetId: string) => {
  if (typeof entry.name === 'string' && entry.name !== '') return entry.name;
  if (typeof entry.source === 'string' && entry.source !== '') {
    return entry.source;
  }
  return assetId;
};

/**
 * Refuses the migration (`MigrationResourceError`) when the migrated
 * `protocol` names a file that it does not include: a stage uses a file that
 * is not among the protocol's resources, or the protocol's resources list a
 * file that the host does not have (`suppliedAssetIds`), such as a file that
 * is missing from the `.netcanvas` archive. A protocol that refers to a file
 * that it does not have is not valid, so the migration neither leaves the
 * reference out nor lets the protocol fail its check without saying which
 * file is missing, and a protocol that it migrates has every file that it
 * names.
 *
 * The first such file that a stage or side panel uses, in the order of the
 * stages, is named, with the stage or side panel. A file that no stage uses
 * is named as one of the protocol's resources (`resources`). Every place
 * where a schema 9 protocol names a file is found from the schema's
 * `assetReference` tags (`walkSchemaReferences`), including the files that an
 * Information page shows as blocks. A schema 8 protocol named files only on
 * its stages, so only the stages are checked.
 *
 * `suppliedAssetIds` are the ids of the resources whose files the host has
 * (`collectMigrationResources`), read defensively, as a host passes the
 * dependency untyped: a host that gives none has no files. An API key is a
 * value in the protocol's resources, not a file, so the host need not supply
 * it.
 *
 * `defaultLocale` is the protocol's default language, in which a stage's name
 * and a side panel's title are read.
 */
export const refuseMissingResources = (
  protocol: Record<string, unknown>,
  defaultLocale: string,
  suppliedAssetIds: unknown,
) => {
  const manifest = isRecord(protocol.assetManifest)
    ? protocol.assetManifest
    : undefined;
  const supplied = new Set(
    Array.isArray(suppliedAssetIds)
      ? suppliedAssetIds.filter((id) => typeof id === 'string')
      : [],
  );
  // The name of the file `assetId` when the protocol does not include it,
  // or `undefined` when it does.
  const missingFile = (assetId: string): string | undefined => {
    const entry: unknown = assetInManifest(manifest, assetId);
    if (!isRecord(entry)) return assetId;
    if (entry.type === 'apikey' || supplied.has(assetId)) return undefined;
    return fileNameOf(entry, assetId);
  };

  for (const hit of walkSchemaReferences(ProtocolSchemaV9, protocol)) {
    if (!isAssetHit(hit)) continue;
    const file = missingFile(hit.assetId);
    if (file === undefined) continue;
    const place = placeOf(protocol, hit.path, defaultLocale);
    if (place === undefined) continue;
    throw new MigrationResourceError({ kind: 'missing', file, place });
  }

  for (const assetId of Object.keys(manifest ?? {})) {
    const file = missingFile(assetId);
    if (file === undefined) continue;
    throw new MigrationResourceError({
      kind: 'missing',
      file,
      place: { kind: 'resources' },
    });
  }
};
