import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { COMPATIBLE_PROTOCOL_SCHEMA_VERSION } from '@codaco/interview/protocol-schema-version';
import { loadProtocolGallery } from '~/lib/protocolGallery';
import {
  createPreviewPayload,
  installPreviewProtocol,
} from '~/lib/protocolPreview';

const assetDirectory = join(
  process.cwd(),
  'public',
  'protocols',
  'protocol-gallery',
);

const sourceStagesSchema = z.object({
  stages: z.array(
    z.object({ type: z.string(), introductionPanel: z.unknown().optional() }),
  ),
});

async function readSourceStages(bytes: Uint8Array) {
  const zip = await JSZip.loadAsync(bytes);
  const json = await zip.file('protocol.json')?.async('string');
  if (json === undefined) throw new Error('archive has no protocol.json');
  return sourceStagesSchema.parse(JSON.parse(json)).stages;
}

describe('installPreviewProtocol', () => {
  it('installs every shipped gallery protocol at the Shell schema version', async () => {
    const protocols = await loadProtocolGallery();

    for (const protocol of protocols) {
      for (const download of protocol.downloads) {
        const bytes = new Uint8Array(
          await readFile(join(assetDirectory, download.protocolFilename)),
        );
        const result = await installPreviewProtocol(
          bytes,
          download.protocolFilename,
        );

        expect(result.ok, download.protocolFilename).toBe(true);
        if (!result.ok) continue;

        const { install } = result;
        expect(install.protocol.schemaVersion).toBe(
          COMPATIBLE_PROTOCOL_SCHEMA_VERSION,
        );
        // A gallery protocol older than schema 9 gains the finish stage the
        // v8 → v9 migration appends, and an Information stage before each
        // stage other than an Ego Form that had an introduction panel.
        const downloadTypes = download.stages.map(({ type }) => type);
        const sourceStages = await readSourceStages(bytes);
        expect(sourceStages.map(({ type }) => type)).toEqual(downloadTypes);
        const expectedTypes = sourceStages.flatMap(
          ({ type, introductionPanel }) =>
            introductionPanel !== undefined && type !== 'EgoForm'
              ? ['Information', type]
              : [type],
        );
        expect(install.protocol.stages.map(({ type }) => type)).toEqual(
          expectedTypes.at(-1) === 'FinishSession'
            ? expectedTypes
            : [...expectedTypes, 'FinishSession'],
        );
        expect(install.protocol.hash).toMatch(/\S/);
        expect(install.protocol.assets.map(({ assetId }) => assetId)).toEqual(
          Array.from(install.assets.keys()),
        );
        for (const asset of install.protocol.assets) {
          const data = install.assets.get(asset.assetId);
          if (asset.type === 'apikey') {
            expect(typeof data).toBe('string');
          } else {
            expect(data).toBeInstanceOf(Blob);
          }
        }
      }
    }
  });

  it('starts a fresh session for each preview run', async () => {
    const [protocol] = await loadProtocolGallery();
    const download = protocol?.downloads[0];
    if (!download) throw new Error('gallery has no protocols');

    const result = await installPreviewProtocol(
      new Uint8Array(
        await readFile(join(assetDirectory, download.protocolFilename)),
      ),
      download.protocolFilename,
    );
    if (!result.ok) throw new Error(result.reason);

    const first = createPreviewPayload(result.install);
    const second = createPreviewPayload(result.install);

    expect(first.protocol).toBe(second.protocol);
    expect(first.session.id).not.toBe(second.session.id);
    expect(first.session.finishTime).toBeNull();
    expect(first.session.network.ego).toBeDefined();
    expect(first.session).not.toHaveProperty('localePreference');
    expect(first.session).not.toHaveProperty('locale');
    expect(first.session.localeOptions.map(({ locale }) => locale)).toEqual(
      first.protocol.localization.locales,
    );
  });

  it('maps the columns of a schema 8 roster’s data file as it upgrades it', async () => {
    const zip = new JSZip();
    zip.file(
      'protocol.json',
      JSON.stringify({
        schemaVersion: 8,
        name: 'Older study',
        codebook: {
          node: {
            person: {
              name: 'Person',
              color: 'node-color-seq-1',
              shape: { default: 'circle' },
              variables: { name: { name: 'name', type: 'text' } },
            },
          },
        },
        assetManifest: {
          roster: {
            id: 'roster',
            type: 'network',
            name: 'People',
            source: 'people.csv',
          },
        },
        stages: [
          {
            id: 'stage-1',
            type: 'NameGeneratorRoster',
            label: 'People',
            subject: { entity: 'node', type: 'person' },
            dataSource: 'roster',
            prompts: [{ id: 'prompt-1', text: 'Who do you know?' }],
          },
        ],
      }),
    );
    zip.file('assets/people.csv', 'name,age\nAda,36\n');

    const result = await installPreviewProtocol(
      await zip.generateAsync({ type: 'uint8array' }),
      'older.netcanvas',
    );
    if (!result.ok) throw new Error(result.reason);

    const { protocol } = result.install;
    const stage = protocol.stages.find(
      (candidate) => candidate.type === 'NameGeneratorRoster',
    );
    if (stage?.type !== 'NameGeneratorRoster') {
      throw new Error('the roster stage is missing');
    }
    const variables = protocol.codebook.node?.[stage.subject.type]?.variables;
    expect(
      (stage.columnMapping ?? []).map(({ column, variable }) => [
        column,
        variables?.[variable]?.name,
        variables?.[variable]?.type,
      ]),
    ).toEqual([
      ['name', 'name', 'text'],
      // The new attribute for `age` is a number, as every value is.
      ['age', 'age', 'number'],
    ]);
  });

  it('reports a protocol from a newer version as an unsupported version', async () => {
    const zip = new JSZip();
    zip.file(
      'protocol.json',
      JSON.stringify({
        schemaVersion: COMPATIBLE_PROTOCOL_SCHEMA_VERSION + 1,
        name: 'From the future',
      }),
    );
    const result = await installPreviewProtocol(
      await zip.generateAsync({ type: 'uint8array' }),
      'future.netcanvas',
    );
    expect(result).toEqual({ ok: false, reason: 'unsupported-version' });
  });

  it('reports bytes that are not an archive as unreadable', async () => {
    const result = await installPreviewProtocol(
      new TextEncoder().encode('not a zip'),
      'broken.netcanvas',
    );
    expect(result).toEqual({ ok: false, reason: 'unreadable' });
  });
});
