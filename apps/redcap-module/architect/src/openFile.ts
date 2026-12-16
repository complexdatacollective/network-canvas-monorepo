// A .netcanvas file as Architect's working copy (used at start-up and by
// "Import a protocol file").
import {
  collectMigrationResources,
  CURRENT_SCHEMA_VERSION,
  type CurrentProtocol,
  detectSchemaVersion,
  type ExtractedAsset,
  extractProtocolFromZip,
  loadNetcanvasArchive,
  migrateProtocol,
  validateProtocol,
} from '@codaco/protocol-validation';
import { APP_SCHEMA_VERSION } from '~/config';

import { fetchDataFiles } from '../../host/src/fetchDataFiles.ts';
import type { ResourceLink } from './assets';
import type { LoadResponse } from './sync';

/**
 * The project's interview protocol (a .netcanvas file uploaded before
 * Architect was first opened), as Architect's working copy: extracted,
 * migrated to Architect's schema and validated, as Architect's own file open
 * does. A file that Architect published also carries the REDCap name parts.
 */
export async function fromNetcanvas(bytes: Uint8Array, name: string) {
  const archive = await loadNetcanvasArchive(bytes);
  const namesEntry = archive.file('redcap-names.json');
  const names = namesEntry
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- redcap-names.json is written by Architect in REDCap (ArchitectTrait.php) when it publishes
      (JSON.parse(await namesEntry.async('string')) as LoadResponse['names'])
    : null;
  const extracted = await extractProtocolFromZip(archive);
  let document: unknown = extracted.protocol;
  if (detectSchemaVersion(document) !== APP_SCHEMA_VERSION) {
    // The migration to schema 9 is told which files the archive contains,
    // and maps the columns of each data file that a stage reads. It refuses
    // a protocol whose resources list a file that the archive does not
    // contain, or whose data file it is not given.
    document = migrateProtocol(document, APP_SCHEMA_VERSION, {
      name,
      ...(await collectMigrationResources(document, extracted.assets)),
    });
  }
  const validation = await validateProtocol(document);
  if (
    !validation.success ||
    validation.data.schemaVersion !== CURRENT_SCHEMA_VERSION
  ) {
    throw new Error(`the protocol file "${name}" is not valid.`);
  }
  const protocol: CurrentProtocol = {
    ...validation.data,
    name: validation.data.name ?? name,
  };
  return {
    protocol,
    assets: extracted.assets as ExtractedAsset[],
    names,
  };
}

/**
 * The project's interview protocol as REDCap sends it (protocol.json as text,
 * ResourceTrait.php), as Architect's working copy: migrated to Architect's
 * schema and validated. Its resources are downloaded separately, except the
 * data files that the migration reads (`fetchDataFiles`).
 */
export async function fromProtocolJson(
  json: string,
  name: string,
  resources: Record<string, ResourceLink>,
) {
  let document: unknown = JSON.parse(json);
  if (detectSchemaVersion(document) !== APP_SCHEMA_VERSION) {
    // The migration to schema 9 is told which files REDCap has (each
    // resource that has an address), and maps the columns of each data file
    // that a stage reads. It refuses a protocol whose resources list a file
    // that REDCap does not have, or whose data file it is not given.
    document = migrateProtocol(document, APP_SCHEMA_VERSION, {
      name,
      ...(await collectMigrationResources(
        document,
        await fetchDataFiles(document, resources),
        Object.keys(resources),
      )),
    });
  }
  const validation = await validateProtocol(document);
  if (
    !validation.success ||
    validation.data.schemaVersion !== CURRENT_SCHEMA_VERSION
  ) {
    throw new Error(`the project's protocol "${name}" is not valid.`);
  }
  const protocol: CurrentProtocol = {
    ...validation.data,
    name: validation.data.name ?? name,
  };
  return protocol;
}
