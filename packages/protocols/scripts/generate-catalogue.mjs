#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const protocolsRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = join(protocolsRoot, 'catalogue.generated.ts');

const readJson = async (path) =>
  JSON.parse(await readFile(join(protocolsRoot, path), 'utf8'));

export const readCatalogueEntries = async () => {
  const { protocols } = await readJson('manifest.json');
  return Promise.all(
    protocols
      .filter(
        ({ kind, architectTemplate }) =>
          kind === 'sample' || (kind === 'template' && architectTemplate),
      )
      .map(async ({ id, kind, name, description, protocolPath, assetDir }) => {
        const { assetManifest = {} } = await readJson(protocolPath);
        return {
          id,
          kind,
          name,
          description,
          protocolPath,
          files: Object.entries(assetManifest)
            .filter(([, asset]) => asset.source)
            .map(([assetId, asset]) => ({
              assetId,
              name: asset.name,
              path: `${assetDir}/${asset.source}`,
            })),
        };
      }),
  );
};

const renderEntry = ({ protocolPath, ...entry }) =>
  `{
    ${Object.entries(entry)
      .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
      .join(',')},
    load: () => import('./${protocolPath}').then((module) => module.default),
  }`;

if (import.meta.main) {
  const entries = await readCatalogueEntries();
  await writeFile(
    outputPath,
    `// Written by scripts/generate-catalogue.mjs. Do not edit.
export const generatedCatalogue = [${entries.map(renderEntry).join(',')}] as const;
`,
  );
  await promisify(execFile)('pnpm', ['exec', 'oxfmt', outputPath], {
    cwd: join(protocolsRoot, '../..'),
  });
}
