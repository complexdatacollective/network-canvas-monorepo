import { COMPATIBLE_PROTOCOL_SCHEMA_VERSION } from '@codaco/interview/protocol-schema-version';
import {
  collectMigrationResources,
  detectSchemaVersion,
  type ExtractedAsset,
  extractProtocolFromZip,
  loadNetcanvasArchive,
  migrateProtocol,
  type MigrationResources,
  validateProtocol,
} from '@codaco/protocol-validation';

import { fetchDataFiles } from './fetchDataFiles.ts';
import type { StableNames } from './redcap/storageDesign';

/**
 * Migrates a protocol document to the schema the runtime supports and
 * validates it. The migration to schema 9 is told which of the protocol's
 * files the host has, and maps the columns of each data file that a stage
 * reads, which `resources` reads only when the protocol must be migrated
 * (`collectMigrationResources`). It refuses a protocol whose resources list a
 * file that the host does not have, or whose data file it is not given.
 */
async function forInterview(
  document: unknown,
  name: string,
  resources: () => Promise<MigrationResources>,
) {
  let migrated = document;
  if (detectSchemaVersion(migrated) !== COMPATIBLE_PROTOCOL_SCHEMA_VERSION) {
    migrated = migrateProtocol(migrated, COMPATIBLE_PROTOCOL_SCHEMA_VERSION, {
      name,
      ...(await resources()),
    });
  }
  const validation = await validateProtocol(migrated);
  if (
    !validation.success ||
    validation.data.schemaVersion !== COMPATIBLE_PROTOCOL_SCHEMA_VERSION
  ) {
    throw new Error('The protocol is not valid.');
  }
  return validation.data;
}

/**
 * A `.netcanvas` file as the interview runs it: extracted, migrated to the
 * schema the runtime supports, and validated. The same pipeline as the website
 * gallery preview (lib/protocolPreview.ts). Used by the standalone adapter;
 * in REDCap the module sends protocol.json and resource addresses instead
 * (`preparePayload`).
 */
export async function prepareProtocol(bytes: Uint8Array, name: string) {
  const archive = await loadNetcanvasArchive(bytes);
  // Written by Architect in REDCap when it published a .netcanvas file: the
  // REDCap name parts fixed for each variable and entity type.
  const namesEntry = archive.file('redcap-names.json');
  const names: StableNames | undefined = namesEntry
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- redcap-names.json is written by Architect in REDCap when it publishes
      (JSON.parse(await namesEntry.async('string')) as StableNames)
    : undefined;
  const extracted = await extractProtocolFromZip(archive);
  const protocol = await forInterview(extracted.protocol, name, () =>
    collectMigrationResources(extracted.protocol, extracted.assets),
  );
  return { protocol, assets: extracted.assets, names, assetUrls: undefined };
}

/** A stored resource as the module describes it: a signed address on REDCap's server. */
export type ResourceLink = {
  hash: string;
  size: number;
  type: string;
  url: string;
};

/** What the module sends for the protocol that interviews use (ResourceTrait.php). */
export type ProtocolPayload = {
  name: string;
  id: string;
  /** protocol.json, as text. */
  protocol: string;
  names: StableNames | null;
  /** By resource id. Each file is fetched from its address only when a stage shows it. */
  assets: Record<string, ResourceLink>;
};

/**
 * The module's protocol payload as the interview runs it: protocol.json parsed
 * exactly as the .netcanvas pipeline parses it (so the protocol's hash is the
 * same as before), migrated and validated. Resources stay on the server; only
 * the data files that a migration reads are fetched (`fetchDataFiles`). The
 * resources that have an address are the files that REDCap has.
 */
export async function preparePayload(payload: ProtocolPayload) {
  const document: unknown = JSON.parse(payload.protocol);
  const links = payload.assets ?? {};
  const protocol = await forInterview(document, payload.name, async () =>
    collectMigrationResources(
      document,
      await fetchDataFiles(document, links),
      Object.keys(links),
    ),
  );
  return {
    protocol,
    assets: [] as ExtractedAsset[],
    names: payload.names ?? undefined,
    assetUrls: Object.fromEntries(
      Object.entries(payload.assets ?? {}).map(([id, r]) => [id, r.url]),
    ),
  };
}
