/*
 * A schema 8 protocol that REDCap sends as protocol.json is migrated with the
 * columns of the data files that its stages read, which are fetched from
 * their addresses (host/src/prepareProtocol.ts, preparePayload,
 * through host/src/fetchDataFiles.ts).
 *
 *   node --test host/scripts/prepare-protocol.test.ts
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { preparePayload } from '../src/prepareProtocol.ts';

const ROSTER_URL = 'https://redcap.test/roster';

const schema8 = {
  name: 'Classmates',
  schemaVersion: 8,
  codebook: {
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: { name: { name: 'Name', type: 'text' } },
      },
    },
    edge: {},
    ego: { variables: {} },
  },
  assetManifest: {
    roster: {
      id: 'roster',
      type: 'network',
      name: 'roster.csv',
      source: 'roster.csv',
    },
  },
  stages: [
    {
      id: 'roster-stage',
      type: 'NameGeneratorRoster',
      label: 'Classmates',
      subject: { entity: 'node', type: 'person' },
      dataSource: 'roster',
      prompts: [{ id: 'prompt', text: 'Who?' }],
    },
  ],
};

const payload = {
  name: 'Classmates',
  id: 'protocol',
  protocol: JSON.stringify(schema8),
  names: null,
  assets: {
    roster: { hash: 'hash', size: 20, type: 'text/csv', url: ROSTER_URL },
  },
};

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Serves `files` by address, and answers 404 for any other address. */
const serve = (files: Record<string, string>) => {
  globalThis.fetch = (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input);
    return Promise.resolve(
      Object.hasOwn(files, url)
        ? new Response(files[url])
        : new Response(null, { status: 404 }),
    );
  };
};

test('maps the columns of the roster file that it fetches', async () => {
  serve({ [ROSTER_URL]: 'Name,Grade\nAda,5\n' });
  const { protocol } = await preparePayload(payload);
  const [stage] = protocol.stages;
  assert.ok(stage !== undefined && 'columnMapping' in stage);
  assert.deepEqual(
    stage.columnMapping?.map(({ column }) => column),
    ['Name', 'Grade'],
  );
});

test('refuses the protocol when no resource is the roster file', async () => {
  serve({ [ROSTER_URL]: 'Name,Grade\nAda,5\n' });
  await assert.rejects(preparePayload({ ...payload, assets: {} }), {
    name: 'MigrationResourceError',
    problem: {
      kind: 'missing',
      file: 'roster.csv',
      place: { kind: 'stage', stage: 'Classmates' },
    },
  });
});

// The protocol includes the file: only the download failed, which loading the
// page again may put right.
test('says that the roster file could not be downloaded when REDCap answers with an error', async () => {
  serve({});
  await assert.rejects(preparePayload(payload), {
    name: 'DataFileDownloadError',
    message:
      /^The data file "roster\.csv" could not be downloaded from REDCap \(HTTP 404\)/,
  });
});

test('says that the roster file could not be downloaded when the request fails', async () => {
  globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
  await assert.rejects(preparePayload(payload), {
    name: 'DataFileDownloadError',
    message:
      /^The data file "roster\.csv" could not be downloaded from REDCap \(the request failed\)/,
  });
});
