/*
 * Reference output: what Network Canvas itself exports for the interviews in a
 * REDCap project, made by Interviewer's own export runner
 * (apps/interviewer/src/lib/export/exportPipelineRunner.ts) on each record's
 * network file, with Interviewer's export options.
 *
 *   tsx scripts/nc-reference-export.ts <protocol.netcanvas> <dump-dir> <out-dir> [--screen]
 *
 * <dump-dir> holds records-flat.json (REDCap's flat record export, API
 * content=record, type=flat) and network-<record>.json (each record's
 * nc_network file).
 * Session metadata follows the module page's "file" source: id and start time
 * from the network file, finish time from the file or nc_finished, outcome
 * from nc_outcome or the file, case ID = record ID.
 */
import fs from 'node:fs';
import path from 'node:path';

import { unzipSync } from 'fflate';

import { SUPPLIED_WORDING } from '@codaco/interview/supplied-wording';
import { runPipelineWithData } from '@codaco/interviewer/src/lib/export/exportPipelineRunner.ts';
import { getLayoutUsage, hashProtocol } from '@codaco/protocol-validation';

import { prepareProtocol } from '../src/prepareProtocol.ts';
import {
  isFinishOutcome,
  type NetworkFile,
  repairEmptyObjects,
} from '../src/redcap/networkFile.ts';

const [protocolPath, dump, out] = process.argv.slice(2);
const screen = process.argv.includes('--screen');
const name = path.basename(protocolPath!).replace(/\.netcanvas$/, '');
const { protocol } = await prepareProtocol(
  new Uint8Array(fs.readFileSync(protocolPath!)),
  name,
);
const hash = hashProtocol(protocol);
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- REDCap's flat record export (API content=record, type=flat)
const rows = JSON.parse(
  fs.readFileSync(`${dump}/records-flat.json`, 'utf8'),
) as Record<string, string>[];
const pk = Object.keys(rows[0]!)[0]!;
const sessions = [];
for (const entry of fs
  .readdirSync(dump!)
  .filter((f) => /^network-.*\.json$/.test(f))) {
  const record = entry.slice(8, -5);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a network file that the module saved (nc_network)
  const file = JSON.parse(
    fs.readFileSync(`${dump}/${entry}`, 'utf8'),
  ) as NetworkFile;
  const base = rows.find(
    (r) => r[pk] === record && !r.redcap_repeat_instrument,
  )!;
  const finished =
    file.session.finishTime ||
    (base.nc_finished
      ? new Date(base.nc_finished.replace(' ', 'T')).toISOString()
      : null);
  const outcome = base.nc_outcome || file.finish?.outcome;
  sessions.push({
    id: base.nc_session_id || file.session.id,
    participantIdentifier: record,
    startTime: new Date(file.session.startTime),
    finishTime: finished ? new Date(finished) : null,
    network: repairEmptyObjects(file.session.network),
    protocolHash: hash,
    finishOutcome: isFinishOutcome(outcome) ? outcome : null,
  });
}
const run = await runPipelineWithData({
  data: {
    sessions,
    protocols: {
      [hash]: {
        hash,
        name: protocol.name ?? name,
        codebook: protocol.codebook,
        layoutNodeTypes: Object.fromEntries(
          Object.entries(getLayoutUsage(protocol)).map(([layoutId, usage]) => [
            layoutId,
            usage.nodeTypes,
          ]),
        ),
        // GraphML labels each node with its type's Label, in the protocol's
        // default language, as Interviewer's export does.
        localization: protocol.localization,
        ...(protocol.interfaceText !== undefined && {
          interfaceText: protocol.interfaceText,
        }),
        suppliedWording: SUPPLIED_WORDING,
      },
    },
  },
  options: {
    exportCSV: true,
    exportGraphML: true,
    globalOptions: {
      useScreenLayoutCoordinates: screen,
      screenLayoutWidth: 1920,
      screenLayoutHeight: 1080,
    },
    appVersion: 'redcap-module',
    commitHash: 'redcap',
  },
});
fs.mkdirSync(out!, { recursive: true });
const bytes = new Uint8Array(await run.blob!.arrayBuffer());
fs.writeFileSync(`${out}/${run.fileName}`, bytes);
const files = unzipSync(bytes);
for (const [n, b] of Object.entries(files)) fs.writeFileSync(`${out}/${n}`, b);
console.log(
  JSON.stringify(run.result.failedExports.slice(0, 2), null, 1).slice(0, 1500),
);
console.log(
  run.result.status,
  sessions.length,
  'sessions',
  Object.keys(files).length,
  'files',
  run.result.warnings.length,
  'warnings',
);
