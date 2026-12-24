import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { catalogue } from '../../../../../packages/protocols/catalogue';
import { readCatalogueEntries } from '../../../../../packages/protocols/scripts/generate-catalogue.mjs';

type ManifestEntry = {
  id: string;
  kind: string;
  name: string;
  description: string;
  protocolPath: string;
};

const protocolsRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../../packages/protocols',
);

const manifest: { protocols: ManifestEntry[] } = JSON.parse(
  readFileSync(resolve(protocolsRoot, 'manifest.json'), 'utf8'),
);

const offered = manifest.protocols.filter(
  ({ kind }) => kind === 'template' || kind === 'sample',
);

describe('the template catalogue', () => {
  it('lists the templates and the sample as the manifest does', () => {
    expect(
      catalogue.map(({ id, kind, name, description }) => ({
        id,
        kind,
        name,
        description,
      })),
    ).toEqual(
      offered.map(({ id, kind, name, description }) => ({
        id,
        kind,
        name,
        description,
      })),
    );
    expect(catalogue).toHaveLength(10);
  });

  it('is current: run packages/protocols/scripts/generate-catalogue.mjs after a change to a template', async () => {
    expect(catalogue.map(({ load: _load, ...entry }) => entry)).toEqual(
      (await readCatalogueEntries()).map(
        ({ protocolPath: _protocolPath, ...entry }) => entry,
      ),
    );
  });

  it('lists files for the two protocols that need storage, and no API key', () => {
    expect(
      catalogue
        .filter(({ files }) => files.length > 0)
        .map(({ id, files }) => [id, files.length]),
    ).toEqual([
      ['transnational-networks', 1],
      ['sample', 10],
    ]);
  });

  it('lists only files that exist', () => {
    const missing = catalogue
      .flatMap(({ files }) => files)
      .filter(({ path }) => !existsSync(resolve(protocolsRoot, path)));
    expect(missing).toEqual([]);
  });

  it.each(offered)('loads the protocol of $id', async (entry) => {
    const loaded = await catalogue.find(({ id }) => id === entry.id)?.load();
    expect(loaded).toEqual(
      JSON.parse(
        readFileSync(resolve(protocolsRoot, entry.protocolPath), 'utf8'),
      ),
    );
  });
});
