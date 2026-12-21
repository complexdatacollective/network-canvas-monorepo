/*
 * The interview host (host/src/prepareProtocol.ts) migrates a schema 8
 * protocol to schema 9 only when it has every file that the protocol's
 * resources list, from a .netcanvas file and from the protocol.json and
 * resource addresses that REDCap sends. Architect in REDCap is tested in
 * architect/src/openFile.test.ts.
 *
 *   node --test host/scripts/missing-file-migration.test.ts
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { preparePayload, prepareProtocol } from '../src/prepareProtocol.ts';
import {
  type FileId,
  links,
  netcanvas,
  resourcesRefusal,
  schema8,
  stageRefusal,
} from './missingFileFixture.ts';

const hosts: [string, (present: readonly FileId[]) => Promise<unknown>][] = [
  [
    'from a .netcanvas file',
    (present) => prepareProtocol(netcanvas(present), 'Welcome study'),
  ],
  [
    'from what REDCap sends',
    (present) =>
      preparePayload({
        name: 'Welcome study',
        id: 'protocol',
        protocol: JSON.stringify(schema8),
        names: null,
        assets: links(present),
      }),
  ],
];

for (const [source, open] of hosts) {
  describe(`the interview host, ${source}`, () => {
    test('migrates the protocol when every file is there', async () => {
      await assert.doesNotReject(open(['photo', 'clip']));
    });

    test('refuses the protocol without a file that a stage uses, naming the stage and the file', async () => {
      await assert.rejects(open(['clip']), stageRefusal);
    });

    test('refuses the protocol without a file that only its resources list', async () => {
      await assert.rejects(open(['photo']), resourcesRefusal);
    });
  });
}
