// A .netcanvas file, or the project's protocol.json, as the editor's working
// copy (used at start-up and by "Import a protocol file").
import {
  CURRENT_SCHEMA_VERSION,
  type CurrentProtocol,
  detectSchemaVersion,
  type ExtractedAsset,
  extractProtocolFromZip,
  loadNetcanvasArchive,
  migrateProtocol,
  validateProtocol,
} from '@codaco/protocol-validation';

import type { LoadResponse } from './actions.ts';

/**
 * The project's interview protocol (a .netcanvas file uploaded before the
 * editor was first opened), as the editor's working copy: extracted,
 * migrated to the current schema and validated. A file that the editor
 * published also carries the REDCap name parts.
 */
export async function fromNetcanvas(bytes: Uint8Array, name: string) {
  const archive = await loadNetcanvasArchive(bytes);
  const namesEntry = archive.file('redcap-names.json');
  const names = namesEntry
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- redcap-names.json is written by the module (ArchitectTrait.php) when the editor publishes
      (JSON.parse(await namesEntry.async('string')) as LoadResponse['names'])
    : null;
  const extracted = await extractProtocolFromZip(archive);
  let document: unknown = extracted.protocol;
  if (detectSchemaVersion(document) !== CURRENT_SCHEMA_VERSION) {
    document = migrateProtocol(document, CURRENT_SCHEMA_VERSION, { name });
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
 * ResourceTrait.php), as the editor's working copy: migrated to the current
 * schema and validated. Its resources are downloaded separately.
 */
export async function fromProtocolJson(json: string, name: string) {
  let document: unknown = JSON.parse(json);
  if (detectSchemaVersion(document) !== CURRENT_SCHEMA_VERSION) {
    document = migrateProtocol(document, CURRENT_SCHEMA_VERSION, { name });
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
