#!/usr/bin/env node

// @ts-check

import fs from 'node:fs';
import path from 'node:path';

import {
  collectDataFileColumns,
  CURRENT_SCHEMA_VERSION,
  dataFileAssetIds,
  dataFileKindOf,
  extractProtocol,
  migrateProtocol,
  missingAssetsError,
  validateProtocol,
} from '../dist/index.js';

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const isRecord = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The data files of a protocol.json that are beside it on disk, as
 * `extractProtocol` gives a .netcanvas's assets. Each is looked for by the
 * file name in its manifest entry (`source`), in an `assets` folder beside
 * the protocol.json, as in an unzipped .netcanvas, and then beside it. Only
 * the file name is used, so the manifest cannot name a file elsewhere.
 *
 * @param {unknown} protocol
 * @param {string} directory
 * @returns {{ id: string, name: string, data: string }[]}
 */
const dataFilesBeside = (protocol, directory) => {
  const manifest =
    isRecord(protocol) && isRecord(protocol.assetManifest)
      ? protocol.assetManifest
      : {};
  return dataFileAssetIds(protocol).flatMap((id) => {
    const entry = Object.hasOwn(manifest, id) ? manifest[id] : undefined;
    if (!isRecord(entry) || typeof entry.source !== 'string') return [];
    const fileName = path.basename(entry.source);
    if (dataFileKindOf(fileName) === undefined) return [];
    const found = [
      path.join(directory, 'assets', fileName),
      path.join(directory, fileName),
    ].find((candidate) => fs.existsSync(candidate));
    if (found === undefined) return [];
    const name = typeof entry.name === 'string' ? entry.name : fileName;
    return [{ id, name, data: fs.readFileSync(found, 'utf8') }];
  });
};

/**
 * Each data file whose columns could not be read, described by its resource
 * name in the manifest and, where the manifest gives one, its file name.
 *
 * @param {unknown} protocol
 * @param {Record<string, readonly import('../src/utils/dataFileColumns.ts').DataFileColumn[]>} dataFileColumns
 * @returns {string[]}
 */
const unreadDataFiles = (protocol, dataFileColumns) => {
  const manifest =
    isRecord(protocol) && isRecord(protocol.assetManifest)
      ? protocol.assetManifest
      : {};
  return dataFileAssetIds(protocol)
    .filter((id) => !Object.hasOwn(dataFileColumns, id))
    .map((id) => {
      const entry = Object.hasOwn(manifest, id) ? manifest[id] : undefined;
      if (!isRecord(entry)) return id;
      const name = typeof entry.name === 'string' ? entry.name : id;
      return typeof entry.source === 'string'
        ? `${name} (${entry.source})`
        : name;
    });
};

/**
 * @param {string} msg
 * @returns
 */
const error = (_msg) => {};

/**
 * @param {string} msg
 * @returns
 */
const success = (_msg) => {};

async function main() {
  const [, , filePath] = process.argv;

  if (!filePath) {
    process.exit(1);
  }

  const absolutePath = path.resolve(filePath);

  try {
    if (!fs.existsSync(absolutePath)) {
      throw new Error(`File not found: ${absolutePath}`);
    }

    // Check if the file is a .netcanvas or a .json file
    if (
      !(absolutePath.endsWith('.netcanvas') || absolutePath.endsWith('.json'))
    ) {
      error('File must be a .netcanvas or .json file');
      process.exit(1);
    }

    let protocol;
    /** @type {{ id: string, name: string, data: Blob | string }[]} */
    let assets;

    // If it is a .netcanvas, extract the protocol.json inside it to os temp folder
    if (absolutePath.endsWith('.netcanvas')) {
      const fileBuffer = fs.readFileSync(absolutePath);
      const result = await extractProtocol(fileBuffer);
      // Extraction reports a manifest entry with no file rather than refusing,
      // so that an authoring tool can open the protocol and let the researcher
      // supply it. This command answers "is this file valid", and an archive
      // missing one of its own resources is not.
      if (result.missingAssets.length > 0) {
        throw missingAssetsError(result.missingAssets);
      }
      protocol = result.protocol;
      assets = result.assets;
    } else {
      // Read as JSON
      protocol = JSON.parse(fs.readFileSync(absolutePath, 'utf8'));
      assets = dataFilesBeside(protocol, path.dirname(absolutePath));
    }

    const result = await validateProtocol(protocol);

    if (!result.success) {
      error('❌ Protocol validation failed:');
      console.error(result.error.message);
      process.exit(1);
    }

    // A superseded schema version is only checked loosely on its own, so an
    // older protocol is valid when it migrates to a valid current protocol.
    if (result.data.schemaVersion < CURRENT_SCHEMA_VERSION) {
      // The upgrade maps the columns of each data file that a stage creates
      // nodes from, so it is given the columns of every file it can read.
      const dataFileColumns = await collectDataFileColumns(protocol, assets);
      const unread = unreadDataFiles(protocol, dataFileColumns);
      if (unread.length > 0) {
        console.warn(
          [
            'These data files could not be read:',
            ...unread.map((file) => `- ${file}`),
            'In the upgraded protocol, a Name Generator Roster stage that reads one of these files maps only the columns named by its card, sort and search settings, and a side panel that reads one of them maps no columns.',
          ].join('\n'),
        );
      }
      try {
        // The 7→8 step names the protocol, as Architect and Interviewer do on
        // import, after the file.
        const name = path.basename(absolutePath, path.extname(absolutePath));
        migrateProtocol(protocol, undefined, { name, dataFileColumns });
      } catch (migrationError) {
        error('❌ Protocol validation failed:');
        console.error(
          migrationError instanceof Error
            ? migrationError.message
            : String(migrationError),
        );
        process.exit(1);
      }
    }

    success('✅ Protocol is valid');
    process.exit(0);
  } catch (_error) {
    process.exit(1);
  }
}

main();
