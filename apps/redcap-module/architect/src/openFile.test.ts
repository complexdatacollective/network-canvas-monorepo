/*
 * Architect in REDCap (openFile.ts) migrates a schema 8 protocol to schema 9
 * only when it has every file that the protocol's resources list, from a
 * .netcanvas file and from the protocol.json and resource addresses that
 * REDCap sends.
 *
 *   node --test architect/src/openFile.test.ts
 */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';

import {
  type FileId,
  links,
  netcanvas,
  resourcesRefusal,
  schema8,
  stageRefusal,
} from '../../host/scripts/missingFileFixture.ts';

// openFile.ts imports Architect's modules through Architect's `~/` alias,
// which Node does not know.
const architectSource = new URL(
  '../../node_modules/@codaco/architect/src/',
  import.meta.url,
);
registerHooks({
  resolve: (specifier, context, next) =>
    next(
      specifier === '~/config'
        ? new URL('config/index.ts', architectSource).href
        : specifier,
      context,
    ),
});
const { fromNetcanvas, fromProtocolJson } = await import('./openFile.ts');

const hosts: [string, (present: readonly FileId[]) => Promise<unknown>][] = [
  [
    'from a .netcanvas file',
    (present) => fromNetcanvas(netcanvas(present), 'Welcome study'),
  ],
  [
    'from what REDCap sends',
    (present) =>
      fromProtocolJson(
        JSON.stringify(schema8),
        'Welcome study',
        links(present),
      ),
  ],
];

for (const [source, open] of hosts) {
  void describe(`Architect in REDCap, ${source}`, () => {
    void test('migrates the protocol when every file is there', async () => {
      await assert.doesNotReject(open(['photo', 'clip']));
    });

    void test('refuses the protocol without a file that a stage uses, naming the stage and the file', async () => {
      await assert.rejects(open(['clip']), stageRefusal);
    });

    void test('refuses the protocol without a file that only its resources list', async () => {
      await assert.rejects(open(['photo']), resourcesRefusal);
    });
  });
}
