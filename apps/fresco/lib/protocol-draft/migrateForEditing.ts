import { changeLocale } from '@codaco/protocol-builder-core/operations/localeOperations';
import {
  collectMigrationResources,
  type CurrentProtocol,
  dataFileAssetIds,
  MigrationContentRefusedError,
  MigrationResourceError,
  migrateProtocol,
  type OptionValueChange,
  optionValueChanges,
  type VersionedProtocol,
} from '@codaco/protocol-validation';
import { ensureError } from '@codaco/shared-consts';
import type { Asset } from '~/lib/db/generated/client';
import { readStoredFile } from '~/lib/protocol/versionFile';
import { hasFile } from '~/lib/storage/storedFile';

export type MigrationRefusal =
  /** The protocol leaves something empty that must be corrected first. */
  | {
      kind: 'content';
      problems: MigrationContentRefusedError['problems'];
    }
  /** A file of the protocol is missing, or cannot be used. */
  | { kind: 'file'; problem: MigrationResourceError['problem'] }
  | { kind: 'other'; reason: string };

type Migrated =
  | {
      status: 'ok';
      document: CurrentProtocol;
      optionValueChanges: OptionValueChange[];
    }
  | { status: 'refused'; refusal: MigrationRefusal };

const refusalOf = (error: unknown): MigrationRefusal => {
  if (error instanceof MigrationContentRefusedError) {
    return { kind: 'content', problems: error.problems };
  }
  if (error instanceof MigrationResourceError) {
    return { kind: 'file', problem: error.problem };
  }
  return { kind: 'other', reason: ensureError(error).message };
};

/** A file that cannot be read is left out, so the migration names it. */
async function readDataFiles(document: VersionedProtocol, assets: Asset[]) {
  const needed = new Set(dataFileAssetIds(document));
  const files = await Promise.all(
    assets
      .filter((asset) => hasFile(asset) && needed.has(asset.assetId))
      .map(async ({ key, assetId, name }) => {
        try {
          const data = new Blob([await readStoredFile(key)]);
          return [{ id: assetId, name, data }];
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error('Could not read a data file of a protocol:', error);
          return [];
        }
      }),
  );
  return files.flat();
}

/**
 * A schema 8 protocol as a schema 9 protocol whose text is in
 * `authoringLocale`, as schema 8 does not say which language it is in.
 *
 * Every migration makes new object ids, so two results are never equal.
 */
export async function migrateForEditing(
  { document, assets }: { document: VersionedProtocol; assets: Asset[] },
  authoringLocale: string,
): Promise<Migrated> {
  let migrated: CurrentProtocol;
  try {
    const resources = await collectMigrationResources(
      document,
      await readDataFiles(document, assets),
      assets.filter(hasFile).map(({ assetId }) => assetId),
    );
    migrated = migrateProtocol(document, 9, resources);
  } catch (error) {
    return { status: 'refused', refusal: refusalOf(error) };
  }

  const changed = changeLocale(
    migrated,
    migrated.localization.defaultLocale,
    authoringLocale,
  );
  // The migration itself declares English.
  if (!changed.ok && changed.reason !== 'already-declared') {
    return {
      status: 'refused',
      refusal: { kind: 'other', reason: changed.reason },
    };
  }
  return {
    status: 'ok',
    document: changed.ok ? changed.protocol : migrated,
    optionValueChanges: optionValueChanges(document),
  };
}
