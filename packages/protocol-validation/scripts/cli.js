#!/usr/bin/env node

// @ts-check

import fs from 'node:fs';
import path from 'node:path';

import {
  collectMigrationResources,
  CURRENT_SCHEMA_VERSION,
  dataFileAssetIds,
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
 * The files of a protocol.json that are beside it on disk: the ids of the
 * resources whose files are there (`supplied`), and the content of each data
 * file that a stage reads, as `extractProtocol` gives a .netcanvas's assets
 * (`dataFiles`). Each file is looked for by the file name in its manifest
 * entry (`source`), in an `assets` folder beside the protocol.json, as in an
 * unzipped .netcanvas, and then beside it. Only the file name is used, so the
 * manifest cannot name a file elsewhere. An API key is a value in the
 * manifest, not a file.
 *
 * @param {unknown} protocol
 * @param {string} directory
 * @returns {{ supplied: string[], dataFiles: { id: string, name: string, data: string }[] }}
 */
const filesBeside = (protocol, directory) => {
  const manifest =
    isRecord(protocol) && isRecord(protocol.assetManifest)
      ? protocol.assetManifest
      : {};
  /** @param {string} id */
  const fileOf = (id) => {
    const entry = Object.hasOwn(manifest, id) ? manifest[id] : undefined;
    if (!isRecord(entry) || typeof entry.source !== 'string') return undefined;
    const fileName = path.basename(entry.source);
    const found = [
      path.join(directory, 'assets', fileName),
      path.join(directory, fileName),
    ].find((candidate) =>
      fs.statSync(candidate, { throwIfNoEntry: false })?.isFile(),
    );
    if (found === undefined) return undefined;
    return {
      path: found,
      name: typeof entry.name === 'string' ? entry.name : fileName,
    };
  };
  const supplied = Object.keys(manifest).filter(
    (id) => fileOf(id) !== undefined,
  );
  const dataFiles = dataFileAssetIds(protocol).flatMap((id) => {
    const file = fileOf(id);
    if (file === undefined) return [];
    return [{ id, name: file.name, data: fs.readFileSync(file.path, 'utf8') }];
  });
  return { supplied, dataFiles };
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
    /** @type {string[]} */
    let supplied = [];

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
      ({ supplied, dataFiles: assets } = filesBeside(
        protocol,
        path.dirname(absolutePath),
      ));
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
      // The migration is told which of the protocol's files are present, and
      // maps the columns of each data file that a stage creates nodes from,
      // so it is given the columns of every file, or why a file could not be
      // read. A protocol whose resources list a file that is not present, or
      // whose data file cannot be read, is refused by the migration below.
      const resources = await collectMigrationResources(
        protocol,
        assets,
        supplied,
      );
      try {
        // The 7→8 step names the protocol, as Architect and Interviewer do on
        // import, after the file.
        const name = path.basename(absolutePath, path.extname(absolutePath));
        migrateProtocol(protocol, undefined, { name, ...resources });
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
